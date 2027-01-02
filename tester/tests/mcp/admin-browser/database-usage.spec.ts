import { expect, test, type Page } from "@playwright/test";

const usage = { sourceSamples: { movidesk: { recordsSampled: 50, chunksSampled: 100, textBytesSampled: 2048, complete: false }, clickup: { recordsSampled: 0, chunksSampled: 0, textBytesSampled: 0, complete: true } }, quota: { bytes: 300 * 1024 * 1024, confirmedAt: "2027-01-01T00:00:00Z", estimatedRemainingBytes: 200 * 1024 * 1024 }, measuredAt: "2027-01-02T12:00:00Z", databaseBytes: 104857600, sharedKnowledgeBytes: 73400320, workProcessBytes: 1048576, otherBytes: 30408704 };

async function mockAdmin(page: Page, fail = false) {
  let requests = 0;
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/database/usage")) {
      requests++;
      return route.fulfill(fail && requests === 1 ? { status: 503, json: { diagnostic: "rpc_not_found" } } : { json: usage });
    }
    if (path.endsWith("/overview")) return route.fulfill({ json: { connection: { status: "online", diagnostic: "available", latencyMs: 12 }, knowledge: { status: "unavailable", diagnostic: "rpc_not_found", data: null } } });
    if (path.endsWith("/users")) return route.fulfill({ json: [] });
    return route.fulfill({ status: 503, json: { diagnostic: "rpc_not_found" } });
  });
  return () => requests;
}

for (const viewport of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
  test(`shows usage in the Supabase section at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const requests = await mockAdmin(page);
    await page.goto("/?panel=usage");
    expect(requests()).toBe(0);
    await page.getByRole("button", { name: "Expandir Supabase" }).click();
    const panel = page.getByRole("region", { name: "Uso do PostgreSQL" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("100 MiB", { exact: true })).toBeVisible();
    await expect(panel.locator(".database-usage-total > div").filter({ hasText: "Saldo estimado da quota do banco" }).getByText("200 MiB", { exact: true })).toBeVisible();
    await expect(panel.locator("dl > div").filter({ hasText: "Movidesk" }).getByText("amostra parcial", { exact: false })).toBeVisible();
    await expect(panel.getByText(/^0 registros/)).toBeVisible();
    await expect(panel.getByRole("img", { name: "Distribuição do tamanho físico do banco" })).toBeVisible();
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.getByRole("button", { name: "Atualizar painel" }).click();
    await expect.poll(requests).toBe(2);
    await page.getByRole("button", { name: "Recolher Supabase" }).click();
    await expect(panel).toHaveCount(0);
  });
}

test("explains missing measurement and retries", async ({ page }) => {
  await mockAdmin(page, true);
  await page.goto("/?panel=usage");
  await page.getByRole("button", { name: "Expandir Supabase" }).click();
  await expect(page.getByText("Medição ainda não disponível no banco")).toBeVisible();
  await page.getByRole("region", { name: "Uso do PostgreSQL" }).getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText("100 MiB", { exact: true })).toBeVisible();
});

for (const viewport of [{ width: 1200, height: 900 }, { width: 390, height: 844 }]) {
  test(`shows unavailable quota and physical attribution at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockAdmin(page);
    await page.route("**/api/admin/database/usage", (route) => route.fulfill({
      json: {
        measuredAt: "2027-01-02T12:00:00Z",
        databaseBytes: 104857600,
        sharedKnowledgeBytes: null,
        workProcessBytes: 1048576,
        otherBytes: null,
        quota: null,
        sourceSamples: { movidesk: null, clickup: null },
      },
    }));
    await page.goto("/?panel=usage");
    await page.getByRole("button", { name: "Expandir Supabase" }).click();
    const panel = page.getByRole("region", { name: "Uso do PostgreSQL" });
    await expect(panel.getByText("Saldo estimado da quota do banco").locator("..").getByText("Indisponível")).toBeVisible();
    await expect(panel.getByText("Conhecimento compartilhado").locator("..").getByText("Indisponível")).toBeVisible();
    await expect(panel.getByText("Outros dados e estruturas").locator("..").getByText("Indisponível")).toBeVisible();
    await expect(panel.getByRole("img", { name: "Distribuição do tamanho físico do banco" })).toHaveCount(0);
    await expect(panel.getByText("Origem indisponível")).toHaveCount(2);
    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });
}
