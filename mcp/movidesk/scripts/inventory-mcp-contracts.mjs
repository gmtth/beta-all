import { build } from "esbuild";
import { dirname, resolve } from "node:path";

// Inspect the same serialized catalog served by the modern MCP transport.
// No tool is called and no external service or database is needed.
const bundle = await build({
  stdin: {
    contents: 'export { handleMcp, handleModernMcp } from "./worker/mcp.ts";',
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  banner: { js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(process.cwd() + "/package.json");' },
  plugins: [{
    name: "inventory-worker-bindings",
    setup(plugin) {
      plugin.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "cloudflare", namespace: "inventory" }));
      plugin.onResolve({ filter: /^next\/headers$/ }, () => ({ path: "headers", namespace: "inventory" }));
      plugin.onLoad({ filter: /.*/, namespace: "inventory" }, ({ path }) => ({
        contents: path === "cloudflare" ? "export const env = {};" : "export const headers = () => new Headers();",
        loader: "js",
      }));
    },
  }],
});
const moduleUrl = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64");
const { handleMcp, handleModernMcp } = await import(moduleUrl);
const meta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "local-contract-inventory", version: "1" },
  "io.modelcontextprotocol/clientCapabilities": {},
};
const tools = [];
let cursor;
do {
  const response = await handleModernMcp(new Request("http://127.0.0.1/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/list",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta, ...(cursor ? { cursor } : {}) } }),
  }), undefined, {}, "local-inventory-only");
  if (!response?.ok) throw new Error("MCP catalog request failed.");
  const payload = await response.json();
  if (!Array.isArray(payload.result?.tools)) throw new Error("Invalid MCP catalog response.");
  tools.push(...payload.result.tools);
  cursor = payload.result.nextCursor;
} while (cursor);

const legacyResponse = await handleMcp(new Request("http://127.0.0.1/mcp", {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
}));
if (!legacyResponse?.ok) throw new Error("Legacy MCP catalog request failed.");
const legacyBody = await legacyResponse.text();
const legacyPayload = JSON.parse(legacyBody.startsWith("{")
  ? legacyBody
  : legacyBody.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n"));
if (!Array.isArray(legacyPayload.result?.tools)) throw new Error("Invalid legacy MCP catalog response.");
const legacyTools = new Map(legacyPayload.result.tools.map((tool) => [tool.name, tool]));
const publicFields = ["name", "title", "description", "inputSchema", "outputSchema", "annotations", "_meta", "securitySchemes"];
const publicMetadata = (tool) => Object.fromEntries(publicFields.filter((key) => key in tool).map((key) => [key, tool[key]]));
// Ticket editing is exposed only on the modern transport.
const modernOnly = new Set(["movidesk_create_ticket", "movidesk_update_ticket", "movidesk_update_ticket_relation", "movidesk_manage_person"]);
const transportDifferences = tools.filter((tool) => {
  if (modernOnly.has(tool.name)) return legacyTools.has(tool.name);
  const legacy = legacyTools.get(tool.name);
  return !legacy || JSON.stringify(publicMetadata(tool)) !== JSON.stringify(publicMetadata(legacy));
}).map((tool) => tool.name);
for (const name of legacyTools.keys()) if (!tools.some((tool) => tool.name === name)) transportDifferences.push(name);

function missingDescriptions(schema, path = "$", found = []) {
  if (!schema || typeof schema !== "object") return found;
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    const childPath = path + "." + key;
    // Constraint-only subschemas may refer to properties described at the root.
    if (schema.type === "object" && (!child || typeof child.description !== "string" || !child.description.trim())) found.push(childPath);
    missingDescriptions(child, childPath, found);
  }
  if (schema.items && !Array.isArray(schema.items)) missingDescriptions(schema.items, path + "[]", found);
  for (const key of ["oneOf", "anyOf", "allOf"]) {
    for (const [index, child] of (schema[key] ?? []).entries()) missingDescriptions(child, path + "." + key + "[" + index + "]", found);
  }
  if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
    missingDescriptions(schema.additionalProperties, path + ".*", found);
  }
  return found;
}

const inventory = tools.map((tool) => ({
  name: tool.name,
  title: tool.title,
  securitySchemes: tool.securitySchemes,
  annotations: tool.annotations,
  inputType: tool.inputSchema?.type,
  outputType: tool.outputSchema?.type,
  transportMatches: !transportDifferences.includes(tool.name),
  missingInputDescriptions: missingDescriptions(tool.inputSchema),
  missingOutputDescriptions: missingDescriptions(tool.outputSchema),
  ...(process.argv.includes("--schemas") ? { inputSchema: tool.inputSchema, outputSchema: tool.outputSchema } : {}),
}));
if (process.argv.includes("--check")) {
  const problems = inventory.flatMap((tool) => {
    const issues = [];
    if (!tool.transportMatches) issues.push("transport metadata differs");
    if (tool.inputType !== "object" || tool.outputType !== "object") issues.push("missing object schema");
    if (!tool.securitySchemes?.length) issues.push("missing security scheme");
    for (const hint of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
      if (typeof tool.annotations?.[hint] !== "boolean") issues.push("missing annotation " + hint);
    }
    if (tool.missingInputDescriptions.length) issues.push("missing input descriptions");
    if (tool.missingOutputDescriptions.length) issues.push("missing output descriptions");
    return issues.map((issue) => tool.name + ": " + issue);
  });
  if (problems.length) {
    process.stderr.write(problems.join("\n") + "\n");
    process.exitCode = 1;
  } else {
    process.stdout.write("MCP contract inventory: " + inventory.length + " tools, matching transports.\n");
  }
} else
if (process.argv.includes("--output")) {
  const index = process.argv.indexOf("--output");
  if (!process.argv[index + 1]) throw new Error("Provide an output path after --output.");
  const { mkdir, writeFile } = await import("node:fs/promises");
  const output = resolve(process.argv[index + 1]);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(inventory, null, 2) + "\n");
} else {
  process.stdout.write(JSON.stringify(inventory, null, 2) + "\n");
}
