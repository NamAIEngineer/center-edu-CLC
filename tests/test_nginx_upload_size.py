from __future__ import annotations

import re
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class NginxUploadSizeTests(unittest.TestCase):
    def test_reverse_proxy_allows_maximum_course_lecture_attachment_request(self):
        minimum_request_size = 7_100_000
        parsed_limits = []
        for relative_path in (
            "deploy/nginx-easyupenglish.conf",
            "deploy/nginx-center-edu.example.conf",
        ):
            text = (ROOT / relative_path).read_text(encoding="utf-8")
            match = re.search(r"^\s*client_max_body_size\s+(\d+)\s*([kKmMgG])\s*;", text, re.MULTILINE)
            self.assertIsNotNone(match, relative_path)
            value = int(match.group(1))
            multiplier = {"k": 1024, "m": 1024**2, "g": 1024**3}[match.group(2).lower()]
            parsed_limits.append(value * multiplier)

        self.assertTrue(all(limit >= minimum_request_size for limit in parsed_limits))
        self.assertEqual(parsed_limits[0], parsed_limits[1], "customer and generic reverse-proxy configs must stay aligned")


if __name__ == "__main__":
    unittest.main()
