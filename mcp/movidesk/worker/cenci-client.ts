type CenciJson = null | string | number | boolean | CenciJson[] | { [key: string]: CenciJson };

type CenciConfig = { baseUrl: string; email: string; password: string };
type CenciFailureCode = "NOT_CONFIGURED" | "INVALID_ARGUMENT" | "NOT_FOUND" | "PERMISSION_DENIED" | "RATE_LIMITED" | "UPSTREAM_UNAVAILABLE" | "TIMEOUT" | "INTERNAL_ERROR";
export class CenciError extends Error {
  constructor(public code: CenciFailureCode, public status?: number) { super(code); }
}

export function cenciConfig(env: Record<string, string | undefined> = process.env): CenciConfig | null {
  try {
    const url = new URL(env.CENCI_API_BASE_URL ?? "");
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        url.pathname.replace(/\/$/, "") !== "/api/v1" || !env.CENCI_API_EMAIL || !env.CENCI_API_PASSWORD) return null;
    return { baseUrl: url.href.replace(/\/$/, ""), email: env.CENCI_API_EMAIL, password: env.CENCI_API_PASSWORD };
  } catch { return null; }
}

const allowedFields = new Set([
  "id", "codigo_maquina", "local", "status", "maquina_id", "totais", "items", "produto_id",
  "codigo_epi_jde", "descricao_1", "posicao", "quantidade_maxima", "quantidade_minima",
  "quantidade_atual", "quantidade_necessaria", "avaria", "inativa_por_avaria", "produto_maquina_id",
  "data_hora", "quantidade", "status_atual", "porcentagem_estoque", "ultimo_ping", "resultado",
  "data_ultimo_ping", "ultima_interacao", "alarme_avaria_ativo", "codigo_primario", "codigo_secundario",
  "ca", "chama_api", "padrao", "permite_excecao", "grupo_produto", "tipo_produto", "descricao_2",
  "codigo_de_barras_epi", "situacao", "valor", "localizacao_produto_estoque_principal",
  "quantidade_entrada", "medida_entrada", "medida_saida", "marca", "vencimento_ca",
]);

/** Only documented operational fields leave the adapter. User identity and network fields are omitted. */
export function projectCenciData(value: unknown): { data: CenciJson; truncated: boolean } {
  let truncated = false;
  function visit(item: unknown, depth: number): CenciJson {
    if (depth > 7) { truncated = true; return null; }
    if (item === null || typeof item === "boolean" || (typeof item === "number" && Number.isFinite(item))) return item;
    if (typeof item === "string") {
      if (item.length > 1000) truncated = true;
      return item.slice(0, 1000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
    }
    if (Array.isArray(item)) {
      if (item.length > 100) truncated = true;
      return item.slice(0, 100).map((entry) => visit(entry, depth + 1));
    }
    if (typeof item === "object" && item) return Object.fromEntries(
      Object.entries(item).filter(([key]) => allowedFields.has(key)).map(([key, entry]) => [key, visit(entry, depth + 1)]),
    );
    throw new CenciError("UPSTREAM_UNAVAILABLE");
  }
  return { data: visit(value, 0), truncated };
}

async function readJson(response: Response): Promise<unknown> {
  const max = 1_048_576;
  if (Number(response.headers.get("content-length") ?? 0) > max) throw new CenciError("UPSTREAM_UNAVAILABLE");
  const reader = response.body?.getReader();
  if (!reader) throw new CenciError("UPSTREAM_UNAVAILABLE");
  const decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > max) { await reader.cancel(); throw new CenciError("UPSTREAM_UNAVAILABLE"); }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof CenciError) throw error;
    throw new CenciError("UPSTREAM_UNAVAILABLE");
  }
}

export const CENCI_HML_ORIGIN = "https://cencihubhomologacao.com.br";

export function cenciBasesConfig(env: Record<string, string | undefined> = process.env): CenciConfig | null {
  if (!env.CENCI_HML_API_EMAIL || !env.CENCI_HML_API_PASSWORD) return null;
  return { baseUrl: CENCI_HML_ORIGIN + "/api/v1", email: env.CENCI_HML_API_EMAIL, password: env.CENCI_HML_API_PASSWORD };
}

export class CenciClient {
  private cached?: { config: CenciConfig; token: string; expires: number };
  private loginPending?: Promise<string>;
  constructor(private fetcher: typeof fetch = fetch, private config: () => CenciConfig | null = cenciConfig) {}

