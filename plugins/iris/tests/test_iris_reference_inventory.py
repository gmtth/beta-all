"""Structural checks for the versioned Íris identity reference inventory."""

from pathlib import Path
import json
import re
import unittest

REPO_ROOT = Path(__file__).resolve().parents[3]
INVENTORY = REPO_ROOT / "docs" / "plans" / "iris-identity-reference-inventory-v1.md"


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
        self.assertIn("inventário-base de 2026-12-02 reconciliado", self.text)
        self.assertIn("O inventário é local", self.text)
        self.assertIn("não consultou workspace, cliente, OAuth remoto, ClickUp, Supabase remoto ou Produção", self.text)
        self.assertIn("Não representa sincronização/publicação, estado do cliente nem migração Supabase remota", self.text)
        self.assertIn("MCP ainda depende das suítes que não puderam rodar neste ambiente", self.text)

    def test_user_facing_copy_uses_iris_and_technical_ids_remain_stable(self):
        public_paths = [
            REPO_ROOT / "README.md",
            REPO_ROOT / "plugins/iris/skills/iris/SKILL.md",
            REPO_ROOT / "plugins/iris/skills/iris/references/protocolo-evidencias-e-handoffs.md",
            REPO_ROOT / "plugins/iris/skills/iris-anl-movidesk/agents/openai.yaml",
            REPO_ROOT / "plugins/iris/skills/iris-mod-artefatos/scripts/build_modelagem_docx.py",
            REPO_ROOT / "mcp/movidesk/app/layout.tsx",
            REPO_ROOT / "mcp/movidesk/app/page.tsx",
            REPO_ROOT / "mcp/movidesk/app/docs/page.tsx",
            REPO_ROOT / "mcp/movidesk/app/docs/legal-documents.tsx",
            REPO_ROOT / "mcp/movidesk/app/mcp-instructions-panel.tsx",
            REPO_ROOT / "mcp/movidesk/app/user-admin-panel.tsx",
            REPO_ROOT / "mcp/movidesk/app/feedback-admin-panel.tsx",
            REPO_ROOT / "mcp/movidesk/app/oauth/authorize/route.ts",
            REPO_ROOT / "mcp/movidesk/worker/feedback-tools.ts",
        ]
        for path in public_paths:
            with self.subTest(path=path.relative_to(REPO_ROOT)):
                text = path.read_text(encoding="utf-8")
                self.assertNotRegex(text, r"\bBeta\b")
                self.assertIn("Íris", text)

        manifest = json.loads((REPO_ROOT / "plugins/iris/.codex-plugin/plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "iris")
        self.assertIn("iris", manifest["keywords"])
        self.assertNotIn("beta", manifest["keywords"])
        self.assertEqual(len(manifest["keywords"]), len(set(manifest["keywords"])))
        self.assertIn('"iris_record_feedback"', (REPO_ROOT / "mcp/movidesk/worker/feedback-tools.ts").read_text(encoding="utf-8"))
        self.assertNotIn('"beta_record_feedback"', (REPO_ROOT / "mcp/movidesk/worker/feedback-tools.ts").read_text(encoding="utf-8"))
        self.assertIn("https://beta-mcp.thngrns.chatgpt.site/mcp/", (REPO_ROOT / "plugins/iris/.mcp.json").read_text(encoding="utf-8"))
        self.assertIn("Consultando a base de conhecimento da Íris", (REPO_ROOT / "mcp/movidesk/app/user-admin-panel.tsx").read_text(encoding="utf-8"))
        self.assertIn('"Accept-Profile": "beta"', (REPO_ROOT / "mcp/movidesk/app/integration-status.ts").read_text(encoding="utf-8"))

    def test_package_and_active_skill_ids_use_iris(self):
        manifest = json.loads((REPO_ROOT / "plugins/iris/.codex-plugin/plugin.json").read_text(encoding="utf-8"))
        marketplace = json.loads((REPO_ROOT / ".agents/plugins/marketplace.json").read_text(encoding="utf-8"))
        iris_yaml = (REPO_ROOT / "plugins/iris/skills/iris/agents/openai.yaml").read_text(encoding="utf-8")
        iris_skill = (REPO_ROOT / "plugins/iris/skills/iris/SKILL.md").read_text(encoding="utf-8")

        self.assertEqual(manifest["name"], "iris")
        self.assertRegex(manifest["version"], r"^\d+\.\d+\.\d+$")
        self.assertEqual(manifest["interface"]["displayName"], "Íris")
        self.assertIn("iris", manifest["keywords"])
        self.assertNotIn("beta", manifest["keywords"])
        self.assertEqual(marketplace["name"], "iris")
        self.assertEqual(len(marketplace["plugins"]), 1)
        self.assertEqual(marketplace["plugins"][0]["name"], "iris")
        self.assertEqual(marketplace["plugins"][0]["source"]["path"], "./plugins/iris")
        self.assertTrue((REPO_ROOT / marketplace["plugins"][0]["source"]["path"]).is_dir())
        self.assertEqual(marketplace["interface"]["displayName"], "Íris")
        self.assertIn('display_name: "Íris"', iris_yaml)
        self.assertIn("Use $iris", iris_yaml)
        self.assertRegex(iris_skill, r'(?m)^name: iris$')
        skill_directories = sorted(path.name for path in (REPO_ROOT / "plugins/iris/skills").iterdir() if path.is_dir())
        self.assertEqual(len(skill_directories), 21)
        self.assertEqual(skill_directories, ["iris"] + sorted(name for name in skill_directories if name.startswith(("iris-anl-", "iris-mod-"))))
        for skill_id in skill_directories:
            self.assertTrue((REPO_ROOT / "plugins/iris/skills" / skill_id / "SKILL.md").is_file(), skill_id)

            with self.subTest(skill_id=skill_id):
                skill_text = (REPO_ROOT / "plugins/iris/skills" / skill_id / "SKILL.md").read_text(encoding="utf-8")
                self.assertRegex(skill_text, rf"(?m)^name: {re.escape(skill_id)}$")
                self.assertNotRegex(skill_id, r"^beta(?:-|$)")
                agent_text = (REPO_ROOT / "plugins/iris/skills" / skill_id / "agents/openai.yaml").read_text(encoding="utf-8")
                self.assertIn(f"${skill_id}", agent_text)
                self.assertRegex(agent_text, r"(?m)^  default_prompt:")
        plugin_agents = (REPO_ROOT / "plugins/iris/AGENTS.md").read_text(encoding="utf-8")
        self.assertIn("O nome exibido da orquestradora é `Íris`", plugin_agents)
        self.assertIn("identificador técnico e invocação permanecem `iris` e `$iris`", plugin_agents)
        self.assertIn("As demais skills não devem começar com `Íris`", plugin_agents)
        plugin_dossier = (REPO_ROOT / "plugins/iris/DOSSIER.md").read_text(encoding="utf-8")
        self.assertIn("identificador técnico `iris` e nome exibido `Íris`", plugin_dossier)
        protocol = (REPO_ROOT / "plugins/iris/skills/iris/references/protocolo-evidencias-e-handoffs.md").read_text(encoding="utf-8")
        self.assertIn("Inclua `Íris` quando a orquestradora (identificador técnico `iris`)", protocol)
        self.assertNotIn("Inclua `Beta` quando a orquestradora", protocol)
        self.assertIn("Não inclua logotipo/nome “Íris”", protocol)
        self.assertNotIn("Não inclua logotipo/nome “Beta”", protocol)

    def test_mcp_v2_spike_uses_iris_server_identity(self):
        spike = (REPO_ROOT / "mcp/movidesk/spikes/mcp-v2/handler.mjs").read_text(encoding="utf-8")
        self.assertIn('name: "iris-mcp-v2-spike"', spike)
        self.assertNotIn('name: "beta-mcp-v2-spike"', spike)

    def test_plugin_and_mcp_use_wireframe_while_skills_use_their_own_icon(self):
        manifest = json.loads((REPO_ROOT / "plugins/iris/.codex-plugin/plugin.json").read_text(encoding="utf-8"))
        wireframe = REPO_ROOT / "plugins/iris/assets/iris-brand/iris-wireframe.png"
        plugin_icon = REPO_ROOT / "plugins/iris/assets/iris-brand/iris-wireframe.svg"
        self.assertEqual(manifest["interface"]["composerIcon"], "./assets/iris-brand/iris-wireframe.svg")
        self.assertEqual(manifest["interface"]["logo"], "./assets/iris-brand/iris-wireframe.svg")
        self.assertTrue(wireframe.is_file())
        self.assertTrue(plugin_icon.is_file())
        for skill_dir in (REPO_ROOT / "plugins/iris/skills").iterdir():
            config = (skill_dir / "agents/openai.yaml").read_text(encoding="utf-8")
            small = re.search(r'(?m)^\s*icon_small:\s*["\']([^"\']+)["\']', config)
            large = re.search(r'(?m)^\s*icon_large:\s*["\']([^"\']+)["\']', config)
            self.assertIsNotNone(small, skill_dir.name)
            self.assertIsNotNone(large, skill_dir.name)
            self.assertEqual(small.group(1), large.group(1), skill_dir.name)
            icon = (skill_dir / small.group(1)).resolve()
            self.assertTrue(icon.is_file(), skill_dir.name)
        mcp_layout = (REPO_ROOT / "mcp/movidesk/app/layout.tsx").read_text(encoding="utf-8")
        self.assertIn('"/iris-wireframe.svg"', mcp_layout)
        mcp_icon = REPO_ROOT / "mcp/movidesk/public/iris-wireframe.svg"
        self.assertTrue(mcp_icon.is_file())
        self.assertEqual(mcp_icon.read_bytes(), plugin_icon.read_bytes())
        mcp_png = REPO_ROOT / "mcp/movidesk/public/iris-wireframe.png"
        self.assertEqual(mcp_png.read_bytes(), wireframe.read_bytes())
        small_wireframe = REPO_ROOT / "plugins/iris/assets/iris-brand/iris-wireframe-small.png"
        self.assertNotEqual(wireframe.read_bytes(), small_wireframe.read_bytes())

    def test_sites_skill_uses_iris_context_filename(self):
        skill = (REPO_ROOT / "plugins/iris/skills/iris-mod-sites/SKILL.md").read_text(encoding="utf-8")
        self.assertIn("IRIS_SITES_CONTEXTO.md", skill)
        self.assertNotIn("BETA_SITES_CONTEXTO.md", skill)


if __name__ == "__main__":
    unittest.main()
