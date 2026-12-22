/** Accept only the two spellings of this origin's MCP resource. */
export function canonicalResource(origin: string) {
  return `${origin}/mcp/`;
}

export function normalizeMcpResource(resource: string, origin: string): string | null {
  const canonical = canonicalResource(origin);
  return resource === canonical || resource === `${origin}/mcp` ? canonical : null;
}
