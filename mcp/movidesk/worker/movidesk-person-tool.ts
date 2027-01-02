import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { MovideskReader } from "./mcp-tools";
import { readMovideskCollection, InvalidMovideskResponseError, MovideskProxyError } from "./movidesk-response";
import { OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE } from "../app/oauth/clients";
import { McpAuthorizationFailure } from "./oauth-auth-challenge";
import { writeDiagnosticLabel } from "./movidesk-write-diagnostic";
import type { PersonWriteResult } from "./movidesk-person-write";

const text = z.string().trim().min(1).max(128);
const personId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
// Organization links are accepted only on creation. Service access and propagation
// must be explicitly bounded; provider defaults otherwise grant broader access.
const service = z.object({
  id: z.number().int().positive().max(9999999999).describe("ID do serviço existente e autorizado."),
  copyToChildren: z.literal(false).describe("Não copia o serviço aos descendentes."),
}).strict();
const relationshipBase = {
  id: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/).describe("ID da organização existente e autorizada."),
  forceChildrenToHaveSomeAgreement: z.literal(false).describe("Não propaga acordos aos descendentes."),
  includeInParents: z.literal(false).describe("Não inclui o vínculo nas organizações superiores."),
  loadChildOrganizations: z.literal(false).describe("Não carrega organizações descendentes."),
};
const relationship = z.discriminatedUnion("allowAllServices", [
  z.object({
    ...relationshipBase,
    allowAllServices: z.literal(false).describe("Acesso limitado aos serviços informados."),
    services: z.array(service).min(1).max(100).describe("Serviços explicitamente autorizados."),
  }).strict(),
  z.object({
    ...relationshipBase,
    allowAllServices: z.literal(true).describe("Concede acesso a todos os serviços da organização. Exige autorização explícita."),
    services: z.array(service).length(0).describe("Lista vazia quando o acesso a todos os serviços foi autorizado."),
  }).strict(),
]).refine(value => new Set(value.services.map(item => item.id)).size === value.services.length);
const fields = z.object({
  businessName: text.optional().describe("Nome da pessoa ou departamento, ou nome fantasia da empresa."),
  corporateName: text.optional().describe("Razão social da empresa."),
  isActive: z.boolean().optional().describe("Se o cadastro está ativo."),
  personType: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional().describe("1 pessoa, 2 empresa, 4 departamento."),
  profileType: z.literal(2).optional().describe("Somente cliente (2). A criação ou promoção de agentes não é permitida."),
  accessProfile: text.optional().describe("Perfil de acesso de agente existente. Alteração restrita a agentes existentes."),
  userName: z.string().trim().min(1).max(64).optional().describe("Login único da pessoa no domínio."),
  role: text.optional().describe("Cargo da pessoa."),
  bossId: personId.optional().describe("ID do superior cadastrado."),
  classification: text.optional().describe("Classificação da pessoa."),
  cultureId: z.string().trim().min(1).max(32).optional().describe("Idioma, como pt-BR."),
  timeZoneId: z.string().trim().min(1).max(64).optional().describe("Fuso horário IANA."),
  observations: z.string().max(10000).optional().describe("Observações do cadastro."),
  emails: z.array(z.object({ email: z.email().max(200).describe("Endereço de e-mail."), emailType: text.describe("Tipo de e-mail no Movidesk."), isDefault: z.boolean().describe("Se é o e-mail padrão.") }).strict()).optional()
    .describe("Lista final completa de e-mails. Substitui a lista existente quando enviada."),
  teams: z.array(text).optional().describe("Lista final de equipes de agente existente. Não concede perfil de agente a clientes."),
  relationships: z.array(relationship).min(1).max(50)
    .refine(values => new Set(values.map(value => value.id)).size === values.length)
    .optional().describe("Somente na criação. Informe IDs existentes e serviços explicitamente autorizados. Para acesso global autorizado, informe allowAllServices=true e services=[] e destaque o acesso global na confirmação. A propagação permanece desativada."),
}).strict();
const input = {
  operation: z.enum(["create", "update"]).describe("Criar uma pessoa ou editar um cadastro existente."),
  person_id: personId.optional().describe("ID exato da pessoa existente; obrigatório somente para edição."),
  fields: fields.describe("Dados da pessoa. Na edição, envie somente os campos alterados."),
};
const output = {
  outcome: z.enum(["verified", "accepted_pending", "uncertain", "blocked", "rejected", "unchanged"]).describe("Resultado da operação."),
  personId: z.string().describe("ID da pessoa, quando conhecido."),
  message: z.string().describe("Explicação e orientação sobre o resultado."),
};
type Client = Pick<MovideskReader, "searchPeople"> & {
  writePerson(operation: "create" | "update", id: string | undefined, fields: Record<string, unknown>): Promise<PersonWriteResult>;
};

