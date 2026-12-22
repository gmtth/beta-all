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
  "descricao", "nome", "codigo", "sigla", "nome_fantasia", "razao_social", "obrigatorio", "percentual_uso", "produto_retirada", "vencimento_higienizado", "utiliza_produto_perfil", "horario_inicio", "horario_fim",
  "centro_custo_id", "tipo_vencimento", "classe_tipo", "tipo_produto_pais", "produtos",
  "obrigatorio", "vencimento_higienizado", "grupo_produto_id", "segunda", "terca", "quarta",
  "quinta", "sexta", "sabado", "domingo", "tipo", "setor", "padrao", "eepi", "grupo_produto_id", "tipo_produto_id", "marca_id",
  "medida_id", "deposito_id", "estoque_id", "perfil_id", "cargo_id", "motivo_entrada_id", "data_entrada",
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
    const raw = await readJson(response);
    // Some documented list routes wrap the paginator in a single-element array.
    const envelope = Array.isArray(raw) && raw.length === 1 && raw[0] && typeof raw[0] === "object" && "status" in raw[0] && "data" in raw[0] ? raw[0] : raw;
    const body = envelope as Record<string, unknown>;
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
