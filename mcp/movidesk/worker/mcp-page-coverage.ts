import { z } from "zod";

const sourcePageCoverage = z.object({
  scope: z.literal("page_only").describe("A observação cobre somente esta página da fonte."),
  returned: z.number().int().min(0).describe("Registros desta página considerados na resposta."),
  total: z.number().int().nullable().describe("Total global informado pela origem, ou null quando desconhecido."),
  state: z.enum(["end_observed", "more_possible", "limit_reached", "skipped_done"]).describe("Fim observado, possível continuação, limite da origem ou fonte já concluída pelo cliente."),
  nextSkip: z.number().int().nullable().describe("Offset para continuar esta fonte, ou null quando indisponível."),
});

export const ticketPageCoverageSchema = z.object({
  current: sourcePageCoverage.describe("Cobertura de /tickets nesta chamada."),
  historical: sourcePageCoverage.describe("Cobertura de /tickets/past nesta chamada."),
}).describe("Cobertura por fonte. Fontes independentes podem mudar entre chamadas.");

export function ticketPageCoverage(source: {
  returned: number;
  truncated: boolean;
  limitReached: boolean;
  nextSkip: number | null;
  skipped: boolean;
}) {
  return {
    scope: "page_only" as const,
    returned: source.returned,
    total: null,
    state: source.skipped ? "skipped_done" as const
      : source.limitReached ? "limit_reached" as const
      : source.truncated ? "more_possible" as const : "end_observed" as const,
    nextSkip: source.skipped || source.limitReached ? null : source.nextSkip,
  };
}
