"""Read-only dashboard projection for the observed finance and CRM home screens."""
from __future__ import annotations

import json
import sqlite3
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any
from zoneinfo import ZoneInfo

from modules.finance import _attach_store, _register_metadata

ROUTE = "/dashboard/finance"
READ_ROLES = frozenset(("ADMIN", "STAFF"))
EXCLUDED_CONTRACT_STATUSES = ("CANCELLED", "REFUNDED", "TRANSFERRED")


class FinanceDashboard:
    def __init__(self, db: sqlite3.Connection):
        self.db = db
        self.db.row_factory = sqlite3.Row

    @staticmethod
    def _check(role: str) -> None:
        if role not in READ_ROLES:
            raise PermissionError("Dashboard tài chính không dành cho vai trò này")

    def _table_exists(self, table: str) -> bool:
        return bool(self.db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)
        ).fetchone())

    def _columns(self, table: str) -> set[str]:
        if not self._table_exists(table):
            return set()
        return {str(row[1]) for row in self.db.execute(f"PRAGMA table_info({table})").fetchall()}

    def _count(self, table: str) -> int:
        return int(self.db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]) if self._table_exists(table) else 0

    @staticmethod
    def _date_value(value: Any) -> date | None:
        text = str(value or "").strip()
        for pattern in ("%Y-%m-%d", "%Y-%m", "%d/%m/%Y", "%d-%m-%Y"):
            try:
                return datetime.strptime(text, pattern).date()
            except ValueError:
                continue
        return None

    @classmethod
    def _month_key(cls, value: Any) -> str | None:
        day = cls._date_value(value)
        if day is not None:
            return day.strftime("%Y-%m")
        text = str(value or "").strip()
        try:
            return datetime.strptime(text, "%m-%Y").strftime("%Y-%m")
        except ValueError:
            return None

    @staticmethod
    def _three_month_keys(today: date) -> list[str]:
        cursor = today.replace(day=1)
        months: list[str] = []
        for _ in range(3):
            months.append(cursor.strftime("%Y-%m"))
            cursor = (cursor - timedelta(days=1)).replace(day=1)
        return list(reversed(months))

    @staticmethod
    def _excluded_status_sql(columns: set[str]) -> str:
        if "contract_status" not in columns:
            return ""
        statuses = ",".join(f"'{status}'" for status in EXCLUDED_CONTRACT_STATUSES)
        return f" AND UPPER(COALESCE(contract_status,'')) NOT IN ({statuses})"

    def _monthly_chart(self, today: date) -> list[dict[str, Any]]:
        month_keys = self._three_month_keys(today)
        first_month, last_month = month_keys[0], month_keys[-1]
        values = {
            month: {
                "month": month,
                "estimated_revenue_vnd": 0,
                "collected_vnd": 0,
                "debt_vnd": 0,
                "target_vnd": 0,
            }
            for month in month_keys
        }

        contract_columns = self._columns("finance_contracts")
        if {"created_date", "total_amount"}.issubset(contract_columns):
            debt_expr = "COALESCE(SUM(debt_amount),0)" if "debt_amount" in contract_columns else "0"
            excluded_status = self._excluded_status_sql(contract_columns)
            rows = self.db.execute(
                "SELECT substr(created_date,1,7) AS month, "
                "COALESCE(SUM(total_amount),0) AS estimated, " + debt_expr + " AS debt "
                "FROM finance_contracts WHERE created_date IS NOT NULL "
                "AND substr(created_date,1,7) BETWEEN ? AND ?" + excluded_status + " "
                "GROUP BY substr(created_date,1,7)",
                (first_month, last_month),
            ).fetchall()
            for row in rows:
                month = str(row["month"] or "")
                if month in values:
                    values[month]["estimated_revenue_vnd"] = int(row["estimated"] or 0)
                    values[month]["debt_vnd"] = int(row["debt"] or 0)

        bill_columns = self._columns("finance_bills")
        if {"payment_amount", "invoice_date", "confirmation_status"}.issubset(bill_columns):
            rows = self.db.execute(
                "SELECT substr(invoice_date,1,7) AS month, COALESCE(SUM(payment_amount),0) AS amount "
                "FROM finance_bills WHERE confirmation_status='CONFIRMED' AND invoice_date IS NOT NULL "
                "AND substr(invoice_date,1,7) BETWEEN ? AND ? GROUP BY substr(invoice_date,1,7)",
                (first_month, last_month),
            ).fetchall()
            for row in rows:
                month = str(row["month"] or "")
                if month in values:
                    values[month]["collected_vnd"] = int(row["amount"] or 0)

        target_columns = self._columns("generated_screen_records")
        if {"route", "data_json", "deleted_at"}.issubset(target_columns):
            rows = self.db.execute(
                "SELECT data_json FROM generated_screen_records "
                "WHERE route='/crm/target/index' AND deleted_at IS NULL ORDER BY id"
            ).fetchall()
            for row in rows:
                try:
                    target = json.loads(row[0] or "{}")
                except (TypeError, ValueError, json.JSONDecodeError):
                    continue
                if not isinstance(target, dict):
                    continue
                scope = str(target.get("scope") or "").strip().casefold()
                if scope and scope not in {"center", "centre", "toàn trung tâm", "toan trung tam", "trung tâm", "trung tam"}:
                    continue
                period = self._month_key(target.get("thoi_gian") or target.get("month") or target.get("period"))
                if period not in values:
                    continue
                raw_amount = target.get("doanh_thu")
                if raw_amount in (None, ""):
                    raw_amount = target.get("revenue_target_vnd", target.get("revenue_target"))
                try:
                    amount = Decimal(str(raw_amount or "0").replace(",", "").replace(" VND", "").strip())
                except (InvalidOperation, ValueError):
                    continue
                if amount < 0 or amount != amount.quantize(Decimal("1")):
                    continue
                values[period]["target_vnd"] += int(amount)

        return list(values.values())

    def _today_contract_summary(self, today: date) -> tuple[int, int]:
        columns = self._columns("finance_contracts")
        if not {"created_date", "total_amount"}.issubset(columns):
            return 0, 0
        excluded_status = self._excluded_status_sql(columns)
        row = self.db.execute(
            "SELECT COUNT(*), COALESCE(SUM(total_amount),0) FROM finance_contracts "
            "WHERE substr(created_date,1,10)=?" + excluded_status,
            (today.isoformat(),),
        ).fetchone()
        return int(row[0] or 0), int(row[1] or 0)

    def _today_bill_count(self, today: date) -> int:
        columns = self._columns("finance_bills")
        if "invoice_date" in columns:
            date_expr = "substr(COALESCE(NULLIF(invoice_date,''),created_at),1,10)" if "created_at" in columns else "substr(invoice_date,1,10)"
        elif "created_at" in columns:
            date_expr = "substr(created_at,1,10)"
        else:
            return 0
        return int(self.db.execute(
            f"SELECT COUNT(*) FROM finance_bills WHERE {date_expr}=?", (today.isoformat(),)
        ).fetchone()[0])

    def _active_promotions(self, as_of: date) -> list[dict[str, str]]:
        if not self._table_exists("generated_screen_records"):
            return []
        rows = self.db.execute(
            "SELECT data_json FROM generated_screen_records "
            "WHERE route='/crm/discount' AND deleted_at IS NULL ORDER BY id"
        ).fetchall()
        active: list[dict[str, str]] = []
        for row in rows:
            try:
                value = json.loads(row[0])
            except (TypeError, ValueError, json.JSONDecodeError):
                continue
            if not isinstance(value, dict):
                continue
            status = str(value.get("status") or "").strip().casefold()
            if status not in {"hoạt động", "đang hoạt động", "active"}:
                continue
            start = self._date_value(value.get("start_date"))
            end = self._date_value(value.get("end_date"))
            if start is None or start > as_of or (end is not None and end < as_of):
                continue
            name = str(value.get("name") or value.get("discount_name") or "").strip()
            if name:
                active.append({"name": name, "end_date": end.isoformat() if end else ""})
        return active

    def summary(self, *, role: str = "ADMIN") -> dict[str, Any]:
        self._check(role)
        # Dashboard date buckets must follow the center's Vietnam calendar,
        # independent of the host process timezone (often UTC in production).
        today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
        contract_count, contract_amount = self._today_contract_summary(today)
        bill_count = self._today_bill_count(today)
        promotions = self._active_promotions(today)
        has_records = any((self._count("finance_contracts"), self._count("finance_bills"), promotions))
        return {
            "route": ROUTE,
            "source": "local-sqlite",
            "today_contract_count": contract_count,
            "today_contract_amount_vnd": contract_amount,
            "today_bill_count": bill_count,
            "monthly_chart": self._monthly_chart(today),
            "active_promotions": promotions,
            "active_promotion_count": len(promotions),
            "data_status": "OBSERVED" if has_records else "NO_DATA",
        }


def route_contract() -> dict[str, Any]:
    return {
        "route": ROUTE,
        "headings": (
            "Hợp đồng - Hóa đơn phát sinh hôm nay", "Hợp đồng", "Tiền hợp đồng", "Hóa đơn",
            "Quản lý kho ( vật phẩm )", "Thu - Nợ", "Các chương trình ưu đãi đang chạy",
        ),
        "read_roles": sorted(READ_ROLES),
        "metrics": (
            "today_contract_count", "today_contract_amount_vnd", "today_bill_count",
            "monthly_chart", "active_promotions", "active_promotion_count",
        ),
    }


def register(app_or_router: Any = None, service: Any = None) -> dict[str, Any]:
    target = service if service is not None else app_or_router
    _attach_store(target, "finance_dashboard_store", FinanceDashboard)
    return _register_metadata(app_or_router, service, name="finance_dashboard", routes=(ROUTE,), schema="finance_dashboard_projection")


__all__ = ["FinanceDashboard", "ROUTE", "READ_ROLES", "route_contract", "register"]
