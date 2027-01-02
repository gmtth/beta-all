import { authorizeOAuthPrincipal, OAUTH_SCOPE } from "../app/oauth/_lib";
import { cleanupExpiredMcpTasks, finishMcpTaskWithLease, insertMcpTaskIfBelowLimit, renewMcpTaskLease } from "./mcp-task-store";

const EXTENSION = "io.modelcontextprotocol/tasks";
const TTL_MS = 15 * 60 * 1000;
const POLL_MS = 1_000;
const LEASE_MS = 10_000;
const MAX_RESULT_BYTES = 1_000_000;
const runningTasks = new Map<string, AbortController>();
type RpcRequest = { jsonrpc?: unknown; id?: string | number | null; method?: unknown; params?: Record<string, unknown> };
type TaskRow = { task_id: string; user_id: string; resource: string; status: string; created_at: number; updated_at: number; expires_at: number; lease_until: number; request_json: string | null; result_json: string | null };
type TaskContext = { waitUntil(promise: Promise<unknown>): void };

const response = (id: RpcRequest["id"], result: unknown, status = 200) => new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, result }), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
const errorResponse = (id: RpcRequest["id"], code: number, message: string) => new Response(JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }), { headers: { "content-type": "application/json", "cache-control": "private, no-store" } });

function hasTaskCapability(request: RpcRequest): boolean {
  const extensions = (request.params?._meta as { [key: string]: unknown } | undefined)?.["io.modelcontextprotocol/clientCapabilities"] as { extensions?: Record<string, unknown> } | undefined;
  return Boolean(extensions?.extensions && Object.hasOwn(extensions.extensions, EXTENSION));
}

function startTaskExecution(options: {
  db: D1Database; context: TaskContext; taskId: string; userId: string; resource: string;
  baseRequest: Request; requestJson: string; leaseUntil: number; execute(request: Request): Promise<Response>;
}) {
  const { db, context, taskId, userId, resource, baseRequest, requestJson, execute } = options;
  const controller = new AbortController();
  runningTasks.set(taskId, controller);
  const executionHeaders = new Headers(baseRequest.headers);
  executionHeaders.set("mcp-method", "tools/call");
  executionHeaders.set("mcp-name", "movidesk_detect_recurrent_issues");
  const executionRequest = new Request(baseRequest, { headers: executionHeaders, body: requestJson, signal: controller.signal });
  let leaseUntil = options.leaseUntil;
  let stopped = false;
  let renewal = Promise.resolve();
  const cancellationMonitor = setInterval(() => {
    if (stopped) return;
    renewal = renewal.then(async () => {
      if (stopped || controller.signal.aborted) return;
      const now = Date.now();
      const nextLeaseUntil = now + LEASE_MS;
      if (await renewMcpTaskLease(db, { taskId, userId, resource, leaseUntil, now, nextLeaseUntil })) leaseUntil = nextLeaseUntil;
      else controller.abort(new DOMException("Task lease lost.", "AbortError"));
    }).catch(() => controller.abort(new DOMException("Task state is unavailable.", "AbortError")));
  }, 500);
  const stopMonitor = async () => {
    stopped = true;
    clearInterval(cancellationMonitor);
    await renewal;
  };
  context.waitUntil((async () => {
    try {
      const resultResponse = await execute(executionRequest);
      const payload = await resultResponse.clone().json() as { result?: unknown; error?: unknown };
      const serialized = JSON.stringify(payload.error ? { error: payload.error } : { result: payload.result });
      const oversized = new TextEncoder().encode(serialized).byteLength > MAX_RESULT_BYTES;
      const state = payload.error || oversized ? "failed" : "completed";
      await stopMonitor();
      if (!controller.signal.aborted) await finishMcpTaskWithLease(db, {
        taskId, userId, resource, leaseUntil, now: Date.now(), status: state,
        resultJson: oversized ? JSON.stringify({ error: { code: -32603, message: "The task result exceeded the storage limit." } }) : serialized,
      });
    } catch {
      await stopMonitor();
      if (!controller.signal.aborted) await finishMcpTaskWithLease(db, {
        taskId, userId, resource, leaseUntil, now: Date.now(), status: "failed",
        resultJson: JSON.stringify({ error: { code: -32603, message: "The task could not be completed." } }),
      });
    } finally {
      await stopMonitor();
      if (runningTasks.get(taskId) === controller) runningTasks.delete(taskId);
    }
  })());
}

