import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { KNOWLEDGE_READ_SCOPE } from "../app/oauth/clients";
import type { SupabaseWorkProcessStore, WorkProcessSearchResult } from "./supabase-work-processes";

const WORK_PROCESS_SEARCH_URI = "iris://work-processes/search/{query}";
const MAX_RESOURCE_RESULTS = 8;

type WorkProcessResourceOptions = {
  resource: string;
  authorizeRead: () => Promise<OAuthPrincipalAuthorization>;
  onObservedChange?: (uri: string, content: unknown) => Promise<void>;
};

export function registerWorkProcessResources(
  server: McpServer,
  store: SupabaseWorkProcessStore,
  options: WorkProcessResourceOptions,
) {
  server.registerResource(
    "approved-work-process-search",
    new ResourceTemplate(WORK_PROCESS_SEARCH_URI, { list: async () => ({ resources: [] }) }),
    {
      title: "Pesquisar processos aprovados",
      description: "Consulta somente itens de processos aprovados e sem escopo de cliente. Retorna IDs e conteúdo dos itens, sem títulos dos processos. Para conteúdo específico de um cliente, use work_process_search informando o cliente. Propostas pendentes não são expostas.",
      mimeType: "application/json",
      scopeChallenge: async () => {
        const authorization = await options.authorizeRead();
        return authorization.authorized
          ? undefined
          : { error: authorization.error, resource: options.resource, scopes: [KNOWLEDGE_READ_SCOPE] };
      },
    },
    async (uri, variables) => {
      let query = "";
      try {
        query = typeof variables.query === "string" ? decodeURIComponent(variables.query).trim() : "";
      } catch {
        throw new Error("A busca de processos aprovados está inválida.");
      }
      if (query.length < 3 || query.length > 500) {
        throw new Error("Informe uma busca de 3 a 500 caracteres para consultar processos aprovados.");
      }

      let fetched: WorkProcessSearchResult[];
      try {
        fetched = await store.search(query, null, MAX_RESOURCE_RESULTS + 1, 0, false);
      } catch {
        throw new Error("A busca de processos aprovados está temporariamente indisponível.");
      }
      const results = fetched.slice(0, MAX_RESOURCE_RESULTS).map((item) => {
        return Object.fromEntries(Object.entries(item).filter(([key]) =>
          key !== "processTitle" && key !== "processSummary" && key !== "matchedIn"
        ));
      });
      const contents = {
        results,
        returned: results.length,
        hasMore: fetched.length > MAX_RESOURCE_RESULTS,
      };
      await options.onObservedChange?.(uri.href, contents);
      return {
        contents: [{
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(contents),
        }],
      };
    },
  );
}
