"""Assessment routes must reach the host's data-backed renderer."""
from __future__ import annotations

import unittest
from pathlib import Path


class TrainingAssessmentRendererTests(unittest.TestCase):
    source = Path(__file__).parents[1] / "static/modules/training_routes.js"

    def test_observed_module_defers_assessments_to_primary_renderer(self):
        module_source = self.source.read_text(encoding="utf-8")
        host_source = (self.source.parents[1] / "app.js").read_text(encoding="utf-8")

        fallback = "if (route === '/training/test' || route === '/training/homework') return false;"
        self.assertIn(fallback, module_source)
        self.assertNotIn("renderAssessmentRoute", module_source)

        for marker in (
            "async function tests(el)", "load('/api/tests','tests')", "testModal()",
            "async function homework(el)", "load('/api/homework','homework')", "homeworkModal()",
        ):
            self.assertIn(marker, host_source)


if __name__ == "__main__":
    unittest.main()
