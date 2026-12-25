import { TOOL_UPSTREAM_TIMEOUT_MS } from "../worker/tool-timeout";
import { supabaseRestApiKeyHeaders } from "../worker/supabase-rest-headers";

type ServiceStatus = "online" | "offline";
export type MovideskConnectionDiagnostic = "configuration_missing" | "available" | "invalid_credentials" | "permission_denied" | "rate_limited" | "api_error" | "request_rejected" | "timeout" | "network_error";
export type SupabaseConnectionDiagnostic = "configuration_missing" | "invalid_url" | "available" | "invalid_credentials" | "permission_denied" | "schema_unavailable" | "rate_limited" | "api_error" | "request_rejected" | "timeout" | "network_error";

export type MovideskConnectionHealth = { status: ServiceStatus; configured: boolean; latencyMs: number | null; diagnostic: MovideskConnectionDiagnostic };
export type SupabaseConnectionHealth = {
  status: ServiceStatus;
  configured: boolean;
  latencyMs: number | null;
  diagnostic: SupabaseConnectionDiagnostic;
};
export type SupabaseRpcHealth = { status: ServiceStatus; diagnostic: string; latencyMs: number | null };

async function readProviderErrorCode(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  let bytes = new Uint8Array();
  try {
    while (bytes.byteLength < 1024) {
      const chunk = await reader.read();
      if (chunk.done || !chunk.value) break;
      const remaining = 1024 - bytes.byteLength;
      const next = new Uint8Array(bytes.byteLength + Math.min(remaining, chunk.value.byteLength));
      next.set(bytes);
      next.set(chunk.value.subarray(0, remaining), bytes.byteLength);
      bytes = next;
    }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "";
    const code = (parsed as Record<string, unknown>).code;
    return typeof code === "string" && /^[A-Z0-9]{3,8}$/.test(code) ? code : "";
  } catch {
    return "";
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

/**
 * Verify an RPC signature/permission without reading customer data. Callers use
 * arguments that deliberately fail the RPC's own validation before any SELECT.
 * Only the provider error code is inspected; response text is never retained.
 */
export async function checkSupabaseRpc(name: string, args: Record<string, unknown>): Promise<SupabaseRpcHealth> {
  const baseUrl = process.env.SUPABASE_URL;
  const apiKey = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !apiKey) return { status: "offline", diagnostic: "configuration_missing", latencyMs: null };
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(name)) return { status: "offline", diagnostic: "invalid_probe", latencyMs: null };
  const started = performance.now();
  try {
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) {
      return { status: "offline", diagnostic: "invalid_url", latencyMs: null };
    }
    const response = await fetch(new URL(`/rest/v1/rpc/${name}`, base), {
      method: "POST",
      headers: {
        Accept: "application/json", "Content-Type": "application/json", "Content-Profile": "beta",
        ...supabaseRestApiKeyHeaders(apiKey),
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(TOOL_UPSTREAM_TIMEOUT_MS),
      cache: "no-store",
    });
    const providerCode = response.ok ? "" : await readProviderErrorCode(response);
    if (response.ok) await response.body?.cancel();
    const diagnostic = response.ok || providerCode === "22023" || providerCode === "22P02" ? "available"
      : response.status === 401 ? "invalid_credentials"
        : response.status === 403 || providerCode === "42501" ? "permission_denied"
          : response.status === 404 || providerCode === "PGRST202" || providerCode === "42883" ? "rpc_not_found"
            : response.status === 429 ? "rate_limited"
              : response.status >= 500 ? "api_error" : "request_rejected";
    return { status: diagnostic === "available" ? "online" : "offline", diagnostic, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    const diagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
    return { status: "offline", diagnostic, latencyMs: Math.round(performance.now() - started) };
  }
}

export async function checkMovideskConnection(): Promise<MovideskConnectionHealth> {
  const token = process.env.MOVIDESK_TOKEN;
  if (!token) return { status: "offline", configured: false, latencyMs: null, diagnostic: "configuration_missing" };

  const url = new URL("https://api.movidesk.com/public/v1/tickets");
  url.searchParams.set("token", token);
  url.searchParams.set("$filter", "id lt 0");
  url.searchParams.set("$select", "id");
  url.searchParams.set("$top", "1");
  const started = performance.now();
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TOOL_UPSTREAM_TIMEOUT_MS),
      cache: "no-store",
    });
    await response.body?.cancel();
    const diagnostic: MovideskConnectionDiagnostic = response.ok ? "available"
      : response.status === 401 ? "invalid_credentials"
        : response.status === 403 ? "permission_denied"
          : response.status === 429 ? "rate_limited"
            : response.status >= 500 ? "api_error" : "request_rejected";
    return { status: response.ok ? "online" : "offline", configured: true, latencyMs: Math.round(performance.now() - started), diagnostic };
  } catch (error) {
    const diagnostic: MovideskConnectionDiagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
    return { status: "offline", configured: true, latencyMs: Math.round(performance.now() - started), diagnostic };
  }
}

export async function checkSupabaseConnection(): Promise<SupabaseConnectionHealth> {
  const baseUrl = process.env.SUPABASE_URL;
  const apiKey = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !apiKey) return { status: "offline", configured: false, latencyMs: null, diagnostic: "configuration_missing" };

  const started = performance.now();
  try {
    const base = new URL(baseUrl);
    if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) {
      return { status: "offline", configured: true, latencyMs: null, diagnostic: "invalid_url" };
    }
    const url = new URL("/rest/v1/source_system", base);
    url.searchParams.set("select", "id");
    url.searchParams.set("limit", "0");
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TOOL_UPSTREAM_TIMEOUT_MS),
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Accept-Profile": "beta",
        ...supabaseRestApiKeyHeaders(apiKey),
      },
    });
    await response.body?.cancel();
    const diagnostic: SupabaseConnectionDiagnostic = response.ok ? "available"
      : response.status === 401 ? "invalid_credentials"
        : response.status === 403 ? "permission_denied"
        : response.status === 404 || response.status === 406 ? "schema_unavailable"
          : response.status === 429 ? "rate_limited"
            : response.status >= 500 ? "api_error" : "request_rejected";
    return { status: response.ok ? "online" : "offline", configured: true, latencyMs: Math.round(performance.now() - started), diagnostic };
  } catch (error) {
    const diagnostic: SupabaseConnectionDiagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
    return { status: "offline", configured: true, latencyMs: Math.round(performance.now() - started), diagnostic };
  }
}

export async function getIntegrationStatuses() {
  const [movidesk, supabase] = await Promise.all([checkMovideskConnection(), checkSupabaseConnection()]);
  return { movidesk: movidesk.status, supabase: supabase.status };
}