function matches(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length
    && expected.every((value, i) => matches(actual[i], value));
  if (expected && typeof expected === "object") return !!actual && typeof actual === "object"
    && Object.entries(expected).every(([key, value]) => matches((actual as Record<string, unknown>)[key], value));
  return actual === expected;
}

// Report only requested field paths, never values returned by the provider.
function mismatches(actual: unknown, expected: unknown, path = ""): string[] {
  if (matches(actual, expected)) return [];
  if (Array.isArray(expected) && Array.isArray(actual) && actual.length === expected.length) {
    return expected.flatMap((value, index) => mismatches(actual[index], value, path + "[" + index + "]"));
  }
  if (expected && actual && typeof expected === "object" && typeof actual === "object" && !Array.isArray(expected)) {
    return Object.entries(expected).flatMap(([key, value]) => mismatches((actual as Record<string, unknown>)[key], value, path ? path + "." + key : key));
  }
  return [path || "cadastro"];
}

export function registerPersonTool(server: McpServer, client: Client, options: { token: string; authorize: () => Promise<void> }) {
  server.registerTool("movidesk_manage_person", {
    title: "Criar ou editar pessoa",
    description: "Cria uma pessoa ou edita campos de um cadastro existente no Movidesk. Antes de chamar, apresente a operação, o cadastro e todos os valores propostos; em edições, consulte a pessoa e mostre valores atuais e novos. E-mails enviados substituem a lista completa. A criação ou promoção de agentes não é permitida. Perfil de acesso e equipes só podem ser alterados em agentes existentes. Alterar atividade ou vínculos afeta permissões. Na criação com relationships, apresente na confirmação os IDs das organizações, serviços, allowAllServices e limites de propagação. Acesso global exige autorização explícita do usuário. Não invente vínculos nem serviços. A aprovação é gerenciada pelo cliente MCP. Exige leitura e escrita Movidesk. Em resultado incerto, confira o cadastro antes de repetir.",
    inputSchema: input, outputSchema: output,
    ...{ securitySchemes: [{ type: "oauth2" as const, scopes: [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE] }] },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  }, async args => {
    let id = args.person_id ?? "", started = false, accepted = false;
    const result = (outcome: z.infer<typeof output.outcome>, message: string) => ({
      isError: ["blocked", "rejected", "uncertain"].includes(outcome),
      content: [{ type: "text" as const, text: message }], structuredContent: { outcome, personId: id, message },
    });
    const read = async (key: string, includeRelationships = false, updateFields?: string[]) => {
      const expand = updateFields ? (["emails", "teams"].filter(key => updateFields.includes(key)).join(",") || undefined)
        : includeRelationships ? "emails,teams,relationships($expand=services)" : "emails,teams";
      const rows = readMovideskCollection(await client.searchPeople({ id: key, ...(expand ? { expand } : {}), top: 2 }, options.token));
      const person = rows[0] as Record<string, unknown> | undefined;
      if (rows.length !== 1 || !person || String(person.id) !== key) throw new Error("person");
      return person;
    };
    try {
      await options.authorize();
      const parsed = fields.safeParse(args.fields);
      if (!parsed.success || !Object.keys(parsed.data).length) return result("blocked", "Informe os campos válidos da pessoa. Nada foi enviado.");
      const data = parsed.data;
      if (args.operation === "create") {
        if (id || !data.businessName || data.isActive === undefined || !data.personType || !data.profileType
          || data.profileType !== 2 || data.accessProfile !== undefined || data.teams !== undefined) {
          return result("blocked", "Para criar, informe nome, atividade, tipo e perfil cliente (2). Agentes, perfil de acesso e equipes não são permitidos na criação. Não informe ID.");
        }
      } else {
        if (data.relationships !== undefined) return result("blocked", "Vínculos de organização são aceitos somente na criação. Nada foi enviado.");
        if (!personId.safeParse(id).success) return result("blocked", "Informe o ID da pessoa a editar.");
        // The provider can reject a teams expansion for customers. Check the
        // profile without that expansion before requesting agent-only data.
        if (data.teams !== undefined) {
          const identity = await read(id, false, []);
          if (identity.profileType !== 1 && identity.profileType !== 3) {
            return result("blocked", "Perfil de acesso e equipes só podem ser alterados em agentes existentes. Nada foi enviado.");
          }
        }
        const current = await read(id, false, Object.keys(data));
        if (data.profileType !== undefined && current.profileType !== 2) {
          return result("blocked", "O perfil de um cadastro existente não pode ser alterado por esta ferramenta. Nada foi enviado.");
        }
        if ((data.accessProfile !== undefined || data.teams !== undefined)
          && current.profileType !== 1 && current.profileType !== 3) {
          return result("blocked", "Perfil de acesso e equipes só podem ser alterados em agentes existentes. Nada foi enviado.");
        }
        if (Object.keys(data).some(key => !Object.hasOwn(current, key))) {
          return result("blocked", "O Movidesk não retornou todos os campos atuais solicitados. Nada foi enviado.");
        }
        if (matches(current, data)) return result("unchanged", "Os campos já estão no estado solicitado. Nada foi enviado.");
        await options.authorize();
        const fresh = await read(id, false, Object.keys(data));
        if (current.changedDate !== fresh.changedDate
          || ((data.accessProfile !== undefined || data.teams !== undefined || data.profileType !== undefined) && current.profileType !== fresh.profileType)
          || Object.keys(data).some(key => !matches(fresh[key], current[key]))) {
          return result("blocked", "O cadastro mudou durante a preparação. Consulte novamente antes de editar.");
        }
      }
      if (data.bossId !== undefined) {
        await options.authorize();
        try { await read(data.bossId, false, []); }
        catch (error) {
          if (error instanceof McpAuthorizationFailure) throw error;
          return result("blocked", "Não foi possível validar o ID do superior informado. Nada foi enviado.");
        }
      }
      await options.authorize();
      started = true;
      const write = await client.writePerson(args.operation, id || undefined, data);
      if (write.outcome === "rejected") {
        const code = write.diagnostic ?? write.diagnosticState;
        const area = write.diagnostic ? " (área mencionada pelo provedor: " + writeDiagnosticLabel(write.diagnostic) + ")" : "";
        const observation = code ? " (diagnóstico: " + code + ")" : "";
        return result("rejected", "O Movidesk recusou a operação (HTTP " + (write.status ?? "indisponível") + ")" + area + observation + ". Não houve nova tentativa.");
      }
      if (write.outcome === "uncertain") return result("uncertain", "Resultado incerto. Confira o cadastro antes de repetir.");
      accepted = true;
      id = write.id ?? id;
      if (id && personId.safeParse(id).success) {
        try {
          const observed = await read(id, data.relationships !== undefined, args.operation === "update" ? Object.keys(data) : undefined);
          const differences = mismatches(observed, data);
          if (!differences.length) return result("verified", "Operação aceita e campos confirmados na releitura.");
          return result("accepted_pending", "O Movidesk aceitou a operação, mas a releitura diverge ou omite os campos: " + differences.slice(0, 20).join(", ") + ". Confira antes de repetir.");
        } catch { /* The API may take time to replicate the person. */ }
      }
      return result("accepted_pending", id ? "O Movidesk aceitou a operação, mas a releitura não confirmou os campos. Confira antes de repetir."
        : "O Movidesk aceitou a operação sem retornar um ID reconhecível. Localize o cadastro antes de repetir.");
    } catch (error) {
      if (started) return result(accepted ? "accepted_pending" : "uncertain", "Confira o cadastro antes de repetir.");
      if (error instanceof McpAuthorizationFailure) throw error;
      const detail = error instanceof MovideskProxyError
        ? " Etapa: " + (error.diagnostic?.stage ?? "proxy") + "; HTTP " + (error.diagnostic?.upstreamHttpStatus ?? error.status) + "."
        : error instanceof InvalidMovideskResponseError ? " Resposta de consulta inválida." : "";
      return result("blocked", "Não foi possível consultar o cadastro. Nada foi enviado." + detail);
    }
  });
}
