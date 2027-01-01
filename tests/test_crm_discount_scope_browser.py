"""Browser proof for CRM promotion scope selection on disposable SQLite."""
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


class CrmDiscountScopeBrowserTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-discount-scope-")
        self.password = "test-discount-scope-password"
        self.env_patch = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": self.password})
        self.env_patch.start()
        self.server = create_server(Path(self.tmp.name) / "center.sqlite3", "127.0.0.1", 0, production=True)
        db = self.server.service.db
        course_a = db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-SCOPE-A", "QA scope course A", "KIDS", 24, "COURSE", 750000, "Khóa"),
        ).lastrowid
        db.execute(
            "INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)",
            ("QA-SCOPE-B", "QA scope course B", "KIDS", 12, "COURSE", 1000000, "Khóa"),
        )
        db.execute(
            "INSERT INTO finance_catalog_items(item_code,item_type,name,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?)",
            ("QA-SCOPE-PACKET", "PACKET", "QA scope packet", "Gói", 200000, 1, "ACTIVE"),
        )
        self.course_a = int(course_a)
        db.commit()
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.server.service.close()
        self.env_patch.stop()
        self.tmp.cleanup()

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the scoped promotion browser flow")
    def test_scoped_discount_crud_and_reopen(self) -> None:
        script = Path(__file__).parent / "browser" / "crm-discount-scope-flow.mjs"
        evidence_dir = Path(os.environ.get("CENTER_EDU_EVIDENCE_DIR") or (
            Path(tempfile.gettempdir()) / f"center-edu-discount-scope-evidence-{os.getpid()}"
        ))
        evidence_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_URL": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": self.password,
            "CENTER_EDU_EVIDENCE_DIR": str(evidence_dir),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('"status":"PASS"', result.stdout)
        for name in (
            "01-empty-list.png", "02-exclude-mode-open.png", "03-empty-scope-rejected.png",
            "04-excluded-course-and-package-selected.png", "05-exclusion-saved.png",
            "06-exclusion-reopened-after-reload.png", "07-specific-course-and-package-selected.png",
            "08-specific-scope-reopened-after-reload.png", "09-specific-scope-mobile390.png",
        ):
            self.assertTrue((evidence_dir / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
