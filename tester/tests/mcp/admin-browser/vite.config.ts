import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: fileURLToPath(new URL("../../../../mcp/movidesk/node_modules/.vite-iris-admin", import.meta.url)),
  plugins: [react()],
  server: { port: 4178, strictPort: true },
});
