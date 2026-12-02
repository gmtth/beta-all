"""Regression checks for the Íris visual identity metadata and packaged icons."""

import json
from pathlib import Path
import re
import struct
import unittest


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
SKILLS_ROOT = PLUGIN_ROOT / "skills"
CANONICAL_ASSETS = PLUGIN_ROOT / "assets" / "iris-brand"
SMALL_ICON = "./assets/iris-wireframe-small.png"


def expected_visual(skill_name: str) -> tuple[str, str]:
    if skill_name == "beta":
        return "iris-filled.png", "#69548E"
    if skill_name.startswith("beta-anl-clickup"):
        return "iris-clickup.png", "#BE18F1"
    if skill_name.startswith("beta-anl-movidesk"):
        return "iris-movidesk.png", "#FF2A28"
    if skill_name.startswith("beta-anl-"):
        return "iris-anl.png", "#7620D1"
    if skill_name == "beta-mod-sites":
        return "iris-sites.png", "#168DE4"
    if skill_name.startswith("beta-mod-"):
        return "iris-mod.png", "#E3DB0B"
    raise AssertionError(f"Unexpected skill in visual contract: {skill_name}")


def yaml_scalar(text: str, field: str) -> str:
    match = re.search(rf"(?m)^\s*{re.escape(field)}:\s*['\"]([^'\"]+)['\"]\s*$", text)
    if match is None:
        raise AssertionError(f"Missing quoted {field} in agents/openai.yaml")
    return match.group(1)


def png_dimensions(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"Not a PNG: {path}")
    return struct.unpack(">II", data[16:24])


class IrisVisualIdentityTests(unittest.TestCase):
    def test_plugin_manifest_uses_approved_identity_assets_and_color(self):
        manifest = json.loads((PLUGIN_ROOT / ".codex-plugin" / "plugin.json").read_text(encoding="utf-8"))
        interface = manifest["interface"]

        self.assertRegex(manifest["version"], r"^\d+\.\d+\.\d+$")
        self.assertEqual(interface["brandColor"], "#69548E")
        self.assertEqual(interface["composerIcon"], "./assets/iris-brand/iris-wireframe-small.png")
        self.assertEqual(interface["logo"], "./assets/iris-brand/iris-filled.png")
        for field in ("composerIcon", "logo"):
            icon_path = (PLUGIN_ROOT / interface[field]).resolve()
            self.assertTrue(icon_path.is_relative_to(PLUGIN_ROOT.resolve()))
            self.assertTrue(icon_path.is_file())
            self.assertGreaterEqual(min(png_dimensions(icon_path)), 48)

    def test_all_skills_use_wireframe_small_and_their_family_large_icon(self):
        skill_dirs = sorted(path for path in SKILLS_ROOT.iterdir() if path.is_dir())
        self.assertEqual(len(skill_dirs), 21)

        for skill_dir in skill_dirs:
            with self.subTest(skill=skill_dir.name):
                yaml_path = skill_dir / "agents" / "openai.yaml"
                metadata = yaml_path.read_text(encoding="utf-8")
                large_name, color = expected_visual(skill_dir.name)
                self.assertEqual(yaml_scalar(metadata, "icon_small"), SMALL_ICON)
                self.assertEqual(yaml_scalar(metadata, "icon_large"), f"./assets/{large_name}")
                self.assertEqual(yaml_scalar(metadata, "brand_color"), color)
                skill_source = (skill_dir / "SKILL.md").read_text(encoding="utf-8")
                version = re.search(r'(?m)^\s+version:\s*"(\d+)"\s*$', skill_source)
                self.assertIsNotNone(version)
                self.assertGreaterEqual(int(version.group(1)), 1)

                small_path = (skill_dir / SMALL_ICON.removeprefix("./")).resolve()
                large_path = (skill_dir / f"assets/{large_name}").resolve()
                self.assertTrue(small_path.is_relative_to(skill_dir.resolve()))
                self.assertTrue(large_path.is_relative_to(skill_dir.resolve()))
                self.assertTrue(small_path.is_file())
                self.assertTrue(large_path.is_file())
                self.assertEqual(small_path.read_bytes(), (CANONICAL_ASSETS / "iris-wireframe-small.png").read_bytes())
                self.assertEqual(large_path.read_bytes(), (CANONICAL_ASSETS / large_name).read_bytes())

                for icon_path in (small_path, large_path):
                    width, height = png_dimensions(icon_path)
                    self.assertGreaterEqual(width, 48)
                    self.assertGreaterEqual(height, 48)
                    self.assertEqual(width, height)

    def test_canonical_assets_are_present_and_all_colors_are_hex(self):
        expected_assets = {
            "iris-filled.png",
            "iris-wireframe-small.png",
            "iris-anl.png",
            "iris-clickup.png",
            "iris-mod.png",
            "iris-movidesk.png",
            "iris-sites.png",
        }
        self.assertEqual({path.name for path in CANONICAL_ASSETS.glob("*.png")}, expected_assets)

        for asset in CANONICAL_ASSETS.glob("*.png"):
            width, height = png_dimensions(asset)
            self.assertGreaterEqual(width, 48)
            self.assertGreaterEqual(height, 48)
            self.assertEqual(width, height)

        for skill_dir in SKILLS_ROOT.iterdir():
            if not skill_dir.is_dir():
                continue
            metadata = (skill_dir / "agents" / "openai.yaml").read_text(encoding="utf-8")
            self.assertRegex(yaml_scalar(metadata, "brand_color"), r"^#[0-9A-Fa-f]{6}$")


if __name__ == "__main__":
    unittest.main()
