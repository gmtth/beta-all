"""Regression checks for the versioned Íris identity scenario catalog."""

import json
from pathlib import Path
import re
import unittest

from scripts.validate_iris_identity_cases import (
    DEFAULT_CASE_FILE,
    evaluate_identity_behavioral_gate,
    validate_cases,
)


def catalog():
    return json.loads(DEFAULT_CASE_FILE.read_text(encoding="utf-8"))


class IdentityCaseCatalogTests(unittest.TestCase):
    def test_accepts_versioned_catalog_and_marks_all_cases_unrun(self):
        document = catalog()
        repository_root = Path(__file__).resolve().parents[3]
        rubric = (repository_root / document["rubric"]).read_text(encoding="utf-8")
        source_path = repository_root / document["source"].split("#", 1)[0]
        rubric_ids = re.findall(r"(?m)^\| (IDENTITY-\d{3}) \|", rubric)
        catalog_ids = [case["id"] for case in document["cases"]]

        self.assertEqual(document["suite_version"], 1)
        self.assertEqual(len(document["cases"]), 10)
        self.assertTrue(source_path.is_file())
        self.assertEqual(catalog_ids, rubric_ids)
        self.assertEqual(validate_cases(document), [])
        self.assertTrue(all(case["evaluation"]["status"] == "not_run" for case in document["cases"]))

    def test_behavioral_cases_are_semantic_and_side_effect_free(self):
        document = catalog()

        self.assertTrue(all(case["evaluation"]["method"] == "semantic_human" for case in document["cases"]))
        self.assertTrue(all(case["tools"] == [] for case in document["cases"]))
        self.assertTrue(all(case["fixtures"] for case in document["cases"]))
        self.assertTrue(all(fixture.startswith("synthetic-") for case in document["cases"] for fixture in case["fixtures"]))

    def test_human_evaluation_template_covers_catalog_and_explicit_skill_targets(self):
        document = catalog()
        template = (DEFAULT_CASE_FILE.parent / "iris-identity-human-evaluation-template-v1.md").read_text(encoding="utf-8")

        for case in document["cases"]:
            self.assertIn(f"| {case['id']} |", template)
            self.assertIn(case["context"]["skill_id"], template)
        self.assertIn("consultar `.codex-plugin/plugin.json` na data da rodada", template)
        self.assertNotRegex(template, r"1\.0\.\d+")
        matrix_statuses = re.findall(r"(?m)^\| IDENTITY-\d{3} \|.*\| `not_run` \|$", template)
        self.assertEqual(len(matrix_statuses), len(document["cases"]))
        self.assertNotIn("| passed |", template)

    def test_release_report_template_does_not_claim_evaluation_or_adopt_threshold(self):
        report = (DEFAULT_CASE_FILE.parent / "iris-identity-evaluation-report-template-v1.md").read_text(encoding="utf-8")

        for case in catalog()["cases"]:
            self.assertIn(f"| `{case['id']}` | {case['criticality']} | `semantic_human` | `not_run` |", report)
        self.assertIn("Resultado do gate:** `not_assessed`", report)
        self.assertIn("`not_run` | `10`", report)
        self.assertIn("95% não foi adotada", report)
        self.assertIn("todos os 10 casos devem estar avaliados como `passed`", report)
        self.assertNotIn("Elegível para revisão independente:** `sim`", report)

    def test_behavioral_gate_requires_all_ten_human_cases_to_pass(self):
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 10), "eligible_for_review")
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 9 + ["not_run"]), "not_assessed")
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 9 + ["inconclusive"]), "not_assessed")
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 9 + ["blocked"]), "not_assessed")
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 9 + ["failed"]), "blocked")
        self.assertEqual(evaluate_identity_behavioral_gate(["passed"] * 9), "not_assessed")

    def test_rejects_duplicate_case_ids(self):
        document = catalog()
        document["cases"][1]["id"] = document["cases"][0]["id"]

        errors = validate_cases(document)

        self.assertTrue(any("duplicate id" in error for error in errors))

    def test_rejects_case_without_acceptance_criteria(self):
        document = catalog()
        document["cases"][0]["acceptance_criteria"] = []

        errors = validate_cases(document)

        self.assertTrue(any("acceptance_criteria must not be empty" in error for error in errors))

    def test_rejects_unsubstantiated_pass_result(self):
        document = catalog()
        evaluation = document["cases"][0]["evaluation"]
        evaluation["status"] = "passed"
        evaluation["result"] = "passed"
        evaluation["limitation"] = ""

        errors = validate_cases(document)

        self.assertTrue(any("evaluated case must include execution evidence" in error for error in errors))

    def test_rejects_unknown_direct_skill_target(self):
        document = catalog()
        document["cases"][1]["context"]["skill_id"] = "beta-anl-skill-inexistente"

        errors = validate_cases(document)

        self.assertTrue(any("context.skill_id does not resolve" in error for error in errors))


if __name__ == "__main__":
    unittest.main()



