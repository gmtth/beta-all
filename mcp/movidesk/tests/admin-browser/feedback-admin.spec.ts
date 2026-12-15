import { expect, test, type Page } from "@playwright/test";

const makeGroup = (index: number, status = "new", confidence: number | null = null, grouping_source: string | null = null) => ({
  group_id: `group-${index}`,
  cluster_id: null,
  category: "tool_capability",
  label: `Revisão sintética ${index}`,
  summary: `Resumo curto do grupo sintético ${index}.`,
  status,
  event_count: 1,
  last_recorded_at: "2026-12-10T12:00:00.000Z",
  confidence,
  grouping_source,
});

const makeEvent = (index: number) => ({
  event_id: `event-${index}`,
  event_type: "feedback",
  category: "tool_capability",
  signal_source: "explicit_user",
  feedback_polarity: "negative",
  friction_level: 1,
  frustration_evidence: `Evidência sintética ${index}`,
  actor_email: `analyst${index}@example.invalid`,
  context: { goal_summary: `Objetivo sintético ${index}`, observed_outcome: "Nenhum resultado retornado.", identified_gap: "Falta contexto adicional." },
  declared_reason: null,
  reason_category: null,
  reason_inference: null,
  reason_confidence: null,
  review_status: "new",
  recorded_at: "2026-12-10T12:00:00.000Z",
  profanity: [],
});

