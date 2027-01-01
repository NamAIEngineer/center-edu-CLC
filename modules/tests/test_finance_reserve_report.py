from __future__ import annotations

import sqlite3
import unittest
from types import SimpleNamespace

from app import _SQLiteReportProvider
from modules.finance_report_adapter import FinanceReportProvider
from modules.report_engine import ReportEngine


class FinanceReserveReportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript(
            """
            CREATE TABLE finance_reserves (
                id INTEGER PRIMARY KEY, reserve_code TEXT, student_name TEXT,
                reserve_date TEXT, amount_or_days INTEGER, contract_code TEXT,
                course_name TEXT, created_by TEXT, status TEXT, note TEXT
            );
            CREATE TABLE finance_contracts (
                id INTEGER PRIMARY KEY, contract_code TEXT, student_id INTEGER, class_id INTEGER
            );
            CREATE TABLE bm_tenants (id INTEGER PRIMARY KEY, name TEXT);
            CREATE TABLE bm_branches (
                id INTEGER PRIMARY KEY, tenant_id INTEGER, name TEXT, status TEXT
            );
            CREATE TABLE bm_entity_scopes (
                entity TEXT, entity_id INTEGER, tenant_id INTEGER, branch_id INTEGER,
                PRIMARY KEY(entity, entity_id)
            );
            INSERT INTO bm_tenants VALUES (1, 'Trung tâm CenterOnline - Demo');
            INSERT INTO bm_branches VALUES (10, 1, 'Trung tâm CenterOnline - Demo', 'active');
            INSERT INTO bm_branches VALUES (20, 1, 'Chi nhánh khác', 'active');
            INSERT INTO finance_contracts VALUES (1, 'HD-KEEP', 101, 1001);
            INSERT INTO finance_contracts VALUES (2, 'HD-OTHER', 202, 2002);
            INSERT INTO bm_entity_scopes VALUES ('student', 101, 1, 10);
            INSERT INTO bm_entity_scopes VALUES ('student', 202, 1, 20);
            INSERT INTO finance_reserves VALUES
                (1, 'BL-KEEP', 'Học viên giữ lại', '2026-11-30', 12, 'HD-KEEP',
                 'Kids 2', 'Admin QA', 'Đã cộng vào ví', 'QA fixture'),
                (2, 'BL-OLD', 'Học viên giữ lại', '2026-11-29', 4, 'HD-KEEP',
                 'Kids 2', 'Admin QA', 'Chờ xử lý', 'QA fixture'),
                (3, 'BL-CENTER', 'Học viên khác trung tâm', '2026-11-30', 6, 'HD-OTHER',
                 'Kids 3', 'Admin QA', 'Đã hoàn trả', 'QA fixture'),
                (4, 'BL-OTHER', 'Học viên ngày sau', '2026-12-01', 8, 'HD-KEEP',
                 'Kids 2', 'Admin QA', 'Chờ xử lý', 'QA fixture');
            """
        )
        self.engine = ReportEngine(FinanceReportProvider(self.db))

    def tearDown(self) -> None:
        self.db.close()

    def test_search_and_date_filters_are_combined(self) -> None:
        result = self.engine.run(
            "/report/finance/reserve",
            filters={
                "tim_trong_bang": "giữ lại",
                "from_date": "30/11/2026",
                "to_date": "30/11/2026",
            },
        )
        self.assertEqual([row["ten_hoc_vien"] for row in result["rows"]], ["Học viên giữ lại"])
        self.assertEqual([row["ngay_bao_luu"] for row in result["rows"]], ["2026-11-30"])

    def test_report_projects_persisted_reserve_fields_and_keeps_unknowns_empty(self) -> None:
        row = self.engine.run("/report/finance/reserve")["rows"][0]
        self.assertEqual(row["trung_tam"], "Trung tâm CenterOnline - Demo")
        self.assertEqual(row["ten_hoc_vien"], "Học viên ngày sau")
        self.assertEqual(row["ngay_bao_luu"], "2026-12-01")
        self.assertEqual(row["khoa_hoc"], "Kids 2")
        self.assertEqual(row["so_tien_so_buoi_bao_luu"], 8)
        self.assertEqual(row["trang_thai"], "Chờ xử lý")
        self.assertIsNone(row["so_buoi_a_hoc"])
        self.assertIsNone(row["so_buoi_ang_ky"])
        self.assertIsNone(row["ngay_het_han"])

    def test_center_filter_uses_persisted_student_scope(self) -> None:
        rows = self.engine.run(
            "/report/finance/reserve",
            filters={"filter_1": "Trung tâm CenterOnline - Demo"},
        )["rows"]
        self.assertEqual({row["ten_hoc_vien"] for row in rows}, {"Học viên giữ lại", "Học viên ngày sau"})

    def test_unmapped_requested_center_fails_closed(self) -> None:
        rows = self.engine.run(
            "/report/finance/reserve", filters={"filter_1": "Chi nhánh không tồn tại"}
        )["rows"]
        self.assertEqual(rows, [])

    def test_exact_local_status_filter_is_applied(self) -> None:
        rows = self.engine.run(
            "/report/finance/reserve", filters={"filter_2": "Đã cộng vào ví"}
        )["rows"]
        self.assertEqual([row["ten_hoc_vien"] for row in rows], ["Học viên giữ lại"])

    def test_demo_status_without_a_local_source_mapping_fails_closed(self) -> None:
        rows = self.engine.run(
            "/report/finance/reserve", filters={"filter_2": "Hết hạn"}
        )["rows"]
        self.assertEqual(rows, [])

    def test_empty_filtered_reserve_report_does_not_fall_back_to_generic_rows(self) -> None:
        provider = _SQLiteReportProvider(SimpleNamespace(db=self.db))
        provider._query_report_base = lambda **_kwargs: [{"student_name": "UNRELATED_FALLBACK"}]
        rows = list(provider.query_report(
            entity="report_finance_reserve", filters={"filter_2": "Hết hạn"}
        ))
        self.assertEqual(rows, [])


if __name__ == "__main__":
    unittest.main()
