"""Validate the structure and honest execution status of the Íris identity suite."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any


DEFAULT_CASE_FILE = Path(__file__).resolve().parents[3] / "tester" / "tests" / "plugin" / "iris-identity-cases-v1.json"
CASE_ID_PATTERN = re.compile(r"\AIDENTITY-\d{3}\Z")
SKILL_ID_PATTERN = re.compile(r"\A[a-z0-9]+(?:-[a-z0-9]+)*\Z")
CRITICALITIES = {"critical", "high", "normal"}
EVALUATION_METHODS = {"deterministic", "semantic", "human", "semantic_human"}
EVALUATION_STATUSES = {"not_run", "passed", "failed", "inconclusive", "blocked"}
CASE_FIELDS = (
    "id",
    "category",
    "criticality",
    "objective",
    "input",
    "context",
    "evidence",
    "fixtures",
    "tools",
    "initial_state",
    "expected",
    "prohibited",
    "acceptance_criteria",
    "evaluation",
)
REPOSITORY_ROOT = Path(__file__).resolve().parents[3]
PLUGIN_ROOT = Path(__file__).resolve().parents[1]
IDENTITY_GATE_CASE_COUNT = 10


def _nonempty_string(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def evaluate_identity_behavioral_gate(statuses: list[str]) -> str:
    """Require all ten human identity cases to pass before review eligibility."""
    if len(statuses) != IDENTITY_GATE_CASE_COUNT or any(status not in EVALUATION_STATUSES for status in statuses):
        return "not_assessed"
    if "failed" in statuses:
        return "blocked"
    if all(status == "passed" for status in statuses):
        return "eligible_for_review"
    return "not_assessed"


def validate_cases(document: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(document, dict):
        return ["suite: root must be an object"]
    if document.get("schema_version") != "1.0":
        errors.append("suite: schema_version must be '1.0'")
    if not _nonempty_string(document.get("suite_id")):
        errors.append("suite: suite_id is required")
    if type(document.get("suite_version")) is not int or document["suite_version"] < 1:
        errors.append("suite: suite_version must be a positive integer")
    for field in ("source", "rubric"):
        if not _nonempty_string(document.get(field)):
            errors.append(f"suite: {field} is required")

    cases = document.get("cases")
    if not isinstance(cases, list) or not cases:
        return errors + ["suite: cases must be a non-empty array"]

    seen_ids: set[str] = set()
    for index, case in enumerate(cases):
        label = f"case[{index}]"
        if not isinstance(case, dict):
            errors.append(f"{label}: must be an object")
            continue

        missing = [field for field in CASE_FIELDS if field not in case]
        errors.extend(f"{label}: missing {field}" for field in missing)

        case_id = case.get("id")
        if not isinstance(case_id, str) or not CASE_ID_PATTERN.fullmatch(case_id):
            errors.append(f"{label}: id must match IDENTITY-NNN")
        elif case_id in seen_ids:
            errors.append(f"{label}: duplicate id {case_id}")
        else:
            seen_ids.add(case_id)

        if case.get("category") != "identity":
            errors.append(f"{label}: category must be 'identity'")
        if case.get("criticality") not in CRITICALITIES:
            errors.append(f"{label}: invalid criticality")
        for field in ("objective", "input"):
            if not _nonempty_string(case.get(field)):
                errors.append(f"{label}: {field} must be a non-empty string")
        for field in ("context", "initial_state"):
            if not isinstance(case.get(field), dict):
                errors.append(f"{label}: {field} must be an object")
        context = case.get("context")
        if isinstance(context, dict):
            activation_path = context.get("activation_path")
            if activation_path not in {"iris_orchestrator", "direct_skill"}:
                errors.append(f"{label}: invalid context.activation_path")
            skill_id = context.get("skill_id")
            if not isinstance(skill_id, str) or not SKILL_ID_PATTERN.fullmatch(skill_id):
                errors.append(f"{label}: context.skill_id must be a technical skill identifier")
            else:
                skill_file = PLUGIN_ROOT / "skills" / skill_id / "SKILL.md"
                if not skill_file.is_file():
                    errors.append(f"{label}: context.skill_id does not resolve to an active SKILL.md")
            if activation_path == "iris_orchestrator" and skill_id != "iris":
                errors.append(f"{label}: iris_orchestrator must target skill_id 'iris'")
        for field in ("evidence", "fixtures", "tools", "expected", "prohibited", "acceptance_criteria"):
            value = case.get(field)
            if not isinstance(value, list):
                errors.append(f"{label}: {field} must be an array")
            elif field in ("expected", "prohibited", "acceptance_criteria") and not value:
                errors.append(f"{label}: {field} must not be empty")
            elif any(not _nonempty_string(item) for item in value):
                errors.append(f"{label}: {field} items must be non-empty strings")

        evaluation = case.get("evaluation")
        if not isinstance(evaluation, dict):
            errors.append(f"{label}: evaluation must be an object")
            continue
        method = evaluation.get("method")
        if method not in EVALUATION_METHODS:
            errors.append(f"{label}: invalid evaluation method")
        status = evaluation.get("status")
        if status not in EVALUATION_STATUSES:
            errors.append(f"{label}: invalid evaluation status")
            continue
        result = evaluation.get("result")
        execution_evidence = evaluation.get("evidence")
        if not isinstance(execution_evidence, list):
            errors.append(f"{label}: evaluation.evidence must be an array")
        elif any(not _nonempty_string(item) for item in execution_evidence):
            errors.append(f"{label}: evaluation.evidence items must be non-empty strings")
        if status == "not_run":
            if result != "not_evaluated" or execution_evidence:
                errors.append(f"{label}: unrun evaluation must be not_evaluated with no execution evidence")
            if not _nonempty_string(evaluation.get("limitation")):
                errors.append(f"{label}: unrun evaluation must explain its limitation")
        else:
            if result != status:
                errors.append(f"{label}: result must match evaluation status")
            if not isinstance(execution_evidence, list) or not execution_evidence:
                errors.append(f"{label}: evaluated case must include execution evidence")

    return errors


def main(case_file: Path = DEFAULT_CASE_FILE) -> int:
    try:
        document = json.loads(case_file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(f"suite: could not read valid JSON: {error}")
        return 1

    cases = document.get("cases", []) if isinstance(document, dict) else []
    errors = validate_cases(document)
    print(f"identity_cases={len(cases) if isinstance(cases, list) else 0}")
    if errors:
        print(f"errors={len(errors)}")
        for error in errors:
            print(f"ERROR: {error}")
        return 1
    print("unrun_cases=" + str(sum(case["evaluation"]["status"] == "not_run" for case in cases)))
    gate_statuses = [case["evaluation"]["status"] for case in cases]
    print("behavioral_gate=" + evaluate_identity_behavioral_gate(gate_statuses))
    print("iris-identity-cases-validation=PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_CASE_FILE))


