const CATALOG_PAGE_SIZE = 100;

function encodeCursor(value: { version: 1; catalogHash: string; offset: number }) {
  return btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeCursor(cursor: string): { version: 1; catalogHash: string; offset: number } | null {
  try {
    const base64 = cursor.replaceAll("-", "+").replaceAll("_", "/");
    const value = JSON.parse(atob(base64)) as Record<string, unknown>;
    if (value.version !== 1 || typeof value.catalogHash !== "string" || !/^[0-9a-f]{64}$/.test(value.catalogHash)
      || typeof value.offset !== "number" || !Number.isSafeInteger(value.offset) || value.offset < 1) return null;
    return value as { version: 1; catalogHash: string; offset: number };
  } catch {
    return null;
  }
}

async function catalogHash<T extends { name: string }>(items: T[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(items));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function paginateMcpCatalog<T extends { name: string }>(items: T[], cursor?: string, pageSize = CATALOG_PAGE_SIZE) {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > CATALOG_PAGE_SIZE) throw new Error("Invalid catalog page size.");
  const hash = await catalogHash(items);
  const decoded = cursor === undefined ? null : decodeCursor(cursor);
  if (cursor !== undefined && (!decoded || decoded.catalogHash !== hash || decoded.offset >= items.length)) {
    throw new Error("Invalid or expired catalog cursor.");
  }
  const offset = decoded?.offset ?? 0;
  const page = items.slice(offset, offset + pageSize);
  const nextOffset = offset + page.length;
  return {
    items: page,
    ...(nextOffset < items.length ? { nextCursor: encodeCursor({ version: 1, catalogHash: hash, offset: nextOffset }) } : {}),
  };
}
