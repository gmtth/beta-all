/** Encrypted, short-lived Cencihub sessions. OAuth grant hashes remain in D1. */
export const CENCI_ORIGIN = "https://cencihubhomologacao.com.br";
/** Cencihub credentials are accepted only on the HML Iris host or local development. */
export function isCenciHmlOrigin(origin: string) {
  try {
    const url = new URL(origin);
    return url.origin === origin && (origin === "https://beta-mcp-homolog.thngrns.chatgpt.site"
      || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)));
  } catch { return false; }
}
export const CENCI_SESSION_MAX_MS = 15 * 60 * 1000;
type Binding = { userId: string; clientId: string; resource: string };
type Session = Binding & { token: string; expiresAt: number };
type Purpose = "code" | "access" | "refresh";
const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
function encode(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decode(value: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("invalid encoding");
  return Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
}
async function key(secret: string | undefined) {
  if (!secret) throw new Error("session key unavailable");
  const bytes = decode(secret.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
  if (bytes.length !== 32) throw new Error("session key unavailable");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function sealCenciSession(session: Session, purpose: Purpose, secret: string | undefined) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode("iris-cenci-v1:" + purpose) },
    await key(secret), enc.encode(JSON.stringify(session)));
  return "cenci1." + encode(iv) + "." + encode(new Uint8Array(ciphertext));
}
export async function openCenciSession(value: string, purpose: Purpose, secret: string | undefined,
  binding: Partial<Binding>, now = Date.now()): Promise<Session | null> {
  try {
    if (value.length > 16000) return null;
    const parts = value.split(".");
    if (parts.length !== 3 || parts[0] !== "cenci1") return null;
    const iv = decode(parts[1]);
    if (iv.length !== 12) return null;
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: enc.encode("iris-cenci-v1:" + purpose) },
      await key(secret), decode(parts[2]));
    const s = JSON.parse(dec.decode(plain)) as Session;
    if (!s || typeof s.token !== "string" || !s.token || s.token.length > 8192 || /[\s\x00-\x1f\x7f]/.test(s.token)
      || !s.userId || !s.clientId || !s.resource || !Number.isSafeInteger(s.expiresAt) || s.expiresAt <= now
      || (binding.userId !== undefined && s.userId !== binding.userId)
      || (binding.clientId !== undefined && s.clientId !== binding.clientId)
      || (binding.resource !== undefined && s.resource !== binding.resource)) return null;
    return s;
  } catch { return null; }
}
export function cenciSessionKeyAvailable(secret: string | undefined) {
  try { return !!secret && decode(secret.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")).length === 32; }
  catch { return false; }
}
/** Password is used only for this request and is never retained. */
export async function loginCenci(email: string, password: string, fetcher: typeof fetch = fetch, now = Date.now()) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 1024) return null;
  try {
    const response = await fetcher(CENCI_ORIGIN + "/api/v1/auth/login", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, password }), redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || Number(response.headers.get("content-length") ?? 0) > 32768) return null;
    const reader = response.body?.getReader();
    if (!reader) return null;
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 32768) { await reader.cancel(); return null; }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of chunks) { bytes.set(part, offset); offset += part.length; }
    const body = JSON.parse(dec.decode(bytes)) as { status?: unknown; access_token?: unknown; expires_in?: unknown };
    const ttl = Number(body.expires_in);
    if (body.status !== true || typeof body.access_token !== "string" || !body.access_token || body.access_token.length > 8192
      || /[\s\x00-\x1f\x7f]/.test(body.access_token) || !Number.isSafeInteger(ttl) || ttl < 2) return null;
    return { token: body.access_token, expiresAt: now + Math.min(ttl * 1000 - 1000, CENCI_SESSION_MAX_MS) };
  } catch { return null; }
}

/** The Cencihub connection has its own OAuth resource and is available only in HML. */
export function cenciResource(origin: string) { return origin + "/cenci/mcp/"; }

export function oauthScopesForOrigin(scopes: readonly string[], origin: string) {
  return scopes.filter(scope => scope !== "cencihub:read" || isCenciHmlOrigin(origin));
}
