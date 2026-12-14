import { expect, test, type Page } from "@playwright/test";

const makeGroup = (index: number) => ({
  group_id: `group-${index}`,
  cluster_id: null,
  category: "tool_capability",
  label: `Revisão sintética ${index}`,
  summary: `Resumo curto do grupo sintético ${index}.`,
  status: "new",
  event_count: 1,
  last_recorded_at: "2026-12-10T12:00:00.000Z",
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