/** Intercepts only the expensive, read-only recurrence operation and task lifecycle calls. */
export async function handleTaskRequest(options: {
  request: Request; rpc: RpcRequest; db: D1Database; resource: string; context?: TaskContext;
  execute(request: Request): Promise<Response>;
}): Promise<Response | null> {
  const { request, rpc, db, resource, context } = options;
  const method = typeof rpc.method === "string" ? rpc.method : "";
  if (method === "tools/call" && (rpc.params?.name !== "movidesk_detect_recurrent_issues" || !hasTaskCapability(rpc) || !context)) return null;
  if (method !== "tools/call" && !["tasks/get", "tasks/update", "tasks/cancel"].includes(method)) return null;
  if (method !== "tools/call" && !hasTaskCapability(rpc)) return errorResponse(rpc.id, -32602, "Declare the MCP Tasks capability on each task request.");
  if (request.headers.get("mcp-method") !== method) return errorResponse(rpc.id, -32600, "Mcp-Method does not match the JSON-RPC request.");
  if (method === "tools/call" && request.headers.get("mcp-name") !== rpc.params?.name) return errorResponse(rpc.id, -32600, "Mcp-Name does not match the tool call.");
  if (["tasks/get", "tasks/update", "tasks/cancel"].includes(method) && request.headers.get("mcp-name") !== rpc.params?.taskId) return errorResponse(rpc.id, -32600, "Mcp-Name does not match the taskId.");

  const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  // Let the registered tool handler return the standard MCP OAuth challenge
  // for an unauthenticated tools/call. Task lifecycle methods remain gated.
  if (!accessToken && method === "tools/call") return null;
  if (!accessToken) return errorResponse(rpc.id, -32001, "Unauthorized");
  const authorization = await authorizeOAuthPrincipal(accessToken, [OAUTH_SCOPE], resource, "mcp");
  if (!authorization.authorized || !authorization.principal.userId) return errorResponse(rpc.id, -32001, "Unauthorized");
  const userId = authorization.principal.userId;
  const now = Date.now();
  await cleanupExpiredMcpTasks(db, now);
  const taskId = typeof rpc.params?.taskId === "string" ? rpc.params.taskId : null;

  if (method === "tasks/update") return errorResponse(rpc.id, -32602, "This server has no tasks awaiting input.");
  if (method === "tools/call") {
    if (!context) return null;
    const id = crypto.randomUUID();
    const body = { ...rpc, params: rpc.params };
    const requestJson = JSON.stringify(body);
    if (new TextEncoder().encode(requestJson).byteLength > 100_000) return errorResponse(rpc.id, -32602, "A solicitação excede o limite de tamanho para execução como task.");
    const inserted = await insertMcpTaskIfBelowLimit(db, { id, userId, resource, now, expiresAt: now + TTL_MS, leaseUntil: now + LEASE_MS, requestJson });
    if (!inserted) return errorResponse(rpc.id, -32000, "Limite de tasks ativas ou retidas atingido; aguarde a conclusão ou expiração antes de tentar novamente.");
    startTaskExecution({ db, context, taskId: id, userId, resource, baseRequest: request, requestJson, leaseUntil: now + LEASE_MS, execute: options.execute });
    return response(rpc.id, { resultType: "task", taskId: id, status: "working", statusMessage: "Consultando recorrências de chamados.", createdAt: new Date(now).toISOString(), lastUpdatedAt: new Date(now).toISOString(), ttlMs: TTL_MS, pollIntervalMs: POLL_MS });
  }

  if (!taskId) return errorResponse(rpc.id, -32602, "A taskId válida é obrigatória.");
  const task = await db.prepare("SELECT task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, request_json, result_json FROM mcp_tasks WHERE task_id = ? AND user_id = ? AND resource = ? AND expires_at > ?")
    .bind(taskId, userId, resource, now).first<TaskRow>();
  if (!task) return errorResponse(rpc.id, -32602, "Task não encontrada.");
  if (method === "tasks/get" && task.status === "working" && task.lease_until <= now && task.request_json && context) {
    const claim = await db.prepare("UPDATE mcp_tasks SET lease_until = ?, updated_at = ? WHERE task_id = ? AND user_id = ? AND resource = ? AND status = 'working' AND lease_until <= ? AND expires_at > ?")
      .bind(now + LEASE_MS, now, taskId, userId, resource, now, now).run();
    if ((claim.meta as { changes?: number } | undefined)?.changes === 1) startTaskExecution({ db, context, taskId, userId, resource, baseRequest: request, requestJson: task.request_json, leaseUntil: now + LEASE_MS, execute: options.execute });
  }
  if (method === "tasks/cancel") {
    runningTasks.get(taskId)?.abort(new DOMException("Task cancelled by the client.", "AbortError"));
    await db.prepare("UPDATE mcp_tasks SET status = 'cancelled', result_json = NULL, request_json = NULL, lease_until = ?, updated_at = ? WHERE task_id = ? AND user_id = ? AND resource = ? AND status = 'working'")
      .bind(now, now, taskId, userId, resource).run();
    const refreshed = await db.prepare("SELECT task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, request_json, result_json FROM mcp_tasks WHERE task_id = ? AND user_id = ? AND resource = ?")
      .bind(taskId, userId, resource).first<TaskRow>();
    return response(rpc.id, { resultType: "complete", ...taskShape(refreshed ?? { ...task, status: "cancelled", updated_at: now }, true) });
  }
  return response(rpc.id, { resultType: "complete", ...taskShape(task, true) });
}

function taskShape(task: TaskRow, detailed: boolean): Record<string, unknown> {
  const value: Record<string, unknown> = { taskId: task.task_id, status: task.status, createdAt: new Date(task.created_at).toISOString(), lastUpdatedAt: new Date(task.updated_at).toISOString(), ttlMs: Math.max(0, task.expires_at - task.created_at), pollIntervalMs: POLL_MS };
  if (detailed && task.result_json) Object.assign(value, JSON.parse(task.result_json));
  return value;
}