async function mockFeedbackApi(page: Page) {
  const eventRequests: string[] = [];
  let reviewBody: Record<string, unknown> | undefined;
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      reviewBody = request.postDataJSON();
      return route.fulfill({ json: { success: true } });
    }
    const url = new URL(request.url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: {
        months: 1,
        by_category: [{ category: "tool_capability", count: 2 }],
        by_friction_level: [{ level: 1, count: 2 }],
        by_signal_source: [{ source: "explicit_user", count: 2 }],
        by_analyst: [{ user_id: "analyst-1", email: "analyst@example.invalid", count: 2 }],
        unidentified_count: 0,
        profanity_occurrences: 0,
      } } });
      case "groups": return route.fulfill({ json: { data: [makeGroup(1), makeGroup(2)] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": {
        const groupId = url.searchParams.get("group_id") ?? "";
        eventRequests.push(groupId);
        return route.fulfill({ json: { data: [makeEvent(groupId === "group-1" ? 1 : 2)] } });
      }
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  return { eventRequests, getReviewBody: () => reviewBody };
}

test("explains that a master-approved cluster key does not confirm each event cause", async ({ page }) => {
  await page.route("**/api/admin/feedback**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [makeGroup(1, "confirmed")] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(1)] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await expect(page.getByText("Chave aprovada")).toBeVisible();
  await expect(page.getByText("A chave agrupa novas ocorrências; isso não confirma a causa de cada evento.")).toBeVisible();
});

test("shows the original uncalibrated score only for a pending AI group", async ({ page }) => {
  await page.route("**/api/admin/feedback**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [makeGroup(1, "suggested", 0.86, "ai")] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(1)] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await expect(page.getByText("Score original da sugestão da Íris: 0,86/1.")).toBeVisible();
  await expect(page.getByText("Estimativa heurística não calibrada; não é probabilidade de correspondência nem confirma causa ou conhecimento.")).toBeVisible();
});

test("does not show the original AI suggestion score for confirmed groups", async ({ page }) => {
  await page.route("**/api/admin/feedback**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [makeGroup(1, "confirmed", 0.86, "ai")] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(1)] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await expect(page.getByText("Chave aprovada")).toBeVisible();
  await expect(page.getByText(/Score original da sugestão da Íris/)).toHaveCount(0);
});

test("separates one event from its group and preserves its context as a standalone item", async ({ page }) => {
  const eventId = "5b700000-0000-4000-8000-000000000001";
  const clusterId = "5b700000-0000-4000-8000-000000000002";
  let separated = false;
  let splitRequest: Record<string, unknown> | undefined;
  let confirmation = "";
  page.on("dialog", async (dialog) => { confirmation = dialog.message(); await dialog.accept(); });
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      splitRequest = request.postDataJSON() as Record<string, unknown>;
      separated = true;
      return route.fulfill({ json: { separated: true } });
    }
    const url = new URL(request.url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: separated ? [makeGroup(3)] : [
        { ...makeGroup(1, "suggested"), cluster_id: clusterId },
      ] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [{ ...makeEvent(1), event_id: eventId }] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });

  await page.goto("/?panel=feedback");
  await page.getByRole("button", { name: "Separar do grupo" }).click();
  await expect.poll(() => splitRequest).toEqual({ action: "split_cluster", object_id: eventId, expected_cluster_id: clusterId });
  expect(confirmation).toContain("evento, contexto e termos identificados serão mantidos");
  expect(confirmation).toContain("Ocorrências futuras ainda podem ser associadas");
  await expect(page.getByRole("heading", { name: "Revisão sintética 3" })).toBeVisible();
  await expect(page.getByText("Objetivo sintético 1")).toBeVisible();
});

test("cancelling event separation sends no request", async ({ page }) => {
  const eventId = "5b700000-0000-4000-8000-000000000003";
  const clusterId = "5b700000-0000-4000-8000-000000000004";
  let splitRequests = 0;
  page.on("dialog", (dialog) => void dialog.dismiss());
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      splitRequests += 1;
      return route.fulfill({ json: { separated: true } });
    }
    const url = new URL(request.url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [{ ...makeGroup(1, "suggested"), cluster_id: clusterId }] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [{ ...makeEvent(1), event_id: eventId }] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await page.getByRole("button", { name: "Separar do grupo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  expect(splitRequests).toBe(0);
});

test("merges a reviewed source group into an explicitly selected compatible destination", async ({ page }) => {
  let merged = false;
  let mergeRequest: Record<string, unknown> | undefined;
  let confirmation = "";
  page.on("dialog", async (dialog) => { confirmation = dialog.message(); await dialog.accept(); });
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      mergeRequest = request.postDataJSON() as Record<string, unknown>;
      merged = true;
      return route.fulfill({ json: { merged: true } });
    }
    const url = new URL(request.url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: merged ? [makeGroup(2, "confirmed")] : [
        { ...makeGroup(1, "suggested", 0.84, "ai"), cluster_id: "cluster-source", category: "knowledge_coverage" },
        { ...makeGroup(2, "confirmed"), cluster_id: "cluster-target", category: "knowledge_coverage" },
        { ...makeGroup(3, "suggested", 0.83, "ai"), cluster_id: "cluster-pending", category: "knowledge_coverage" },
      ] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(1)] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });

  await page.goto("/?panel=feedback");
  await expect(page.getByLabel("Mesclar este grupo em").locator('option[value="cluster-pending"]')).toHaveCount(0);
  await page.getByLabel("Mesclar este grupo em").selectOption("cluster-target");
  await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Recolher eventos" })).toBeVisible();
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  await page.getByRole("button", { name: "Mesclar grupos" }).click();
  await expect.poll(() => mergeRequest).toEqual({ action: "merge_clusters", source_cluster_id: "cluster-source", target_cluster_id: "cluster-target" });
  expect(confirmation).toContain("A chave do grupo de origem continuará como um alias");
  expect(confirmation).toContain("não confirma causa, solução ou conhecimento");
  await expect(page.getByRole("heading", { name: "Revisão sintética 2" })).toBeVisible();
});

test("cancelling a group merge leaves both clusters untouched", async ({ page }) => {
  let mergeRequests = 0;
  page.on("dialog", (dialog) => void dialog.dismiss());
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      mergeRequests += 1;
      return route.fulfill({ json: { merged: true } });
    }
    const url = new URL(request.url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [
        { ...makeGroup(1, "suggested", 0.84, "ai"), cluster_id: "cluster-source", category: "knowledge_coverage" },
        { ...makeGroup(2, "confirmed"), cluster_id: "cluster-target", category: "knowledge_coverage" },
      ] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(1)] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await page.getByLabel("Mesclar este grupo em").selectOption("cluster-target");
  await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Recolher eventos" })).toBeVisible();
  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  await page.getByRole("button", { name: "Mesclar grupos" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  expect(mergeRequests).toBe(0);
});

test("shows one feedback group at a time and loads each event only when focused", async ({ page }) => {
  const api = await mockFeedbackApi(page);
  await page.goto("/?panel=feedback");

  await expect(page.getByRole("heading", { name: "Último mês" })).toBeVisible();
  await expect(page.getByText("Registros por analista e gestão do histórico")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Revisão sintética 2" })).toHaveCount(0);
  await expect(page.getByRole("progressbar", { name: "Posição entre os grupos de feedback" })).toHaveAttribute("aria-valuetext", "1 de 2 grupos carregados");
  await expect(page.getByText("Objetivo sintético 1")).toBeVisible();
  expect(api.eventRequests).toEqual(["group-1"]);

  await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 2" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toHaveCount(0);
  await expect(page.getByText("Objetivo sintético 2")).toBeVisible();
  expect(api.eventRequests).toEqual(["group-1", "group-2"]);

  await page.getByRole("button", { name: "Anterior" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  expect(api.eventRequests).toEqual(["group-1", "group-2"]);
});

test("keeps event review actions and analyst history management available", async ({ page }) => {
  const api = await mockFeedbackApi(page);
  await page.goto("/?panel=feedback");
  await expect(page.getByRole("button", { name: "Marcar em revisão" })).toBeVisible();
  await page.getByRole("button", { name: "Marcar em revisão" }).click();
  await expect.poll(api.getReviewBody).toMatchObject({ object_type: "event", object_id: "event-1", action: "review" });

  const analystHistory = page.locator("details.feedback-analyst-history");
  await analystHistory.locator("summary").click();
  await expect(analystHistory.getByText("analyst@example.invalid")).toBeVisible();
  await expect(analystHistory.getByRole("button", { name: "Apagar histórico" })).toBeVisible();
});

test("advances to the next 25-group page from the focused card", async ({ page }) => {
  const requestedOffsets: string[] = [];
  await page.route("**/api/admin/feedback**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "POST") return route.fulfill({ json: { success: true } });
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": {
        const offset = url.searchParams.get("offset") ?? "0";
        requestedOffsets.push(offset);
        const groups = offset === "0" ? Array.from({ length: 25 }, (_, index) => makeGroup(index + 1)) : [makeGroup(26)];
        return route.fulfill({ json: { data: groups } });
      }
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": return route.fulfill({ json: { data: [makeEvent(Number(url.searchParams.get("group_id")?.replace("group-", "") ?? "1"))] } });
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });

  await page.goto("/?panel=feedback");
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  for (let index = 2; index <= 25; index += 1) await page.getByRole("button", { name: "Próximo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 25" })).toBeVisible();
  await page.getByRole("button", { name: "Próximo grupo" }).click();
  await expect(page.getByRole("heading", { name: "Revisão sintética 26" })).toBeVisible();
  expect(requestedOffsets).toEqual(["0", "25"]);
});

test("keeps the feedback review card and navigation usable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockFeedbackApi(page);
  await page.goto("/?panel=feedback");
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Próximo" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("opens offensive-term events and distinguishes declared reasons from recorded hypotheses", async ({ page }) => {
  await page.route("**/api/admin/feedback**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 1 } } });
      case "groups": return route.fulfill({ json: { data: [] } });
      case "profanity": return route.fulfill({ json: { data: [{ normalized_term: "palavra", target: "beta", reason_category: "slow_response", actor_user_id: "analyst-1", actor_email: "analyst@example.invalid", identified: true, event_count: 1 }] } });
      case "profanity-events": {
        expect(url.searchParams.get("actor_user_id")).toBe("analyst-1");
        expect(url.searchParams.get("identified")).toBe("true");
        expect(url.searchParams.get("reason_category")).toBe("slow_response");
        return route.fulfill({ json: { data: [{
          event_id: "event-1", actor_email: "analyst@example.invalid", context: { goal_summary: "Consultar chamados", observed_outcome: "A consulta excedeu o tempo esperado", identified_gap: "Latência elevada" },
          declared_reason: null, reason_category: "slow_response", reason_inference: "A espera pode ter contribuído para a reação", reason_confidence: 0.8,
          frustration_evidence: "none", friction_level: 0, event_type: "self_diagnosis", signal_source: "agent_self_report",
          review_status: "new", recorded_at: "2026-12-10T12:00:00.000Z", exact_term: "Palavra", target: "beta",
        }] } });
      }
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });

  await page.goto("/?panel=feedback");
  await page.getByRole("button", { name: "Ver contexto" }).click();
  await expect(page.getByText("Latência elevada")).toBeVisible();
  await expect(page.getByText("Não há um motivo declarado neste registro.")).toBeVisible();
  await expect(page.getByText("Hipótese registrada:")).toBeVisible();
  await expect(page.getByText("categoria registrada: lentidão")).toBeVisible();
});

