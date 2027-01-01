from __future__ import annotations

import sqlite3
import unittest
from types import SimpleNamespace

from app import _SQLiteReportProvider
from modules.finance_report_adapter import FinanceReportProvider
from modules.report_engine import ReportEngine


class FinanceReportSemanticTests(unittest.TestCase):
    def setUp(self) -> None:
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript(
            """
            CREATE TABLE students (id INTEGER PRIMARY KEY, student_code TEXT, full_name TEXT);
            CREATE TABLE classes (id INTEGER PRIMARY KEY, code TEXT);
            CREATE TABLE users (id INTEGER PRIMARY KEY, full_name TEXT);
            CREATE TABLE finance_contracts (
                id INTEGER PRIMARY KEY, contract_code TEXT, customer_type TEXT,
                student_id INTEGER, class_id INTEGER, package_name TEXT,
                created_date TEXT, expiry_date TEXT, total_amount REAL,
                paid_amount REAL, debt_amount REAL, sales_owner TEXT,
                created_by INTEGER, payment_status TEXT, contract_status TEXT,
                note TEXT
            );
            CREATE TABLE finance_bills (
                id INTEGER PRIMARY KEY, invoice_code TEXT, contract_code TEXT,
                invoice_date TEXT, created_at TEXT
            );
            INSERT INTO students VALUES (1, 'HS-001', 'Nguyễn Minh Anh');
            INSERT INTO classes VALUES (1, 'ENG-01');
            INSERT INTO users VALUES (1, 'Nhân viên');
            INSERT INTO finance_contracts VALUES
                (1, 'HD-001', 'STUDENT', 1, 1, 'IELTS', '2026-11-01',
                 '2027-01-01', 1000000, 500000, 500000, 'Sale', 1,
                 'PARTIAL', 'ACTIVE', '');
            INSERT INTO finance_bills VALUES
                (1, 'INV-OLD', 'HD-001', '2026-11-02', '2026-11-02'),
                (2, 'INV-NEW', 'HD-001', '2026-11-03', '2026-11-03');
            """
        )

    def tearDown(self) -> None:
        self.db.close()

    def test_student_finance_resolves_latest_persisted_invoice(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance", filters={}
        ))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["invoice_code"], "INV-NEW")
        self.assertNotEqual(rows[0]["invoice_code"], rows[0]["contract_code"])

    def test_student_finance_keeps_invoice_missing_when_bill_source_absent(self) -> None:
        self.db.execute("DROP TABLE finance_bills")
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance", filters={}
        ))
        self.assertEqual(rows[0]["invoice_code"], None)

    def test_debt_report_last_four_columns_use_enrollment_and_attendance(self) -> None:
        self.db.executescript(
            """
            ALTER TABLE students ADD COLUMN expected_sessions INTEGER;
            ALTER TABLE classes ADD COLUMN sessions_count INTEGER;
            UPDATE students SET expected_sessions=16 WHERE id=1;
            INSERT INTO classes(id,code,sessions_count) VALUES(2,'ENG-02',4);
            CREATE TABLE enrollments (
                student_id INTEGER, class_id INTEGER, sessions_count INTEGER, enrolled_at TEXT
            );
            INSERT INTO enrollments VALUES
                (1,1,12,'2026-10-20 08:00:00'),
                (1,2,NULL,'2026-11-04 08:00:00');
            CREATE TABLE attendance (student_id INTEGER, class_id INTEGER, status TEXT);
            INSERT INTO attendance VALUES
                (1,1,'PRESENT'),(1,1,'LATE'),(1,1,'ABSENT'),(1,2,'PRESENT');
            """
        )
        result = ReportEngine(FinanceReportProvider(self.db)).run('/report/finance/debt')
        self.assertEqual(len(result['columns']), 39)
        row = result['rows'][0]
        self.assertEqual(row['so_buoi_a_hoc'], 2)
        self.assertEqual(row['so_buoi_ghi_danh_khong_hop_ong'], 4)
        self.assertEqual(row['so_buoi_ang_ky_khoi_tao_ban_au_khong_hop_ong'], 16)
        self.assertEqual(row['ngay_ang_ky_hoc'], '2026-10-20')

    def test_latest_finance_reports_expose_observed_current_demo_columns(self) -> None:
        engine = ReportEngine(FinanceReportProvider(self.db))
        debt = engine.run('/report/finance/debt')
        student_finance = engine.run('/report/finance/student_finance')
        debt_labels = [column['label'] for column in debt['columns']]
        student_labels = [column['label'] for column in student_finance['columns']]
        self.assertEqual(len(debt_labels), 39)
        self.assertEqual(len(student_labels), 42)
        self.assertEqual(debt_labels[8:15], [
            'Đã Đóng', 'Chờ duyệt', 'Số tiền phải thu', 'Còn nợ', 'Nợ xấu', 'Thu dư', 'Gói học phí',
        ])
        self.assertIn('Bảo lưu (số tiền / số buổi)', debt_labels)
        self.assertEqual(student_labels[8:15], [
            'Đã Đóng', 'Chờ duyệt', 'Số tiền phải thu', 'Còn nợ', 'Nợ xấu', 'Thu dư', 'Gói học phí',
        ])
        self.assertEqual(student_labels[-4:], ['Học nợ', 'Ví CO', 'Tiến độ học', 'Trạng thái học phí'])

    def test_debt_report_pending_column_sums_only_pending_invoice_amounts(self) -> None:
        self.db.executescript(
            """
            ALTER TABLE finance_bills ADD COLUMN payment_amount REAL;
            ALTER TABLE finance_bills ADD COLUMN confirmation_status TEXT NOT NULL DEFAULT 'PENDING';
            INSERT INTO finance_bills(id,invoice_code,contract_code,invoice_date,created_at,payment_amount,confirmation_status)
                VALUES (3,'INV-PENDING-1','HD-001','2026-11-04','2026-11-04',125000,'PENDING');
            INSERT INTO finance_bills(id,invoice_code,contract_code,invoice_date,created_at,payment_amount,confirmation_status)
                VALUES (4,'INV-PENDING-2','HD-001','2026-11-05','2026-11-05',75000,'PENDING');
            INSERT INTO finance_bills(id,invoice_code,contract_code,invoice_date,created_at,payment_amount,confirmation_status)
                VALUES (5,'INV-CONFIRMED','HD-001','2026-11-06','2026-11-06',900000,'CONFIRMED');
            """
        )
        report = ReportEngine(FinanceReportProvider(self.db)).run('/report/finance/debt')
        row = next(row for row in report['rows'] if row['ma_hop_ong'] == 'HD-001')
        self.assertEqual(row['cho_duyet'], 200000)
        # The current local ledger has no authoritative overpayment or
        # attended-on-credit source; these observed columns must stay unknown.
        self.assertIsNone(row['thu_du'])

    def test_invoice_creation_date_filters_use_invoice_date_not_contract_date(self) -> None:
        self.db.execute(
            "INSERT INTO finance_contracts VALUES (2, 'HD-002', 'STUDENT', 1, 1, 'TOEIC', "
            "'2026-12-01', '2027-03-01', 2000000, 500000, 1500000, 'Sale', 1, 'PARTIAL', 'ACTIVE', '')"
        )
        self.db.execute(
            "INSERT INTO finance_bills VALUES (3, 'INV-NOV-30', 'HD-002', '2026-11-30 23:30:00', '2026-11-30 23:30:00')"
        )
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance",
            filters={"from_date_bill": "30/11/2026", "to_date_bill": "30/11/2026"},
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-002"])

    def test_contract_creation_date_filters_accept_vietnamese_calendar_format(self) -> None:
        self.db.execute(
            "INSERT INTO finance_contracts VALUES (2, 'HD-002', 'STUDENT', 1, 1, 'TOEIC', "
            "'2026-12-01', '2027-03-01', 2000000, 500000, 1500000, 'Sale', 1, 'PARTIAL', 'ACTIVE', '')"
        )
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_debt",
            filters={"from_date": "01/12/2026", "to_date": "01/12/2026"},
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-002"])

    def test_contract_expiry_date_filters_accept_vietnamese_calendar_format(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_debt",
            filters={"from_date_expired_date": "01/01/2027", "to_date_expired_date": "01/01/2027"},
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-001"])

    def test_debt_report_payment_label_is_not_a_payment_status_filter(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_debt", filters={"filter_2": "Thanh toán"}
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-001"])

    def test_student_finance_default_tuition_status_is_not_a_contract_filter(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance", filters={"filter_3": "Chọn trạng thái học phí"}
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-001"])

    def test_student_finance_observed_table_search_filters_contract_rows(self) -> None:
        self.db.execute(
            "INSERT INTO finance_contracts VALUES (2, 'HD-002', 'STUDENT', 1, 1, 'TOEIC', "
            "'2026-12-01', '2027-03-01', 2000000, 500000, 1500000, 'Sale', 1, 'PARTIAL', 'ACTIVE', '')"
        )
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance", filters={"tim_trong_bang": "HD-002"}
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-002"])

    def test_student_finance_table_search_matches_invoice_code(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance", filters={"tim_trong_bang": "INV-OLD"}
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-001"])

    def test_invoice_date_filter_projects_latest_matching_invoice(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance",
            filters={"from_date_bill": "02/11/2026", "to_date_bill": "02/11/2026"},
        ))
        self.assertEqual([row["invoice_code"] for row in rows], ["INV-OLD"])

    def test_invoice_date_filter_orders_legacy_blank_invoice_date_by_created_at(self) -> None:
        self.db.execute(
            "INSERT INTO finance_bills VALUES (3, 'INV-FALLBACK', 'HD-001', '', '2026-11-04 10:00:00')"
        )
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_student_finance",
            filters={"from_date_bill": "02/11/2026", "to_date_bill": "04/11/2026"},
        ))
        self.assertEqual([row["invoice_code"] for row in rows], ["INV-FALLBACK"])

    def test_student_finance_filters_supported_transfer_and_refund_states(self) -> None:
        self.db.execute(
            "INSERT INTO finance_contracts VALUES (2, 'HD-002', 'STUDENT', 1, 1, 'TOEIC', "
            "'2026-12-01', '2027-03-01', 2000000, 500000, 1500000, 'Sale', 1, 'PARTIAL', 'TRANSFERRED', '')"
        )
        self.db.execute(
            "INSERT INTO finance_contracts VALUES (3, 'HD-003', 'STUDENT', 1, 1, 'TOEIC', "
            "'2026-12-02', '2027-03-01', 2000000, 500000, 1500000, 'Sale', 1, 'PARTIAL', 'REFUNDED', '')"
        )
        provider = FinanceReportProvider(self.db)
        transferred = list(provider.query_report(
            entity="report_finance_student_finance", filters={"filter_3": "Chuyển nhượng"}
        ))
        refunded = list(provider.query_report(
            entity="report_finance_student_finance", filters={"filter_3": "Hoàn trả"}
        ))
        self.assertEqual([row["contract_code"] for row in transferred], ["HD-002"])
        self.assertEqual([row["contract_code"] for row in refunded], ["HD-003"])

    def test_debt_report_keeps_missing_session_sources_unknown(self) -> None:
        row = ReportEngine(FinanceReportProvider(self.db)).run('/report/finance/debt')['rows'][0]
        self.assertIsNone(row['so_buoi_a_hoc'])
        self.assertIsNone(row['so_buoi_ghi_danh_khong_hop_ong'])
        self.assertIsNone(row['so_buoi_ang_ky_khoi_tao_ban_au_khong_hop_ong'])
        self.assertIsNone(row['ngay_ang_ky_hoc'])

    def test_empty_debt_report_does_not_fall_back_to_invoice_rows(self) -> None:
        self.db.execute("DELETE FROM finance_contracts")
        rows = list(_SQLiteReportProvider(SimpleNamespace(db=self.db)).query_report(
            entity='report_finance_debt', filters={}
        ))
        self.assertEqual(rows, [])

    def test_contract_status_is_presentation_only(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_crm_contract_index", filters={}
        ))
        self.assertEqual(rows[0]["payment_status"], "Còn nợ")
        self.assertEqual(rows[0]["contract_status"], "Hoạt động")
        self.assertEqual(
            tuple(self.db.execute(
                "SELECT payment_status,contract_status FROM finance_contracts WHERE contract_code=?",
                ("HD-001",),
            ).fetchone()),
            ("PARTIAL", "ACTIVE"),
        )

    def test_vietnamese_status_filters_match_stored_enums(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_crm_contract_index",
            filters={"payment_status": "Còn nợ", "contract_status": "Đang thực hiện"},
        ))
        self.assertEqual([row["contract_code"] for row in rows], ["HD-001"])

    def test_source_report_requires_persisted_source_dimension(self) -> None:
        rows = list(FinanceReportProvider(self.db).query_report(
            entity="report_finance_revenue_source_index", filters={}
        ))
        self.assertEqual(rows, [])

    def test_student_finance_summary_uses_filtered_contracts_and_stable_student_id(self) -> None:
        self.db.execute("INSERT INTO students VALUES (2, 'HS-002', 'Trần B')")
        self.db.execute("INSERT INTO finance_contracts VALUES (2, 'HD-002', 'STUDENT', 2, 1, 'TOEIC', '2026-12-01', '2027-01-01', 2000000, 1200000, 800000, 'Sale', 1, 'PARTIAL', 'ACTIVE', '')")
        provider = FinanceReportProvider(self.db)
        summary = provider.query_report_summary(entity="report_finance_student_finance", filters={"payment_status": "Còn nợ"})
        self.assertEqual(summary["total_amount"], 3000000)
        self.assertEqual(summary["paid_amount"], 1700000)
        self.assertEqual(summary["debt_amount"], 1300000)
        self.assertEqual(summary["student_count"], 2)

    def test_summary_excludes_unsupported_fields_and_generic_provider_unchanged(self) -> None:
        provider = FinanceReportProvider(self.db)
        summary = provider.query_report_summary(entity="report_finance_debt", filters={})
        self.assertNotIn("bad_debt", summary)
        self.assertNotIn("refund", summary)
        self.assertNotIn("unused_amount", summary)
        class Generic:
            def query_report(self, *, entity, filters): return [{"x": 1}]
        engine = ReportEngine(Generic())
        route = next(iter(engine.definitions))
        self.assertNotIn("summary", engine.run(route))


if __name__ == "__main__":
    unittest.main()
