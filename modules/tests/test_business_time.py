from __future__ import annotations

import unittest
from datetime import date, datetime as real_datetime, timezone
from unittest.mock import patch

from modules.business_time import CENTER_TIMEZONE, center_now, center_today


class BusinessTimeTests(unittest.TestCase):
    def test_center_today_uses_vietnam_date_after_utc_midnight_boundary(self) -> None:
        # 17:30 UTC on Dec 31 is 00:30 on Jan 1 in Vietnam.
        utc_instant = real_datetime(2026, 12, 31, 17, 30, tzinfo=timezone.utc)
        with patch("modules.business_time.datetime") as clock:
            clock.now.return_value = utc_instant.astimezone(CENTER_TIMEZONE)
            self.assertEqual(center_today(), date(2027, 1, 1))
            clock.now.assert_called_once_with(CENTER_TIMEZONE)

    def test_center_now_uses_the_named_center_timezone(self) -> None:
        local_instant = real_datetime(2027, 1, 1, 0, 30, tzinfo=CENTER_TIMEZONE)
        with patch("modules.business_time.datetime") as clock:
            clock.now.return_value = local_instant
            self.assertEqual(center_now(), local_instant)
            clock.now.assert_called_once_with(CENTER_TIMEZONE)


if __name__ == "__main__":
    unittest.main()
