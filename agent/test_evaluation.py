import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

from flask import Flask, request

import evaluate
from investigator import DEFAULT_MODEL, FIELDS, PROMPT_VERSION, TEAM_PROMPT_VERSION, diagnose
from test_investigator import http_service


class EvaluationTests(unittest.TestCase):
    def test_frozen_team_scope_reaches_holmes_without_adding_ground_truth(self):
        holmes = Flask("replay-contract")
        calls = []

        @holmes.get("/api/info")
        def info():
            return {"auth_enabled": True, "models": [DEFAULT_MODEL], "toolsets": [
                {"name": "causelume_observations", "enabled": True, "status": "enabled", "tool_count": 2}]}

        @holmes.post("/api/chat")
        def chat():
            calls.append(request.json)
            return {"analysis": json.dumps(dict.fromkeys(FIELDS, "replay")), "tool_calls": []}

        cases = {case["id"]: case for case in evaluate.read(evaluate.CASES)}
        with http_service(holmes) as url:
            for name, version in (("errors", PROMPT_VERSION), ("service-scope", TEAM_PROMPT_VERSION)):
                frozen, checkout = evaluate.frozen(cases[name])
                result = diagnose(frozen, "holmes", holmes=(url, "test"), checkout=checkout)
                self.assertEqual(result["usage"]["promptVersion"], version)
                self.assertNotIn(cases[name]["cause"], str(calls[-1]))
                self.assertIn("errors 是窗口 HTTP 5xx 请求计数增量", calls[-1]["additional_system_prompt"])
        self.assertNotIn("同时写出快照的团队", calls[0]["additional_system_prompt"])
        self.assertIn("同时写出快照的团队", calls[1]["additional_system_prompt"])
        self.assertEqual(json.loads(calls[1]["ask"])["team"], "north")

    def test_report_retains_unknown_submissions_and_unstarted_attempts(self):
        group = "test-current"
        planned = {str(attempt): {"id": str(attempt), "case": "errors", "group": group,
                                  "attempt": attempt, "status": "missing"} for attempt in (1, 2, 3)}
        with TemporaryDirectory() as folder:
            root = Path(folder)
            evaluate.write(root / f"{group}.plan.json", planned)
            evaluate.write(root / f"{group}-2.json", {**planned["2"], "status": "submitted"})
            evaluate.write(root / f"{group}-3.json", {**planned["3"], "status": "failed", "elapsedSeconds": 2})
            evaluate.report(SimpleNamespace(output=root, file=None))
            result = evaluate.read(root / "summary.json")[group]
            self.assertEqual(result["attempts"], 3)
            self.assertEqual(result["unresolvedSubmissions"], 2)
            self.assertEqual(result["passedAttempts"], 0)
            self.assertIsNone(result["estimatedUsdPerPass"])