test("paginates individual events when a group has more than 25 records", async ({ page }) => {
  const eventOffsets: string[] = [];
  await page.route("**/api/admin/feedback**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.searchParams.get("view")) {
      case "summary": return route.fulfill({ json: { data: { months: 1, by_category: [], by_friction_level: [], by_signal_source: [], by_analyst: [], unidentified_count: 0, profanity_occurrences: 0 } } });
      case "groups": return route.fulfill({ json: { data: [makeGroup(1)] } });
      case "profanity": return route.fulfill({ json: { data: [] } });
      case "events": {
        const offset = Number(url.searchParams.get("offset") ?? 0);
        eventOffsets.push(String(offset));
        const count = offset === 0 ? 25 : 1;
        return route.fulfill({ json: { data: Array.from({ length: count }, (_, index) => makeEvent(offset + index + 1)) } });
      }
      default: return route.fulfill({ status: 400, json: { error: "unexpected_view" } });
    }
  });
  await page.goto("/?panel=feedback");
  await expect(page.getByRole("heading", { name: "Revisão sintética 1" })).toBeVisible();
  await page.getByRole("button", { name: "Carregar mais eventos" }).click();
  await expect(page.getByText("Objetivo sintético 26")).toBeVisible();
  expect(eventOffsets).toEqual(["0", "25"]);
});
