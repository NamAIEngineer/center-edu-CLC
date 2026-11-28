"""The schedule report must follow the current week instead of its old capture date."""
import unittest
from datetime import datetime
from unittest.mock import patch

from modules.report_engine import ReportEngine, schedule_week_dates
from modules.report_teacher import normalize_teacher_hours_filters, teacher_hours_columns


class EmptyProvider:
    def query_report(self, *, entity, filters):
        return []


class ReportScheduleWeekTests(unittest.TestCase):
    def test_teacher_default_range_is_current_month_to_date(self):
        with patch("modules.report_teacher.datetime") as fake_datetime:
            fake_datetime.now.return_value = datetime(2026, 11, 28, 23, 30)
            fake_datetime.strptime.side_effect = datetime.strptime
            filters = normalize_teacher_hours_filters({})
            self.assertEqual((filters["from_date"], filters["to_date"]), ("2026-11-01", "2026-11-28"))
            self.assertEqual(teacher_hours_columns({})[-1], ("28_11_2026", "28/11/2026"))

    def test_schedule_columns_and_csv_follow_vietnam_current_week(self):
        engine = ReportEngine(EmptyProvider())
        with patch("modules.report_engine.datetime") as fake_datetime:
            fake_datetime.now.return_value = datetime(2026, 11, 28, 23, 30)
            dates = schedule_week_dates()
            self.assertEqual([item[1] for item in dates], [
                "23-11-2026", "24-11-2026", "25-11-2026", "26-11-2026",
                "27-11-2026", "28-11-2026", "29-11-2026",
            ])
            report = engine.run("/report/training/schedule/index")
            self.assertEqual([column["label"] for column in report["columns"][10:17]], [item[1] for item in dates])
            self.assertEqual([column["key"] for column in report["columns"][10:17]], [item[0] for item in dates])
            self.assertIn("23-11-2026", engine.export_csv("/report/training/schedule/index").splitlines()[0])
            catalog = next(item for item in engine.catalog() if item["route"] == "/report/training/schedule/index")
            self.assertEqual(catalog["columns"][10:17], [item[1] for item in dates])


if __name__ == "__main__":
    unittest.main()
