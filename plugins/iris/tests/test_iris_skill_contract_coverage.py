"""Structural regression coverage for all active Íris skill contracts.

The suite connects each skill's written role/boundaries to a routing case.
It does not execute an LLM, MCP connector, ClickUp, Movidesk, Figma, or the
ChatGPT client; runtime evaluation remains a separate activity.
"""

import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILLS_ROOT = ROOT / "skills"
CONTRACTS_FILE = ROOT / "tests" / "iris-skill-contracts-v1.json"
ROUTING_FILE = ROOT / "tests" / "iris-routing-cases.json"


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


def _make_skill_case_test(entry):
    def test_skill_contract_links_to_routing_case(self):
        case = self.cases_by_id.get(entry["routing_case_id"])
        self.assertIsNotNone(case, f"missing routing case {entry['routing_case_id']}")
        self.assertEqual(case["primary_skill"], entry["skill"])
        self.assertIn(entry["routing_assertion"], " ".join(case["assertions"]))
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
