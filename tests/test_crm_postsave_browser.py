"""Browser proof for Admin and Sale CRM post-save workflows on disposable SQLite."""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from app import create_server


class CrmPostSaveBrowserTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-crm-postsave-")
        self.password = "test-crm-postsave-password"
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": self.password})
        self.env.start()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0, production=True)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env.stop()
        self.tmp.cleanup()

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the CRM browser flow")
    def test_admin_and_sale_can_use_allowed_postsave_actions(self) -> None:
        script = Path(__file__).parent / "browser" / "potential-postsave-actions.mjs"
        evidence_dir = Path(os.environ.get("CENTER_EDU_EVIDENCE_DIR") or (
            Path(__file__).parent.parent / "docs" / "qa" / "whole-app-audit-20261224"
            / "screenshots" / "crm-postsave-workflow-20261224"
        ))
        evidence_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": self.password,
            "CENTER_EDU_EVIDENCE_DIR": str(evidence_dir),
            "CENTER_EDU_VISUAL_CAPTURE_DIR": str(evidence_dir),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=180,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('"status":"PASS"', result.stdout)
        for name in (
            "00c-create-potential-filled-profile.png",
            "00c2-create-potential-filled-profile-guardians.png",
            "00d-potential-profile-detail.png",
            "00e-edit-potential-filled-profile.png",
            "00f-mobile-potential-profile-edit.png",
            "01-admin-post-save-actions.png",
            "07aa-contract-list-after-reload.png",
            "07cc-converted-parent-after-reload.png",
            "07cd-converted-parent-membership-edit.png",
            "08-prepaid-invoice-form.png",
            "11-sale-created-customer-actions.png",
            "sale-invoice-draft-form.png",
            "sale-invoice-draft-saved.png",
            "sale-invoice-draft-print-preview.png",
            "director-invoice-approval-pending.png",
            "director-invoice-approval-confirmed.png",
            "12-sale-created-customer-care-form.png",
        ):
            self.assertTrue((evidence_dir / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
