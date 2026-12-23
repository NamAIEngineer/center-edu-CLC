"""Browser proof for editing and persisting a session's assigned teacher."""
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
from test_app import ApiClient


class TimetableTeacherEditBrowserTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory(prefix="center-edu-timetable-teacher-edit-")
        self.env = patch.dict(os.environ, {"CENTER_EDU_ADMIN_PASSWORD": "test-timetable-admin-password"})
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

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the timetable browser flow")
    def test_admin_can_reassign_session_teacher_and_reopen_saved_value(self) -> None:
        script = Path(__file__).parent / "browser" / "timetable-session-teacher-edit.mjs"
        artifact_dir = Path(__file__).parent.parent / "docs" / "qa" / "training-session-teacher-edit-demo-20261223" / "screenshots" / "local"
        artifact_dir.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env.update({
            "CENTER_EDU_TEST_BASE": f"http://127.0.0.1:{self.server.server_port}",
            "CENTER_EDU_TEST_PASSWORD": "test-timetable-admin-password",
            "CENTER_EDU_VISUAL_CAPTURE_DIR": str(artifact_dir),
        })
        result = subprocess.run(
            [shutil.which("node"), str(script)], cwd=Path(__file__).parent.parent,
            env=env, text=True, capture_output=True, timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('"result":"PASS"', result.stdout)
        for name in (
            "01-timetable-edit-teacher-before.png",
            "02-timetable-edit-teacher-selected.png",
            "03-timetable-edit-teacher-after-reload.png",
            "04-timetable-edit-teacher-mobile-390.png",
        ):
            self.assertTrue((artifact_dir / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
