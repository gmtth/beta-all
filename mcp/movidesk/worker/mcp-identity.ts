/** Public MCP identity shared by modern discovery and the legacy handshake. */
export const MCP_SERVER_INFO = Object.freeze({ name: "iris-mcp", version: "1.1.0" });

export function mcpServerInfo(origin: string) {
  return {
    ...MCP_SERVER_INFO,
    icons: [{ src: new URL("/iris-wireframe.svg", origin).href, mimeType: "image/svg+xml", sizes: ["any"] }],
  };
}
