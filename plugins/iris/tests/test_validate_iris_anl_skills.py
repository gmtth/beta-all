"""Regression checks for canonical protocol safeguards in skill validation."""

from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import tempfile
import unittest

from scripts.validate_iris_anl_skills import REQUIRED_IDENTITY_RULES, REQUIRED_PROTOCOL_RULES, main


PROTOCOL_LINK = "[protocol](references/protocolo-evidencias-e-handoffs.md)"
PROTOCOL_TEXT = " ".join((*REQUIRED_PROTOCOL_RULES, *REQUIRED_IDENTITY_RULES))


def create_package(root: Path, *, protocol_text: str = PROTOCOL_TEXT,
                   skill_link: str = PROTOCOL_LINK) -> None:
    skill_dir = root / "skills" / "iris"
    (skill_dir / "references").mkdir(parents=True)
    (skill_dir / "agents").mkdir()
    (skill_dir / "SKILL.md").write_text(
        "---\nname: iris\ndescription: Orquestradora de testes.\n---\n\n"
        f"{skill_link}\n",
        encoding="utf-8",
    )
    (skill_dir / "agents" / "openai.yaml").write_text("interface: {}\n", encoding="utf-8")
    (skill_dir / "references" / "protocolo-evidencias-e-handoffs.md").write_text(
        protocol_text,
        encoding="utf-8",
    )


class CanonicalProtocolValidationTests(unittest.TestCase):
    def run_validator(self, root: Path) -> tuple[int, str]:
        output = StringIO()
        with redirect_stdout(output):
            result = main(root)
        return result, output.getvalue()

    def test_accepts_valid_protocol_rule_and_direct_skill_link(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            create_package(root)

            result, output = self.run_validator(root)

        self.assertEqual(result, 0)
        self.assertIn("canonical_protocol_links_checked=1", output)
        self.assertIn("iris-anl-validation=PASS", output)

    def test_rejects_missing_untrusted_content_rule(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            create_package(root, protocol_text="Protocolo sem a regra exigida.")

            result, output = self.run_validator(root)

        self.assertEqual(result, 1)
        self.assertIn("canonical protocol missing required rule", output)

    def test_rejects_missing_identity_rule(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            create_package(root, protocol_text=" ".join(REQUIRED_PROTOCOL_RULES))

            result, output = self.run_validator(root)

        self.assertEqual(result, 1)
        self.assertIn("canonical protocol missing required identity rule", output)

    def test_rejects_link_that_does_not_resolve_to_canonical_protocol(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            create_package(root, skill_link="[protocol](../other/protocolo-evidencias-e-handoffs.md)")

            result, output = self.run_validator(root)

        self.assertEqual(result, 1)
        self.assertIn("iris: missing direct link to canonical protocol", output)


if __name__ == "__main__":
    unittest.main()
