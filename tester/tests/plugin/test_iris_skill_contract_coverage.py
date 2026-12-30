"""Structural regression coverage for all active Íris skill contracts.

The suite connects each skill's written role/boundaries to a routing case.
It does not execute an LLM, MCP connector, ClickUp, Movidesk, Figma, or the
ChatGPT client; runtime evaluation remains a separate activity.
"""

import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[3] / "plugins" / "iris"
SKILLS_ROOT = ROOT / "skills"
CONTRACTS_FILE = Path(__file__).resolve().parent / "iris-skill-contracts-v1.json"
ROUTING_FILE = Path(__file__).resolve().parent / "iris-routing-cases.json"


class IrisSkillContractCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.contracts = json.loads(CONTRACTS_FILE.read_text(encoding="utf-8"))
        cls.routing_cases = json.loads(ROUTING_FILE.read_text(encoding="utf-8"))
        cls.cases_by_id = {case["id"]: case for case in cls.routing_cases}
        cls.active_skills = {
            path.name
            for path in SKILLS_ROOT.iterdir()
            if path.is_dir() and (path / "SKILL.md").is_file()
        }

    def test_contract_catalog_covers_every_active_skill_once(self):
        entries = self.contracts["skills"]
        names = [entry["skill"] for entry in entries]
        self.assertEqual(len(names), len(set(names)), "contract catalog has duplicate skills")
        self.assertEqual(set(names), self.active_skills)
        self.assertEqual(self.contracts["version"], 1)
        self.assertTrue(self.contracts["coverage_limit"])

    def test_clickup_card_demand_guides_are_routed_to_conditional_references(self):
        skill_dir = SKILLS_ROOT / "iris-anl-clickupgeradorcards"
        main = (skill_dir / "SKILL.md").read_text(encoding="utf-8").casefold()
        groups = {
            "references/demandas-funcionais.md": [
                "bug", "melhoria", "regra de negócio",
                "autenticação, permissão e validação",
            ],
            "references/demandas-operacionais-e-dados.md": [
                "importação", "relatório", "estoque", "vínculos",
                "snapshot e histórico", "integração",
            ],
        }
        self.assertIn("demanda híbrida", main)
        self.assertIn("leia as duas referências", main)
        for relative_path, categories in groups.items():
            path = skill_dir / relative_path
            self.assertTrue(path.is_file(), f"missing reference {relative_path}")
            self.assertIn(relative_path.casefold(), main)
            reference = path.read_text(encoding="utf-8").casefold()
            for category in categories:
                with self.subTest(category=category, reference=relative_path):
                    self.assertEqual(reference.count(f"## {category}"), 1)

    def test_incident_triage_allows_material_read_only_clickup_cross_source_lookup(self):
        control_plane = (
            SKILLS_ROOT / "iris" / "references" / "iris-anl-control-plane" / "CONTROL_PLANE.md"
        ).read_text(encoding="utf-8").casefold()
        for marker in (
            "modo somente leitura como fonte transversal",
            "mesmo quando a skill primária não listar essa consulta",
            "possa mudar ou sustentar materialmente a resposta",
            "não troca a intenção/skill primária",
            "não autoriza escrita",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, control_plane)

    def test_movidesk_cross_source_guidance_uses_mcp_tools_not_gpt_actions(self):
        control_plane = (
            SKILLS_ROOT / "iris" / "references" / "iris-anl-control-plane" / "CONTROL_PLANE.md"
        ).read_text(encoding="utf-8").casefold()
        self.assertIn("movidesk_search_tickets", control_plane)
        self.assertIn("movidesk_search_ticket_content", control_plane)
        self.assertIn("ferramentas mcp", control_plane)
        self.assertNotIn("searchtickets", control_plane)
        self.assertNotIn("searchticketcontent", control_plane)
        self.assertNotIn("actions", control_plane)

    def test_direct_movidesk_skills_use_the_active_mcp_tool_names(self):
        expected = {
            "iris-anl-movidesk": ("movidesk_search_tickets", "movidesk_search_ticket_content"),
            "iris-anl-qatestes": ("movidesk_search_tickets", "movidesk_search_ticket_content"),
            "iris-anl-triagemincidentes": ("movidesk_search_tickets", "movidesk_search_ticket_content"),
        }
        for skill_name, tools in expected.items():
            skill = (SKILLS_ROOT / skill_name / "SKILL.md").read_text(encoding="utf-8").casefold()
            with self.subTest(skill=skill_name):
                for tool in tools:
                    self.assertIn(tool, skill)
                self.assertNotIn("searchtickets", skill)
                self.assertNotIn("searchticketcontent", skill)
                self.assertNotIn("gpt action", skill)

    def test_process_work_proposal_status_requires_confirmed_submission(self):
        skill = (SKILLS_ROOT / "iris-anl-processostrabalho" / "SKILL.md").read_text(
            encoding="utf-8"
        ).casefold()
        for marker in (
            "quando a conta autenticada tiver `knowledge:write`",
            "informe funcionalmente que foi enviada para revisão humana",
            "se o envio falhar, informe que a proposta não foi enviada",
            "nem afirme que algo foi registrado",
            "não declare sucesso parcial",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, skill)

    def test_clickup_card_urgent_priority_covers_general_system_and_operation_failures(self):
        skill = (SKILLS_ROOT / "iris-anl-clickupgeradorcards" / "SKILL.md").read_text(
            encoding="utf-8"
        ).casefold()
        urgent_rule = next(
            line for line in skill.splitlines() if line.strip().startswith("* urgente:")
        )
        self.assertIn("indisponibilidade relevante", urgent_rule)
        self.assertIn("falha grave do sistema", urgent_rule)
        self.assertIn("impossibilidade de concluir a operação solicitada", urgent_rule)
        self.assertIn("risco de entrega indevida", urgent_rule)
        self.assertNotIn("erro 500", urgent_rule)
        self.assertNotIn("relatório que não gera", urgent_rule)

    def test_artifact_editorial_rules_have_canonical_reference_links(self):
        skill_dir = SKILLS_ROOT / "iris-mod-artefatos"
        main = (skill_dir / "SKILL.md").read_text(encoding="utf-8").casefold()
        canonical_rules = {
            "references/gramatica-documental.md": "documental cencihub",
            "references/voz-e-redacao.md": "linguagem normativa".casefold(),
            "references/padroes-por-objeto.md": "não define regra de negócio".casefold(),
            "references/tabelas-listas-paragrafos.md": "comparação por coluna".casefold(),
            "references/especificacao-visual-docx.md": "tamanho: a4".casefold(),
            "references/contrato-json-docx.md": "json".casefold(),
            "references/outros-artefatos.md": "fluxograma".casefold(),
            "references/regressao-e-validacao.md": "renderizar todas as páginas".casefold(),
        }
        for relative_path, marker in canonical_rules.items():
            path = skill_dir / relative_path
            with self.subTest(reference=relative_path):
                self.assertTrue(path.is_file(), f"missing canonical reference {relative_path}")
                self.assertIn(relative_path.casefold(), main)
                self.assertIn(marker, path.read_text(encoding="utf-8").casefold())

        self.assertNotIn("calibri 12 como base", main)
        self.assertNotIn("## gramática documental", main)
        self.assertIn("preservar o estilo e a estrutura existentes", main)
        self.assertIn("não o envolver em tabela ou célula externa", main)

    def test_qa_tests_routes_clickup_context_conditionally_and_preserves_write_gates(self):
        skill_dir = SKILLS_ROOT / "iris-anl-qatestes"
        main = (skill_dir / "SKILL.md").read_text(encoding="utf-8").casefold()
        reference_path = "references/ciclo-integrado-clickup.md"
        reference_file = skill_dir / reference_path
        self.assertTrue(reference_file.is_file())
        self.assertIn(reference_path.casefold(), main)
        self.assertIn("sem tarefa, checklist existente", main)
        self.assertIn("não carregue essa referência", main)
        for gate in (
            "aprovação explícita vinculada a ambos",
            "releia imediatamente o status atual e publique um único comentário somente se for exatamente `teste q.a.`",
            "só inicie `iris-anl-qaregistro` após confirmação de sucesso do conector",
        ):
            self.assertIn(gate, main)

        reference = reference_file.read_text(encoding="utf-8").casefold()
        for marker in (
            "tarefa principal",
            "itens relacionados",
            "checklist de testes",
            "execução qa",
            "conteúdo integral final",
            "teste q.a.",
            "word obrigatório",
            "identificador da execução",
        ):
            with self.subTest(marker=marker):
                self.assertIn(marker, reference)


