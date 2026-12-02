"""Structural checks for the Íris migration compatibility and rollback matrix."""

from pathlib import Path
import json
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
MATRIX = REPO_ROOT / "docs" / "plans" / "iris-migration-compatibility-v1.md"


class IrisMigrationCompatibilityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.matrix = MATRIX.read_text(encoding="utf-8")

    def test_matrix_records_all_relevant_release_states(self):
        self.assertIn("`1.0.29`", self.matrix)
        self.assertIn("`1.0.30`", self.matrix)
        self.assertIn("`1.0.31`", self.matrix)
        self.assertIn("`1.0.32`", self.matrix)
        self.assertIn("Candidato local atual", self.matrix)
        self.assertIn("`verified_static`", self.matrix)
        self.assertIn("`not_run`", self.matrix)
        self.assertIn("Nunca sincronizada/publicada nesta execução", self.matrix)

    def test_rollback_preserves_technical_identity_and_avoids_version_reuse(self):
        self.assertIn("`suite-beta`", self.matrix)
        self.assertIn("`$beta`", self.matrix)
        self.assertIn("host, scopes e dados", self.matrix)
        self.assertIn("não diminuir, reutilizar ou substituir uma versão já distribuída", self.matrix)
        self.assertIn("Não revogar tokens, alterar scopes ou migrar dados", self.matrix)

    def test_client_compatibility_is_not_reported_as_passed(self):
        self.assertIn("Atualizar instalação `1.0.29` para `1.0.32`", self.matrix)
        self.assertIn("`not_run`", self.matrix)
        self.assertIn("aceitação da Fase 10, subetapa 5.3 permanece parcial", self.matrix)
        self.assertIn("não sincronizou o marketplace nem acionou cliente remoto", self.matrix)

    def test_phase11_report_keeps_unverified_release_gates_open(self):
        report = (REPO_ROOT / "docs" / "plans" / "iris-release-readiness-v1.md").read_text(encoding="utf-8")
        self.assertIn("**Veredito:** `partial`", report)
        self.assertIn("`29/29` passaram", report)
        self.assertIn("`10/10` casos `not_run`", report)
        self.assertIn("Parsing/schema oficial de YAML | `not_run`", report)
        self.assertIn("Sincronização do marketplace e Produção | `not_run`", report)
        self.assertIn("Não há base para declarar gates completos", report)

    def test_phase12_review_assigns_a_valid_status_to_all_43_requirements(self):
        report = (REPO_ROOT / "docs" / "plans" / "iris-final-review-v1.md").read_text(encoding="utf-8")
        allowed = r"(?:atendido|partial|not_verified|bloqueado|não aplicável)"
        for section in range(1, 44):
            self.assertRegex(report, rf"(?m)^\| {section} \|.*\| `{allowed}` \|")
        self.assertIn("**Veredito:** `partial`", report)
        self.assertIn("snapshot do head `29d8c8784f8eaf7cb383809853adfef16e24cd83`", report)
        self.assertIn("A PR #75 estava em rascunho naquele head", report)
        self.assertIn("estado operacional atual", report)


if __name__ == "__main__":
    unittest.main()
