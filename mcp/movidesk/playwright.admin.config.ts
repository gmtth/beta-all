import { defineConfig } from "../../node_modules/@playwright/test/index.mjs";

export default defineConfig({
  testDir: "../../tester/tests/mcp/admin-browser",
  testMatch: "*.spec.ts",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4178",
    browserName: "chromium",
    headless: true,
  },
  webServer: {
    command: "npm run test:admin-browser:server",
    url: "http://127.0.0.1:4178",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