  private async request(url: string, init: RequestInit): Promise<Response> {
    try { return await this.fetcher(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15000) }); }
    catch (error) {
      if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) throw new CenciError("TIMEOUT");
      throw new CenciError("UPSTREAM_UNAVAILABLE");
    }
  }
  private async token(config: CenciConfig): Promise<string> {
    const cached = this.cached;
    if (cached && cached.expires > Date.now() && cached.config.baseUrl === config.baseUrl &&
        cached.config.email === config.email && cached.config.password === config.password) return cached.token;
    if (this.loginPending) return this.loginPending;
    this.loginPending = (async () => {
      const response = await this.request(config.baseUrl + "/auth/login", {
        method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email: config.email, password: config.password }),
      });
      if (!response.ok) throw new CenciError("UPSTREAM_UNAVAILABLE", response.status);
      const body = await readJson(response) as { status?: boolean; access_token?: unknown; expires_in?: unknown };
      if (!body || body.status !== true || typeof body.access_token !== "string" || !body.access_token) throw new CenciError("UPSTREAM_UNAVAILABLE");
      const seconds = Number(body.expires_in);
      this.cached = { config, token: body.access_token, expires: Date.now() + (Number.isFinite(seconds) && seconds > 30 ? Math.min(seconds - 30, 300) : 60) * 1000 };
      return body.access_token;
    })();
    try { return await this.loginPending; } finally { this.loginPending = undefined; }
  }
  /** The web route is HML-only. Never send API credentials to another origin. */
  async listBases(page: number): Promise<{ data: Array<{ id: number; name: string; domain: string | null }>; pagination: { current_page: number; last_page: number; total: number; next_page: number | null } }> {
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new CenciError("INVALID_ARGUMENT");
    const config = this.config();
    if (!config || config.baseUrl !== CENCI_HML_ORIGIN + "/api/v1") throw new CenciError("NOT_CONFIGURED");
    const url = new URL("/sistema/company", CENCI_HML_ORIGIN);
    for (const [key, value] of Object.entries({ default: "", perfil: "", status: "1", paginate: "50", page: String(page), fildBy: "id", orderBy: "DESC" })) url.searchParams.set(key, value);
    let token = await this.token(config);
    const send = () => this.request(url.href, { method: "GET", headers: { authorization: "Bearer " + token, accept: "application/vnd.api+json" } });
    let response = await send();
    if (response.status === 401) {
      this.cached = undefined;
      token = await this.token(config);
      response = await send();
    }
    if (!response.ok) throw new CenciError(response.status === 401 || response.status === 403 ? "PERMISSION_DENIED" : response.status === 429 ? "RATE_LIMITED" : "UPSTREAM_UNAVAILABLE", response.status);
    const body = await readJson(response) as { data?: { data?: unknown; current_page?: unknown; last_page?: unknown; total?: unknown } };
    const result = body?.data;
    if (!result || !Array.isArray(result.data) || !Number.isSafeInteger(result.current_page) || !Number.isSafeInteger(result.last_page) || !Number.isSafeInteger(result.total)) throw new CenciError("UPSTREAM_UNAVAILABLE");
    const current = result.current_page as number, last = result.last_page as number, total = result.total as number;
    if (current !== page || last < 1 || total < 0 || result.data.length > 50) throw new CenciError("UPSTREAM_UNAVAILABLE");
    const data = result.data.map((row: unknown) => {
      if (!row || typeof row !== "object") throw new CenciError("UPSTREAM_UNAVAILABLE");
      const { id, name, domain } = row as Record<string, unknown>;
      if (!Number.isSafeInteger(id) || typeof name !== "string") throw new CenciError("UPSTREAM_UNAVAILABLE");
      // Reject credentials, URLs with userinfo, and non-host domain values.
      if (name.length > 250) throw new CenciError("UPSTREAM_UNAVAILABLE");
      const safeDomain = typeof domain === "string" && domain.length <= 253 && /^[a-zA-Z0-9.-]+(?::[0-9]+)?$/.test(domain) ? domain : null;
      return { id: id as number, name: name.replace(/[\u0000-\u001f]/g, ""), domain: safeDomain };
    });
    return { data, pagination: { current_page: current, last_page: last, total, next_page: current < last ? current + 1 : null } };
  }

  async get(path: string, query: Record<string, string> = {}): Promise<{ data: CenciJson; truncated: boolean; pagination: Record<string, number> | null }> {
    const config = this.config();
    if (!config) throw new CenciError("NOT_CONFIGURED");
    // Paths are constructed by registered tools, never accepted from callers.
    const url = new URL(config.baseUrl + path);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    let token = await this.token(config);
    const send = () => this.request(url.href, { method: "GET", headers: { authorization: "Bearer " + token, accept: "application/json" } });
    let response = await send();
    if (response.status === 401) {
      this.cached = undefined;
      token = await this.token(config);
      response = await send();
    }
    if (!response.ok) throw new CenciError(response.status === 404 ? "NOT_FOUND" : response.status === 403 || response.status === 401 ? "PERMISSION_DENIED" : response.status === 429 ? "RATE_LIMITED" : "UPSTREAM_UNAVAILABLE", response.status);
    const body = await readJson(response) as Record<string, unknown>;
    if (!body || body.status !== true || !("data" in body)) throw new CenciError("UPSTREAM_UNAVAILABLE");
    let data = body.data;
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch { throw new CenciError("UPSTREAM_UNAVAILABLE"); }
    }
    if (data !== null && typeof data !== "object") throw new CenciError("UPSTREAM_UNAVAILABLE");
    const projected = projectCenciData(data);
    const pagination: Record<string, number> = {};
    for (const key of ["current_page", "last_page", "per_page", "from", "to", "total"]) {
      if (typeof body[key] === "number" && Number.isSafeInteger(body[key])) pagination[key] = body[key];
      else if (typeof body[key] === "string" && /^\d+$/.test(body[key])) pagination[key] = Number(body[key]);
    }
    return { ...projected, truncated: projected.truncated || (pagination.current_page !== undefined && pagination.last_page > pagination.current_page), pagination: Object.keys(pagination).length ? pagination : null };
  }
}
