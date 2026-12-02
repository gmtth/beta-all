"""Structural checks for the versioned Beta-to-Íris reference inventory."""

from pathlib import Path
import re
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
INVENTORY = REPO_ROOT / "docs" / "plans" / "iris-beta-reference-inventory-v1.md"


class IrisReferenceInventoryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = INVENTORY.read_text(encoding="utf-8")

    def test_inventory_covers_each_required_reference_family(self):
        for reference_id in (
            "PUB-01", "PUB-02", "ID-01", "ID-02", "MCP-01", "MCP-02",
            "AUTH-01", "AUTH-02", "TOOL-01", "DATA-01", "DATA-02",
            "DATA-03", "VIS-01", "EXT-01", "HIST-01",
        ):
            self.assertIn(f"| {reference_id} —", self.text)
        self.assertIn("## Escopo e método", self.text)
        self.assertIn("## Decisão da Fase 9.1", self.text)
        self.assertIn("produtoras", self.text)
        self.assertIn("Consumidores", self.text)
        self.assertIn("Risco", self.text)
        self.assertIn("Ação e justificativa", self.text)

    def test_every_linked_evidence_path_resolves_locally(self):
        links = re.findall(r"\[[^\]]+\]\(([^)]+)\)", self.text)
        self.assertGreaterEqual(len(links), 15)
        for link in links:
            target = link.split("#", 1)[0]
            path = (INVENTORY.parent / target).resolve()
            self.assertTrue(path.exists(), f"missing inventory evidence link: {link}")

    def test_inventory_does_not_claim_external_or_runtime_validation(self):
        self.assertIn("auditoria estática local", self.text)
        self.assertIn("não consultou workspace, cliente, OAuth remoto, ClickUp, Supabase remoto ou Produção", self.text)
        self.assertIn("Nenhum identificador técnico, endpoint, scope, tool, schema, enum, flag, dado ou conexão foi alterado", self.text)


if __name__ == "__main__":
    unittest.main()
