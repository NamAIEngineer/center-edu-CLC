"""Browser proof for CRM sharing between same-branch Sale accounts."""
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


class CrmSecondaryShareBrowserTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-crm-share-ui-")
        self.password = "test-crm-share-ui-password"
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

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the CRM sharing browser flow")
    def test_manager_shares_and_sale_cares_on_disposable_database(self) -> None:
        script = Path(__file__).parent / "browser" / "crm-secondary-share.mjs"
        evidence_dir = Path(os.environ.get("CENTER_EDU_EVIDENCE_DIR") or (
            Path(tempfile.gettempdir()) / "center-edu-crm-secondary-share-browser"
        ))
        evidence_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": self.password,
            "CENTER_EDU_EVIDENCE_DIR": str(evidence_dir),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=180,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('"status":"PASS"', result.stdout)
        for name in (
            "crm-share-manager-actions.png",
            "crm-share-manager-dialog-desktop.png",
            "crm-share-manager-dialog-mobile.png",
            "crm-share-manager-saving.png",
            "crm-share-manager-saved.png",
            "crm-share-secondary-actions-mobile.png",
            "crm-share-secondary-care-mobile.png",
            "crm-share-secondary-reloaded-mobile.png",
        ):
            self.assertTrue((evidence_dir / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
