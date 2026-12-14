import { expect, test } from "@playwright/test";

const makeProposal = (index: number) => ({
  proposalId: `proposal-${index}`,
  targetProcessId: null,
  processTitle: `Processo sintético ${index}`,
  processSummary: "Resumo sintético sem dados reais.",
  changeSummary: "Registrar regra de teste.",
  status: "pending" as const,
  createdByEmail: "reviewer@example.invalid",
  createdAt: "2026-12-07T12:00:00.000Z",
  decidedByEmail: null,
  decidedAt: null,
  decisionNote: null,
  changes: [{
    id: `change-${index}`, ordinal: 0, operation: "add_item", item_kind: "rule",
    content: `Conteúdo sintético ${index}`, classification: "internal" as const,
    client_scope_key: null, base_revision_content: null, related_process_title: null,
  }],
});

test("loads the next 50-item page without losing the first page", async ({ page }) => {
  const requestedOffsets: string[] = [];
  await page.route("**/api/admin/work-processes**", async (route) => {
    const url = new URL(route.request().url());
    const offset = url.searchParams.get("offset") ?? "0";
    requestedOffsets.push(offset);
    const rows = offset === "0" ? Array.from({ length: 50 }, (_, i) => makeProposal(i + 1)) : [makeProposal(51)];
    await route.fulfill({ json: { data: rows } });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Processo sintético 1", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Processo sintético 50", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais propostas" }).click();
  await expect(page.getByRole("heading", { name: "Processo sintético 51", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Processo sintético 1", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Carregar mais propostas" })).toHaveCount(0);
  expect(requestedOffsets).toEqual(["0", "50"]);
});

test("keeps the loaded queue after a paging error and retries from the same offset", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/admin/work-processes**", async (route) => {
    const offset = new URL(route.request().url()).searchParams.get("offset") ?? "0";
    if (offset === "0") return route.fulfill({ json: { data: Array.from({ length: 50 }, (_, i) => makeProposal(i + 1)) } });
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: "unavailable" } });
    return route.fulfill({ json: { data: [makeProposal(51)] } });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Processo sintético 1", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais propostas" }).click();
  await expect(page.getByRole("alert")).toContainText("base ou as RPCs");
  await expect(page.getByRole("heading", { name: "Processo sintético 1", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais propostas" }).click();
  await expect(page.getByRole("heading", { name: "Processo sintético 51" })).toBeVisible();
  expect(attempts).toBe(2);
});

test("does not report an empty queue after a failed load and recovers on refresh", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/admin/work-processes**", async (route) => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({
      status: 503,
      json: { error: "work_process_store_unavailable", diagnostic: "invalid_response" },
    });
    return route.fulfill({ json: { data: [makeProposal(1)] } });
  });

  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("formato inesperado");
  await expect(page.getByText("Não há propostas pendentes.")).toHaveCount(0);
  await page.getByRole("button", { name: "Atualizar propostas" }).click();
  await expect(page.getByRole("heading", { name: "Processo sintético 1" })).toBeVisible();
  await expect(page.getByText("Não há propostas pendentes.")).toHaveCount(0);
  expect(attempts).toBe(2);
});

test("edits classification before approval and refreshes the queue", async ({ page }) => {
  let postBody: Record<string, unknown> | undefined;
  await page.route("**/api/admin/work-processes**", async (route) => {
    if (route.request().method() === "POST") {
      postBody = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: { data: postBody ? [] : [makeProposal(1)] } });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Processo sintético 1" })).toBeVisible();
  await page.getByLabel("Classificação").selectOption("shareable");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Aprovar e ativar" }).click();
  await expect(page.getByText("Não há propostas pendentes.")).toBeVisible();
  expect(postBody).toMatchObject({
    proposal_id: "proposal-1",
    decision: "approved",
    classification_edits: [{ id: "change-1", classification: "shareable", client_scope_key: null }],
  });
});

test("explains a changed proposal state without reporting a database outage", async ({ page }) => {
  await page.route("**/api/admin/work-processes**", async (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 409, json: { error: "proposal_state_changed" } });
    }
    return route.fulfill({ json: { data: [makeProposal(1)] } });
  });

  await page.goto("/");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Aprovar e ativar" }).click();
  await expect(page.getByRole("alert")).toContainText("mudou desde o carregamento");
  await expect(page.getByRole("alert")).toContainText("revise novamente");
  await expect(page.getByRole("alert")).not.toContainText("disponibilidade da base");
  await expect(page.getByRole("heading", { name: "Processo sintético 1" })).toBeVisible();
});

test("canceling rejection sends no decision; confirming it records the rejection", async ({ page }) => {
  let postBody: Record<string, unknown> | undefined;
  await page.route("**/api/admin/work-processes**", async (route) => {
    if (route.request().method() === "POST") {
      postBody = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ json: { data: postBody ? [] : [makeProposal(1)] } });
  });

  await page.goto("/");
  const reject = page.getByRole("button", { name: "Recusar" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await reject.click();
  expect(postBody).toBeUndefined();
  await expect(reject).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await reject.click();
  await expect(page.getByText("Não há propostas pendentes.")).toBeVisible();
  expect(postBody).toMatchObject({ proposal_id: "proposal-1", decision: "rejected", decision_note: null });
});
