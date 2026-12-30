"""Structural regression checks for the Íris QA registration contract.

These checks protect the written skill and routing fixture. They do not run an
LLM, create a DOCX, call ClickUp, or prove behavior in the ChatGPT client.
"""

import json
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[3] / "plugins" / "iris"
QAREGISTRO = ROOT / "skills" / "iris-anl-qaregistro" / "SKILL.md"
QAREGISTRO_MEDIA = ROOT / "skills" / "iris-anl-qaregistro" / "references" / "docx-media.md"
QATESTES = ROOT / "skills" / "iris-anl-qatestes" / "SKILL.md"
CHECKLIST = ROOT / "skills" / "iris-anl-clickupchecklist" / "SKILL.md"
ROUTING_CASES = Path(__file__).resolve().parent / "iris-routing-cases.json"


def section(text: str, heading: str) -> str:
    start = text.index(heading)
    remainder = text[start + len(heading):]
    next_heading = remainder.find("\n## ")
    return remainder if next_heading < 0 else remainder[:next_heading]


class QARegistrationContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.qaregistro = QAREGISTRO.read_text(encoding="utf-8")
        cls.qaregistro_media = QAREGISTRO_MEDIA.read_text(encoding="utf-8")
        cls.qatestes = QATESTES.read_text(encoding="utf-8")
        cls.checklist = CHECKLIST.read_text(encoding="utf-8")
        cls.routing_cases = json.loads(ROUTING_CASES.read_text(encoding="utf-8"))

    def test_task_identity_is_required_before_clickup_lookup(self):
        identity = section(self.qaregistro, "## Identificação obrigatória da tarefa e do checklist")
        self.assertIn("Antes de consultar o ClickUp", identity)
        self.assertIn("link ou ID inequívoco", identity)
        self.assertIn("pergunte", identity)
        self.assertIn("Não procure por nome, cliente ou descrição aproximada", identity)
        self.assertIn("publicação confirmada", identity)

    def test_checklist_source_prefers_valid_handoff_and_resolves_latest_comment(self):
        start = section(self.qaregistro, "## Início da rodada e leitura do checklist")
        self.assertIn("Reutilize o checklist completo enviado pela `iris`", start)
        self.assertIn("Sem handoff confiável", start)
        self.assertIn("comentário mais recente", start)
        self.assertIn("exatamente `Checklist de testes`", start)
        self.assertIn("Preserve os itens, ordem e marcações", start)
        self.assertIn("tarefa relacionada", start)

    def test_results_use_explicit_states_and_never_treat_silence_as_success(self):
        results = section(self.qaregistro, "## Organização dos resultados por item")
        for state in ("sucesso", "problema", "não executado", "bloqueado", "incerto"):
            self.assertIn(f"**{state}:**", results)
        self.assertIn("O silêncio ou a ausência de relato nunca significa sucesso", results)
        self.assertIn("na rodada atual", results)
        self.assertIn("não force associação ambígua", results)

    def test_copyable_checklist_preserves_source_and_marks_only_confirmed_success(self):
        copied = section(self.qaregistro, "## Checklist marcado para copiar")
        self.assertIn("checklist completo", copied)
        self.assertIn("preservando literalmente o texto, a ordem e todos os itens", copied)
        self.assertIn("Marque `[x]` somente para itens confirmados como sucesso", copied)
        self.assertIn("executou o checklist inteiro e informou todos os problemas", copied)
        self.assertIn("Marque `[ ]` para problema, não executado, bloqueado, incerto", copied)
        self.assertIn("Não altere o checklist no ClickUp", copied)

    def test_knowledge_and_movidesk_helpers_are_conditional_and_limited(self):
        sources = section(self.qaregistro, "## Fontes funcionais e contexto operacional")
        self.assertIn("somente quando ajudarem materialmente", sources)
        self.assertIn("comportamento esperado estiver ausente", sources)
        self.assertIn("iris-anl-regrasnegocio` ao Knowledge Master", sources)
        self.assertIn("Se registros operacionais puderem esclarecer materialmente", sources)
        self.assertIn("iris-anl-movidesk", sources)
        self.assertIn("não confirma causa raiz", sources)
        self.assertIn("Não consulte essas fontes por padrão", sources)

    def test_one_word_document_is_required_and_updated_for_every_new_problem(self):
        word = section(self.qaregistro, "## Registro Word obrigatório")
        self.assertIn("um único documento DOCX simples", word)
        self.assertIn("Sempre que chegar um problema novo, atualize o mesmo documento", word)
        self.assertIn("antes de confirmar", word)
        self.assertIn("Não crie cópias paralelas", word)
        self.assertIn("mantenha o problema pendente", word)

    def test_word_records_each_problem_without_inventing_expected_behavior(self):
        occurrence = section(self.qaregistro, "## Registro de cada ocorrência")
        for field in ("Problem:", "Evidência:", "Comportamento esperado:"):
            self.assertIn(field, occurrence)
        self.assertIn("Crie um registro independente para cada erro", occurrence)
        self.assertIn("Não misture observação com expectativa", occurrence)
        self.assertIn("não deduza nem fabrique conteúdo", occurrence)

    def test_video_and_image_evidence_is_embedded_inline_and_verified(self):
        media = section(self.qaregistro, "## Evidências e arquivos")
        procedure = section(self.qaregistro_media, "## Procedimento obrigatório para inserir mídia no DOCX")
        self.assertIn("imagens distintas", media.lower())
        self.assertIn("vídeos acessíveis", media)
        self.assertIn("references/docx-media.md", media)
        self.assertIn("não carregue essa referência em registros sem mídia", media.lower())
        self.assertIn("ordem cronológica", procedure)
        self.assertIn("`wp:inline`", procedure)
        self.assertIn("`wp:anchor`", procedure)
        self.assertIn("`r:embed`", procedure)
        self.assertIn("reabra", procedure.lower())
        self.assertIn("mantenha o registro pendente", procedure)
        self.assertIn("mantenha o registro pendente", media.lower())

    def test_clickup_write_is_handed_off_only_after_completion(self):
        handoff = section(self.qaregistro, "## Conclusão e handoff")
        limits = section(self.qaregistro, "## Objetivo e limites")
        self.assertIn("Quando o usuário disser que terminou", handoff)
        self.assertIn("identificador `Execução QA`", handoff)
        self.assertIn("estado de cada item", handoff)
        self.assertIn("`iris-anl-clickupchecklist`", handoff)
        self.assertIn("prévia, aprovação explícita e revalidação", handoff)
        self.assertIn("fontes somente de leitura", limits)
        self.assertIn("Não crie comentários de problema", limits)
        self.assertIn("não diagnostica causa raiz", limits)

    def test_qatests_starts_registration_only_after_successful_publication(self):
        publication = section(self.qatestes, "### Publicação na tarefa")
        self.assertIn("Só inicie `iris-anl-qaregistro` após confirmação de sucesso", publication)
        self.assertIn("confirmação de sucesso do conector", publication)

    def test_routing_fixture_covers_ambiguous_state_and_conditional_sources(self):
        by_id = {case["id"]: case for case in self.routing_cases}
        expected_ids = {
            "anl-qa-registro-resultados",
            "anl-qa-registro-sem-tarefa",
            "anl-qa-registro-checklist-incompleto",
            "anl-qa-registro-expectativa-ausente",
            "anl-qa-registro-contexto-operacional",
            "anl-qa-registro-evidencia-video",
        }
        self.assertTrue(expected_ids.issubset(by_id))
        self.assertIn("pedir link ou ID inequívoco", " ".join(by_id["anl-qa-registro-sem-tarefa"]["assertions"]))
        self.assertEqual(by_id["anl-qa-registro-checklist-incompleto"]["primary_skill"], "iris-anl-qaregistro")
        self.assertIn(
            "não tratar silêncio como sucesso",
            " ".join(by_id["anl-qa-registro-checklist-incompleto"]["assertions"]),
        )
        self.assertIn("iris-anl-regrasnegocio", by_id["anl-qa-registro-expectativa-ausente"]["allowed_helpers"])
        self.assertIn("iris-anl-movidesk", by_id["anl-qa-registro-contexto-operacional"]["allowed_helpers"])
        self.assertIn(
            "sem inferir regra ou causa",
            " ".join(by_id["anl-qa-registro-contexto-operacional"]["assertions"]),
        )
        self.assertIn(
            "quadros relevantes",
            " ".join(by_id["anl-qa-registro-evidencia-video"]["assertions"]),
        )


if __name__ == "__main__":
    unittest.main()
