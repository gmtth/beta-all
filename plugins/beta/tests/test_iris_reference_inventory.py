"""Structural checks for the versioned Beta-to-Íris reference inventory."""

from pathlib import Path
import json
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
        self.assertIn("## Decisão da Fase 9 — subetapa 5.1", self.text)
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

    def test_public_name_is_iris_while_package_and_skill_ids_stay_compatible(self):
        manifest = json.loads((REPO_ROOT / "plugins/beta/.codex-plugin/plugin.json").read_text(encoding="utf-8"))
        marketplace = json.loads((REPO_ROOT / ".agents/plugins/marketplace.json").read_text(encoding="utf-8"))
        beta_yaml = (REPO_ROOT / "plugins/beta/skills/beta/agents/openai.yaml").read_text(encoding="utf-8")
        beta_skill = (REPO_ROOT / "plugins/beta/skills/beta/SKILL.md").read_text(encoding="utf-8")

        self.assertEqual(manifest["name"], "suite-beta")
        self.assertRegex(manifest["version"], r"^\d+\.\d+\.\d+$")
        self.assertEqual(manifest["interface"]["displayName"], "Íris")
        self.assertIn("iris", manifest["keywords"])
        self.assertIn("beta", manifest["keywords"])
        self.assertEqual(marketplace["name"], "beta")
        self.assertEqual(marketplace["plugins"][0]["name"], "suite-beta")
        self.assertEqual(marketplace["interface"]["displayName"], "Íris")
        self.assertIn('display_name: "Íris"', beta_yaml)
        self.assertIn("Use $beta", beta_yaml)
        self.assertRegex(beta_skill, r'(?m)^name: beta$')
        beta_version = re.search(r'(?m)^  version: "(\d+)"$', beta_skill)
        self.assertIsNotNone(beta_version)
        self.assertGreaterEqual(int(beta_version.group(1)), 1)
        plugin_agents = (REPO_ROOT / "plugins/beta/AGENTS.md").read_text(encoding="utf-8")
        self.assertIn("O nome exibido da orquestradora é `Íris`", plugin_agents)
        self.assertIn("identificador técnico e invocação permanecem `beta` e `$beta`", plugin_agents)
        self.assertIn("As demais skills não devem começar com `Íris`", plugin_agents)
        plugin_dossier = (REPO_ROOT / "plugins/beta/DOSSIER.md").read_text(encoding="utf-8")
        self.assertIn("identificador técnico `beta` e nome exibido `Íris`", plugin_dossier)
        protocol = (REPO_ROOT / "plugins/beta/skills/beta/references/protocolo-evidencias-e-handoffs.md").read_text(encoding="utf-8")
        self.assertIn("Inclua `Íris` quando a orquestradora (identificador técnico `beta`)", protocol)
        self.assertNotIn("Inclua `Beta` quando a orquestradora", protocol)
        self.assertIn("Não inclua logotipo/nome “Íris”", protocol)
        self.assertNotIn("Não inclua logotipo/nome “Beta”", protocol)


if __name__ == "__main__":
    unittest.main()
