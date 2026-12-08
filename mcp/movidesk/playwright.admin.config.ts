import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/admin-browser",
  testMatch: "work-process-admin.spec.ts",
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
