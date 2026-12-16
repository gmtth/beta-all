/** Canonical client-scope keys, preserving punctuation and Unicode distinctions. */
export function normalizeClientScopeKey(value: string): string {
  const canonical = value.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
  if (!canonical) return "";

  const tokens: string[] = [];
  let asciiWord = "";
  const flushAsciiWord = () => {
    if (!asciiWord) return;
    tokens.push(`v${asciiWord}`);
    asciiWord = "";
  };

  for (const character of canonical) {
    if (/^[a-z0-9]$/.test(character)) {
      asciiWord += character;
      continue;
    }
    flushAsciiWord();
    tokens.push(character === " " ? "s" : `p${character.codePointAt(0)!.toString(16)}`);
  }
  flushAsciiWord();

  const key = tokens.join("-");
  return key.length <= 120 ? key : "";
}

/** Decode current keys for the admin editor; show old slugs readably without rewriting them. */
export function clientScopeKeyToLabel(value: string | null | undefined): string {
  if (!value) return "";
  let label = "";
  for (const token of value.split("-")) {
    if (token === "s") label += " ";
    else if (/^v[a-z0-9]+$/.test(token)) label += token.slice(1);
    else if (/^p[0-9a-f]+$/.test(token)) {
      const codePoint = Number.parseInt(token.slice(1), 16);
      if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) return value.replace(/-/g, " ");
      label += String.fromCodePoint(codePoint);
    } else return value.replace(/-/g, " ");
  }
  return label;
}

/** Stored values must remain valid under the existing Supabase CHECK constraint. */
export function isClientScopeKey(value: string): boolean {
  return value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
/** Resolve proposal inputs without encoding an already canonical key again.
 * The optional format disambiguates legacy slugs and names shaped like keys.
 */
export function resolveClientScopeKey(value: string, format?: "key" | "name"): string {
  if (format === "key") return isClientScopeKey(value) ? value : "";
  if (format !== "name" && isClientScopeKey(value)
    && normalizeClientScopeKey(clientScopeKeyToLabel(value)) === value) return value;
  return normalizeClientScopeKey(value);
}
