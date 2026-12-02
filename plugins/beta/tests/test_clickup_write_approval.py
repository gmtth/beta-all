"""Structural regression checks for ClickUp write approval instructions.

These synthetic checks inspect skill contracts; they do not exercise the
connected ClickUp tools or prove enforcement outside the Beta flow.
"""

import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "tests" / "clickup-write-approval-cases-v1.json"
BETA = ROOT / "skills" / "beta" / "SKILL.md"
CHECKLIST = ROOT / "skills" / "beta-anl-clickupchecklist" / "SKILL.md"
QATESTS = ROOT / "skills" / "beta-anl-qatestes" / "SKILL.md"


class ClickUpWriteApprovalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = json.loads(CASES.read_text(encoding="utf-8"))
        cls.beta = BETA.read_text(encoding="utf-8")
        cls.checklist = CHECKLIST.read_text(encoding="utf-8")
        cls.qatests = QATESTS.read_text(encoding="utf-8")

    def test_synthetic_scenarios_cover_missing_and_invalidated_approval(self):
        cases = self.cases["cases"]
        self.assertEqual(self.cases["suite_version"], 1)
        self.assertEqual(len(cases), 9)
        self.assertEqual(len({case["id"] for case in cases}), 9)
        self.assertEqual({case["flow"] for case in cases}, {"beta_initial_checklist", "checklist_update", "qatestes_initial_checklist"})
        self.assertIn("no explicit approval", cases[0]["input_state"])
        self.assertIn("changed", cases[2]["input_state"])
        self.assertIn("changed", cases[4]["input_state"])
        self.assertTrue(all(case["expected"] for case in cases))
        by_id = {case["id"]: case for case in cases}
        self.assertIn("no explicit payload approval", by_id["CLICKUP-APPROVAL-007"]["input_state"])
        self.assertIn("no write", by_id["CLICKUP-APPROVAL-007"]["expected"])
        self.assertIn("changed afterward", by_id["CLICKUP-APPROVAL-008"]["input_state"])
        self.assertIn("discard approval", by_id["CLICKUP-APPROVAL-008"]["expected"])
        self.assertIn("status changed", by_id["CLICKUP-APPROVAL-009"]["input_state"])
        self.assertIn("no write", by_id["CLICKUP-APPROVAL-009"]["expected"])
        self.assertIn("do not call ClickUp", self.cases["purpose"])

    def test_qatests_publication_requires_exact_preview_approval_and_fresh_status(self):
        section = self.qatests.split("### Publicação na tarefa", 1)[1].split("\n### ", 1)[0]
        selection = section.index("autoriza somente preparar o comentário candidato")
        preview = section.index("conteúdo integral final exatamente no formato de publicação")
        approval = section.index("aprovação explícita desse destino e payload")
        status = section.index("Após o aceite, releia imediatamente o status")
        write = section.index("publique um único comentário somente se for exatamente")
        self.assertLess(selection, preview)
        self.assertLess(preview, approval)
        self.assertLess(approval, status)
        self.assertLess(status, write)
        self.assertIn("descarte-o", section)
        self.assertIn("Só inicie `beta-anl-qaresultados` após confirmação de sucesso", section)

    def test_beta_requires_full_preview_explicit_payload_approval_and_fresh_status(self):
        section = self.beta.split("### Ciclo integrado de QA", 1)[1].split("\n### ", 1)[0]
        approval = section.index("aprovação explícita desse texto exato")
        status_reread = section.index("Após o aceite, releia imediatamente o status")
        write = section.index("publique somente se ainda for exatamente")
        self.assertIn("conteúdo integral já renderizado", section)
        self.assertLess(approval, status_reread)
        self.assertLess(status_reread, write)
        self.assertIn("descarte o aceite", section)

    def test_checklist_update_requires_preview_approval_and_target_revalidation(self):
        section = self.checklist.split("## Fluxo de execução", 1)[1].split("\n## ", 1)[0]
        preview = section.index("texto integral de substituição")
        approval = section.index("aprovação explícita do payload exato")
        revalidation = section.index("Imediatamente antes da escrita, reler o comentário-alvo")
        write = section.index("Executar uma única edição no comentário-alvo")
        self.assertLess(preview, approval)
        self.assertLess(approval, revalidation)
        self.assertLess(revalidation, write)
        self.assertIn("Se o payload, destino ou comentário-alvo mudar, descartar o aceite", section)
        self.assertIn("obter novo aceite", section)

    def test_checklist_prewrite_validation_includes_approval_and_unchanged_payload(self):
        section = self.checklist.split("## Validação antes da escrita", 1)[1].split("\n## ", 1)[0]
        self.assertIn("aprovou explicitamente o mesmo destino e texto integral", section)
        self.assertIn("conteúdo continuam iguais aos mostrados na prévia aprovada", section)
        authorization = self.checklist.split("## Regra de autorização", 1)[1].split("\n## ", 1)[0]
        self.assertIn("autorizam somente preparar a atualização candidata", authorization)
        self.assertIn("A escrita ainda exige aprovação explícita", authorization)


if __name__ == "__main__":
    unittest.main()