def _make_skill_case_test(entry):
    def test_skill_contract_links_to_routing_case(self):
        routing_checks = entry.get("routing_checks")
        if routing_checks is None:
            routing_checks = [
                {"case_id": entry["routing_case_id"], "assertion": entry["routing_assertion"]},
            ]
        for check in routing_checks:
            with self.subTest(case_id=check["case_id"]):
                case = self.cases_by_id.get(check["case_id"])
                self.assertIsNotNone(case, f"missing routing case {check['case_id']}")
                expected_primary_skill = check.get("primary_skill", entry["skill"])
                self.assertEqual(case["primary_skill"], expected_primary_skill)
                self.assertIn(check["assertion"], " ".join(case["assertions"]))
        text = (SKILLS_ROOT / entry["skill"] / "SKILL.md").read_text(encoding="utf-8")
        normalized = re.sub(r"\s+", " ", text).casefold()
        for marker in entry["source_markers"]:
            self.assertIn(re.sub(r"\s+", " ", marker).casefold(), normalized)

    test_skill_contract_links_to_routing_case.__name__ = f"test_contract_{entry['skill'].replace('-', '_')}"
    return test_skill_contract_links_to_routing_case


for _entry in json.loads(CONTRACTS_FILE.read_text(encoding="utf-8"))["skills"]:
    setattr(IrisSkillContractCoverageTests, f"test_contract_{_entry['skill'].replace('-', '_')}", _make_skill_case_test(_entry))


if __name__ == "__main__":
    unittest.main()
