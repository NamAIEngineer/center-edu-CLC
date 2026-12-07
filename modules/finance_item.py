"""Persistent local contract for the Finance / Vật phẩm screen.

The application registry can mount these helpers against its SQLite connection.
This module intentionally has no Flask imports or global database ownership.
"""
from __future__ import annotations

import csv
import hashlib
import io
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Iterable, Mapping

from modules.finance import _register_metadata

ROUTE = "/finance/item"
ENTITY = "finance_items"
TABS = ("Danh mục vật phẩm", "Vật phẩm", "Phiếu nhập kho", "Phiếu xuất kho")
COLUMNS = (
    "No.", "Mã vật phẩm", "Danh mục", "Tên vật phẩm", "Khóa học áp dụng",
    "Đơn vị tính", "Trung tâm áp dụng", "Số lượng còn", "Giá bán",
    "Điều chỉnh giá", "Trạng thái", "Công cụ",
)
STATUS_LABELS = {"Hoạt động": "Hoạt động", "Tạm khóa": "Tạm khóa"}
FILTERS = (
    {"name": "q", "kind": "text", "placeholder": "Tìm trong bảng..."},
    {"name": "status", "kind": "select", "placeholder": "Chọn trạng thái",
     "options": ("Hoạt động", "Tạm khóa")},
    {"name": "page_size", "kind": "page_size", "options": (5, 10, 25, 50)},
)
RBAC = {
    "ADMIN": frozenset(("read", "create", "update", "delete", "export")),
    "STAFF": frozenset(("read", "create", "update", "export")),
    "TEACHER": frozenset(("read",)),
    "STUDENT": frozenset(),
}
SCHEMA = """
CREATE TABLE IF NOT EXISTS finance_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 code TEXT NOT NULL UNIQUE,
 category TEXT NOT NULL DEFAULT '',
 fullname TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 image_logo TEXT NOT NULL DEFAULT '',
 unit TEXT NOT NULL DEFAULT 'cái',
 course_ids TEXT NOT NULL DEFAULT '',
 branch TEXT NOT NULL DEFAULT '',
 quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
 sale_price INTEGER NOT NULL DEFAULT 0 CHECK(sale_price >= 0),
 price_adjustment INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'Hoạt động' CHECK(status IN ('Hoạt động','Tạm khóa')),
 start_date TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_finance_items_status ON finance_items(status);
CREATE INDEX IF NOT EXISTS idx_finance_items_code ON finance_items(code);

-- Keep categories as managed records while retaining the item's denormalized
-- label for existing exports and reports.
CREATE TABLE IF NOT EXISTS finance_item_categories (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 code TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 branch TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(branch, name)
);
CREATE INDEX IF NOT EXISTS idx_finance_item_categories_name ON finance_item_categories(name);

-- Phiếu nhập kho: each row increases the linked item's on-hand quantity by
-- `quantity` atomically with its own insert (see create_inbound below).
CREATE TABLE IF NOT EXISTS finance_item_inbounds (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 code TEXT NOT NULL UNIQUE,
 branch TEXT NOT NULL DEFAULT '',
 voucher_date TEXT NOT NULL,
 reason TEXT NOT NULL DEFAULT '',
 item_id INTEGER NOT NULL REFERENCES finance_items(id) ON DELETE CASCADE,
 item_name TEXT NOT NULL DEFAULT '',
 quantity INTEGER NOT NULL CHECK(quantity > 0),
 unit_price INTEGER NOT NULL DEFAULT 0 CHECK(unit_price >= 0),
 created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL,
 deleted_at TEXT,
 deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_finance_item_inbounds_item ON finance_item_inbounds(item_id);
"""


def can(role: str, action: str) -> bool:
    return action in RBAC.get(str(role or "").upper(), frozenset())


def ensure_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    columns = {row[1] for row in conn.execute("PRAGMA table_info(finance_items)")}
    if "image_logo" not in columns:
        conn.execute("ALTER TABLE finance_items ADD COLUMN image_logo TEXT NOT NULL DEFAULT ''")
    if "category_id" not in columns:
        conn.execute(
            "ALTER TABLE finance_items ADD COLUMN category_id INTEGER "
            "REFERENCES finance_item_categories(id) ON DELETE RESTRICT"
        )
    inbound_columns = {row[1] for row in conn.execute("PRAGMA table_info(finance_item_inbounds)")}
    if "deleted_at" not in inbound_columns:
        conn.execute("ALTER TABLE finance_item_inbounds ADD COLUMN deleted_at TEXT")
    if "deleted_by" not in inbound_columns:
        conn.execute("ALTER TABLE finance_item_inbounds ADD COLUMN deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_finance_item_inbounds_deleted ON finance_item_inbounds(deleted_at, voucher_date)")
    # Existing installations only stored the visible category text. Convert
    # each existing (center, name) pair into a managed row and link it without
    # changing the legacy label or any inventory values.
    for item in conn.execute(
        "SELECT id, category, branch FROM finance_items "
        "WHERE category_id IS NULL AND TRIM(category) <> ''"
    ).fetchall():
        name, branch = str(item[1] or "").strip(), str(item[2] or "").strip()
        category = conn.execute(
            "SELECT id FROM finance_item_categories WHERE branch=? AND name=?",
            (branch, name),
        ).fetchone()
        if category is None:
            digest = hashlib.sha256(f"{branch}\0{name}".encode("utf-8")).hexdigest()[:10].upper()
            now = _now()
            conn.execute(
                "INSERT OR IGNORE INTO finance_item_categories "
                "(code,name,branch,description,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                (f"CT-LEGACY-{digest}", name, branch, "", now, now),
            )
            category = conn.execute(
                "SELECT id FROM finance_item_categories WHERE branch=? AND name=?",
                (branch, name),
            ).fetchone()
        if category is not None:
            conn.execute("UPDATE finance_items SET category_id=? WHERE id=?", (category[0], item[0]))
    conn.commit()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate(payload: Mapping[str, Any]) -> dict[str, str]:
    errors: dict[str, str] = {}
    for key, label in (("code", "Mã vật phẩm"), ("fullname", "Tên vật phẩm")):
        if not str(payload.get(key, "")).strip(): errors[key] = f"{label} là bắt buộc"
    if str(payload.get("status", "Hoạt động")) not in ("Hoạt động", "Tạm khóa"):
        errors["status"] = "Trạng thái không hợp lệ"
    image = str(payload.get("image_logo", "") or "")
    # The shared JSON body reader caps requests at 1 MB; keep encoded image
    # below that boundary, with room for the other form fields and JSON syntax.
    if image and (len(image) > 800_000 or not image.startswith(("data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"))):
        errors["image_logo"] = "Ảnh không hợp lệ hoặc vượt quá giới hạn tải lên"
    try:
        if int(payload.get("quantity", 0)) < 0: errors["quantity"] = "Số lượng không âm"
        if int(payload.get("sale_price", 0)) < 0: errors["sale_price"] = "Giá bán không âm"
    except (TypeError, ValueError):
        errors["quantity"] = "Số lượng và giá bán phải là số"
    return errors


def seed(conn: sqlite3.Connection, count: int = 10) -> int:
    """Idempotently seed synthetic inventory rows for a local demo database."""
    ensure_schema(conn)
    existing = conn.execute("SELECT COUNT(*) FROM finance_items").fetchone()[0]
    added = 0
    for i in range(existing + 1, max(count, existing) + 1):
        conn.execute(
            "INSERT OR IGNORE INTO finance_items "
            "(code,category,fullname,description,unit,course_ids,branch,quantity,sale_price,price_adjustment,status,start_date,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (f"IT-DEMO-{i:03d}", "Học liệu" if i % 2 else "Thiết bị",
             f"Vật phẩm demo {i}", "Dữ liệu tổng hợp cho môi trường demo", "cái",
             "", "Trung tâm Demo", 5 + i, 50000 * i, 0,
             "Hoạt động" if i % 5 else "Tạm khóa", "2026-11-01", _now(), _now()),
        )
        added += 1
    conn.commit()
    return added


def list_items(conn: sqlite3.Connection, filters: Mapping[str, Any] | None = None) -> list[dict[str, Any]]:
    filters = filters or {}
    clauses, values = [], []
    q = str(filters.get("q", "")).strip()
    if q:
        clauses.append("(code LIKE ? OR fullname LIKE ? OR category LIKE ? OR description LIKE ?)")
        values.extend([f"%{q}%"] * 4)
    if str(filters.get("status", "")).strip():
        clauses.append("status = ?"); values.append(str(filters["status"]))
    where = " WHERE " + " AND ".join(clauses) if clauses else ""
    rows = conn.execute(f"SELECT * FROM finance_items{where} ORDER BY id DESC", values).fetchall()
    return [dict(row) for row in rows]


def list_categories(conn: sqlite3.Connection, filters: Mapping[str, Any] | None = None) -> list[dict[str, Any]]:
    filters = filters or {}
    clauses, values = [], []
    query = str(filters.get("q", "")).strip()
    if query:
        clauses.append("(code LIKE ? OR name LIKE ? OR branch LIKE ? OR description LIKE ?)")
        values.extend([f"%{query}%"] * 4)
    where = " WHERE " + " AND ".join(clauses) if clauses else ""
    rows = conn.execute(
        f"SELECT * FROM finance_item_categories{where} ORDER BY name COLLATE NOCASE, branch COLLATE NOCASE, id",
        values,
    ).fetchall()
    return [dict(row) for row in rows]


def _category_values(payload: Mapping[str, Any], *, code_required: bool = False) -> tuple[str, str, str, str]:
    code = str(payload.get("code", "") or "").strip()
    name = str(payload.get("name", "") or "").strip()
    branch = str(payload.get("branch", "") or "").strip()
    description = str(payload.get("description", "") or "").strip()
    if code_required and not code:
        raise ValueError("Mã danh mục là bắt buộc")
    if not name:
        raise ValueError("Tên danh mục là bắt buộc")
    if not branch:
        raise ValueError("Trung tâm áp dụng là bắt buộc")
    if len(code) > 40 or len(name) > 120 or len(branch) > 240 or len(description) > 1000:
        raise ValueError("Thông tin danh mục vượt quá độ dài cho phép")
    return code, name, branch, description


def create_category(conn: sqlite3.Connection, payload: Mapping[str, Any], role: str = "ADMIN") -> int:
    if not can(role, "create"):
        raise PermissionError("FORBIDDEN")
    code, name, branch, description = _category_values(payload)
    code = code or f"CT-{uuid.uuid4().hex[:8].upper()}"
    now = _now()
    cur = conn.execute(
        "INSERT INTO finance_item_categories(code,name,branch,description,created_at,updated_at) "
        "VALUES(?,?,?,?,?,?)",
        (code, name, branch, description, now, now),
    )
    conn.commit()
    return int(cur.lastrowid)


def update_category(conn: sqlite3.Connection, category_id: int, payload: Mapping[str, Any], role: str = "ADMIN") -> None:
    if not can(role, "update"):
        raise PermissionError("FORBIDDEN")
    current = conn.execute("SELECT * FROM finance_item_categories WHERE id=?", (int(category_id),)).fetchone()
    if current is None:
        raise KeyError("Danh mục không tồn tại")
    code, name, branch, description = _category_values(payload, code_required=True)
    in_use = conn.execute(
        "SELECT 1 FROM finance_items WHERE category_id=? LIMIT 1", (int(category_id),)
    ).fetchone() is not None
    if in_use and branch != str(current["branch"]):
        raise ValueError("Không thể đổi trung tâm của danh mục đang được vật phẩm sử dụng")
    conn.execute(
        "UPDATE finance_item_categories SET code=?,name=?,branch=?,description=?,updated_at=? WHERE id=?",
        (code, name, branch, description, _now(), int(category_id)),
    )
    if name != str(current["name"]):
        conn.execute("UPDATE finance_items SET category=? WHERE category_id=?", (name, int(category_id)))
    conn.commit()


class CategoryInUseError(ValueError):
    """The category is linked to one or more inventory items."""


def delete_category(conn: sqlite3.Connection, category_id: int, role: str = "ADMIN") -> None:
    if not can(role, "delete"):
        raise PermissionError("FORBIDDEN")
    category_id = int(category_id)
    if conn.execute("SELECT 1 FROM finance_item_categories WHERE id=?", (category_id,)).fetchone() is None:
        raise KeyError("Danh mục không tồn tại")
    if conn.execute("SELECT 1 FROM finance_items WHERE category_id=? LIMIT 1", (category_id,)).fetchone():
        raise CategoryInUseError("Danh mục đang được vật phẩm sử dụng; hãy chuyển vật phẩm sang danh mục khác trước khi xóa")
    conn.execute("DELETE FROM finance_item_categories WHERE id=?", (category_id,))
    conn.commit()


def _resolve_item_category(conn: sqlite3.Connection, payload: Mapping[str, Any]) -> tuple[int | None, str]:
    raw_id = payload.get("category_id")
    branch = str(payload.get("branch", "") or "").strip()
    if raw_id not in (None, ""):
        try:
            category_id = int(raw_id)
        except (TypeError, ValueError) as exc:
            raise ValueError({"category_id": "Danh mục không hợp lệ"}) from exc
        category = conn.execute("SELECT id,name FROM finance_item_categories WHERE id=?", (category_id,)).fetchone()
        if category is None:
            raise ValueError({"category_id": "Danh mục không còn tồn tại. Hãy tải lại danh sách."})
        return int(category[0]), str(category[1])
    name = str(payload.get("category", "") or "").strip()
    if not name:
        return None, ""
    category = conn.execute(
        "SELECT id FROM finance_item_categories WHERE branch=? AND name=?", (branch, name)
    ).fetchone()
    return (int(category[0]) if category else None), name


def create_item(conn: sqlite3.Connection, payload: Mapping[str, Any], role: str = "ADMIN") -> int:
    if not can(role, "create"): raise PermissionError("FORBIDDEN")
    data = dict(payload)
    data["unit"] = str(data.get("unit", "") or "cái").strip() or "cái"
    category_id, category_name = _resolve_item_category(conn, data)
    data["category_id"], data["category"] = category_id, category_name
    errors = validate(data)
    if errors: raise ValueError(errors)
    now = _now()
    cur = conn.execute(
        "INSERT INTO finance_items (code,category,category_id,fullname,description,image_logo,unit,course_ids,branch,quantity,sale_price,price_adjustment,status,start_date,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        tuple(data.get(k, "") for k in ("code", "category")) + (data.get("category_id"),)
        + tuple(data.get(k, "") for k in ("fullname", "description", "image_logo", "unit", "course_ids", "branch"))
        + (int(data.get("quantity", 0)), int(data.get("sale_price", 0)), int(data.get("price_adjustment", 0)), data.get("status", "Hoạt động"), data.get("start_date", ""), now, now),
    )
    conn.commit(); return int(cur.lastrowid)


def update_item(conn: sqlite3.Connection, item_id: int, payload: Mapping[str, Any], role: str = "ADMIN") -> None:
    if not can(role, "update"): raise PermissionError("FORBIDDEN")
    if conn.execute("SELECT 1 FROM finance_items WHERE id=?", (int(item_id),)).fetchone() is None:
        raise KeyError("Vật phẩm không tồn tại")
    data = dict(payload)
    data["unit"] = str(data.get("unit", "") or "cái").strip() or "cái"
    category_id, category_name = _resolve_item_category(conn, data)
    data["category_id"], data["category"] = category_id, category_name
    errors = validate(data)
    if errors: raise ValueError(errors)
    fields = ("code", "category", "category_id", "fullname", "description", "image_logo", "unit", "course_ids", "branch", "quantity", "sale_price", "price_adjustment", "status", "start_date")
    conn.execute("UPDATE finance_items SET " + ",".join(f"{k}=?" for k in fields) + ",updated_at=? WHERE id=?", tuple(data.get(k, "") for k in fields) + (_now(), item_id))
    conn.commit()


def validate_export(payload: Mapping[str, Any]) -> dict[str, str]:
    errors: dict[str, str] = {}
    if not str(payload.get("export_date", "")).strip():
        errors["export_date"] = "Ngày xuất là bắt buộc"
    try:
        if int(payload.get("item_id", 0)) <= 0:
            errors["item_id"] = "Vật phẩm là bắt buộc"
    except (TypeError, ValueError):
        errors["item_id"] = "Vật phẩm không hợp lệ"
    try:
        if int(payload.get("quantity", 0)) <= 0:
            errors["quantity"] = "Số lượng phải lớn hơn 0"
    except (TypeError, ValueError):
        errors["quantity"] = "Số lượng phải là số"
    try:
        if float(payload.get("unit_price", 0)) < 0:
            errors["unit_price"] = "Đơn giá không âm"
    except (TypeError, ValueError):
        errors["unit_price"] = "Đơn giá phải là số"
    try:
        if float(payload.get("discount", 0)) < 0:
            errors["discount"] = "Giảm giá không âm"
    except (TypeError, ValueError):
        errors["discount"] = "Giảm giá phải là số"
    return errors


def list_exports(conn: sqlite3.Connection, filters: Mapping[str, Any] | None = None) -> list[dict[str, Any]]:
    filters = filters or {}
    clauses, values = ["deleted_at IS NULL"], []
    item_id = str(filters.get("item_id", "")).strip()
    if item_id:
        clauses.append("item_id = ?"); values.append(int(item_id))
    query = str(filters.get("q", "")).strip()
    if query:
        clauses.append("(export_code LIKE ? OR customer_name LIKE ? OR invoice_code LIKE ? OR reason LIKE ? OR item_name LIKE ?)")
        values.extend([f"%{query}%"] * 5)
    customer_name = str(filters.get("customer_name", "")).strip()
    if customer_name:
        clauses.append("customer_name LIKE ?"); values.append(f"%{customer_name}%")
    status = str(filters.get("status", "")).strip()
    if status:
        clauses.append("status = ?"); values.append(status)
    reason = str(filters.get("reason", "")).strip()
    if reason:
        clauses.append("reason = ?"); values.append(reason)
    date_from = str(filters.get("date_from", "")).strip()
    if date_from:
        clauses.append("date(export_date) >= date(?)"); values.append(date_from)
    date_to = str(filters.get("date_to", "")).strip()
    if date_to:
        clauses.append("date(export_date) <= date(?)"); values.append(date_to)
    date = str(filters.get("date", "")).strip()
    if date:
        clauses.append("date(export_date) = date(?)"); values.append(date)
    where = " WHERE " + " AND ".join(clauses)
    rows = conn.execute(f"SELECT * FROM finance_item_exports{where} ORDER BY id DESC", values).fetchall()
    return [dict(row) for row in rows]


def create_export(conn: sqlite3.Connection, payload: Mapping[str, Any], role: str = "ADMIN", actor_id: int | None = None, actor_name: str = "") -> int:
    """Record a Phiếu xuất kho and atomically decrease the item's on-hand quantity.

    Does not implement "Điều chuyển" (inter-branch transfer); that moves stock
    between two branches rather than out of the center entirely and needs a
    separate, deliberately scoped feature.
    """
    if not can(role, "create"):
        raise PermissionError("FORBIDDEN")
    errors = validate_export(payload)
    if errors:
        raise ValueError(errors)
    item_id = int(payload["item_id"])
    item = conn.execute("SELECT id, fullname, quantity FROM finance_items WHERE id=?", (item_id,)).fetchone()
    if item is None:
        raise KeyError("Vật phẩm không tồn tại")
    quantity = int(payload["quantity"])
    if quantity > int(item["quantity"]):
        raise ValueError({"quantity": "Số lượng xuất vượt quá tồn kho hiện có"})
    unit_price = float(payload.get("unit_price", 0))
    discount = float(payload.get("discount", 0))
    total_amount = max(0.0, quantity * unit_price - discount)
    now = _now()
    code = str(payload.get("code") or "").strip()
    if not code:
        next_seq = conn.execute("SELECT COUNT(*) FROM finance_item_exports").fetchone()[0] + 1
        code = f"PXK-{next_seq:06d}"
    cur = conn.execute(
        "INSERT INTO finance_item_exports "
        "(export_code,branch,export_date,staff_name,customer_name,invoice_code,reason,item_id,item_name,quantity,total_quantity,unit_price,discount,total_amount,status,created_by) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (code, str(payload.get("branch", "")), str(payload["export_date"]), actor_name,
         str(payload.get("customer_name", "")), str(payload.get("invoice_code", "")), str(payload.get("reason", "")),
         item_id, item["fullname"], quantity, quantity, unit_price, discount, total_amount, "Đã xuất kho", actor_id),
    )
    conn.execute("UPDATE finance_items SET quantity = quantity - ?, updated_at = ? WHERE id = ?", (quantity, now, item_id))
    conn.commit()
    return int(cur.lastrowid)


def validate_inbound(payload: Mapping[str, Any]) -> dict[str, str]:
    errors: dict[str, str] = {}
    if not str(payload.get("voucher_date", "")).strip():
        errors["voucher_date"] = "Ngày nhập là bắt buộc"
    try:
        if int(payload.get("item_id", 0)) <= 0:
            errors["item_id"] = "Vật phẩm là bắt buộc"
    except (TypeError, ValueError):
        errors["item_id"] = "Vật phẩm không hợp lệ"
    try:
        if int(payload.get("quantity", 0)) <= 0:
            errors["quantity"] = "Số lượng phải lớn hơn 0"
    except (TypeError, ValueError):
        errors["quantity"] = "Số lượng phải là số"
    try:
        if int(payload.get("unit_price", 0)) < 0:
            errors["unit_price"] = "Giá nhập không âm"
    except (TypeError, ValueError):
        errors["unit_price"] = "Giá nhập phải là số"
    return errors


def list_inbounds(conn: sqlite3.Connection, filters: Mapping[str, Any] | None = None) -> list[dict[str, Any]]:
    filters = filters or {}
    clauses, values = ["finance_item_inbounds.deleted_at IS NULL"], []
    item_id = str(filters.get("item_id", "")).strip()
    if item_id:
        clauses.append("finance_item_inbounds.item_id = ?"); values.append(int(item_id))
    query = str(filters.get("q", "")).strip()
    if query:
        clauses.append("(finance_item_inbounds.code LIKE ? OR finance_item_inbounds.reason LIKE ? OR finance_item_inbounds.item_name LIKE ? OR users.full_name LIKE ?)")
        values.extend([f"%{query}%"] * 4)
    creator_id = str(filters.get("creator_id", "")).strip()
    if creator_id:
        clauses.append("finance_item_inbounds.created_by = ?"); values.append(int(creator_id))
    reason = str(filters.get("reason", "")).strip()
    if reason:
        clauses.append("finance_item_inbounds.reason = ?"); values.append(reason)
    date_from = str(filters.get("date_from", "")).strip()
    if date_from:
        clauses.append("date(finance_item_inbounds.voucher_date) >= date(?)"); values.append(date_from)
    date_to = str(filters.get("date_to", "")).strip()
    if date_to:
        clauses.append("date(finance_item_inbounds.voucher_date) <= date(?)"); values.append(date_to)
    date = str(filters.get("date", "")).strip()
    if date:
        clauses.append("date(finance_item_inbounds.voucher_date) = date(?)"); values.append(date)
    where = " WHERE " + " AND ".join(clauses)
    rows = conn.execute(
        "SELECT finance_item_inbounds.*, users.full_name AS created_by_name "
        f"FROM finance_item_inbounds LEFT JOIN users ON users.id = finance_item_inbounds.created_by{where} "
        "ORDER BY finance_item_inbounds.id DESC",
        values,
    ).fetchall()
    return [dict(row) for row in rows]


def create_inbound(conn: sqlite3.Connection, payload: Mapping[str, Any], role: str = "ADMIN", actor_id: int | None = None) -> int:
    """Record a Phiếu nhập kho and atomically increase the item's on-hand quantity."""
    if not can(role, "create"):
        raise PermissionError("FORBIDDEN")
    errors = validate_inbound(payload)
    if errors:
        raise ValueError(errors)
    item_id = int(payload["item_id"])
    item = conn.execute("SELECT id, fullname FROM finance_items WHERE id=?", (item_id,)).fetchone()
    if item is None:
        raise KeyError("Vật phẩm không tồn tại")
    quantity = int(payload["quantity"])
    now = _now()
    code = str(payload.get("code") or "").strip()
    if not code:
        next_seq = conn.execute("SELECT COUNT(*) FROM finance_item_inbounds").fetchone()[0] + 1
        code = f"PNK-{next_seq:06d}"
    cur = conn.execute(
        "INSERT INTO finance_item_inbounds (code,branch,voucher_date,reason,item_id,item_name,quantity,unit_price,created_by,created_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        (code, str(payload.get("branch", "")), str(payload["voucher_date"]), str(payload.get("reason", "")),
         item_id, item["fullname"], quantity, int(payload.get("unit_price", 0)), actor_id, now),
    )
    conn.execute("UPDATE finance_items SET quantity = quantity + ?, updated_at = ? WHERE id = ?", (quantity, now, item_id))
    conn.commit()
    return int(cur.lastrowid)


class StockConflictError(RuntimeError):
    """A stock voucher cannot be changed without making on-hand quantity negative."""


def update_inbound(conn: sqlite3.Connection, inbound_id: int, payload: Mapping[str, Any], role: str = "ADMIN") -> dict[str, Any]:
    if not can(role, "update"):
        raise PermissionError("FORBIDDEN")
    inbound_id = int(inbound_id)
    conn.execute("BEGIN IMMEDIATE")
    try:
        current = conn.execute(
            "SELECT * FROM finance_item_inbounds WHERE id=? AND deleted_at IS NULL", (inbound_id,)
        ).fetchone()
        if current is None:
            raise KeyError("Phiếu nhập kho không tồn tại")
        clean = {
            "voucher_date": payload.get("voucher_date", current["voucher_date"]),
            "reason": payload.get("reason", current["reason"]),
            "item_id": current["item_id"],
            "quantity": payload.get("quantity", current["quantity"]),
            "unit_price": payload.get("unit_price", current["unit_price"]),
        }
        errors = validate_inbound(clean)
        if errors:
            raise ValueError(errors)
        quantity = int(clean["quantity"])
        delta = quantity - int(current["quantity"])
        item = conn.execute("SELECT quantity FROM finance_items WHERE id=?", (current["item_id"],)).fetchone()
        if item is None:
            raise KeyError("Vật phẩm của phiếu nhập kho không còn tồn tại")
        if delta < 0 and int(item["quantity"]) < -delta:
            raise StockConflictError("Không thể giảm số lượng nhập vì một phần hàng đã được xuất kho")
        now = _now()
        conn.execute(
            "UPDATE finance_items SET quantity=quantity+?,updated_at=? WHERE id=?",
            (delta, now, current["item_id"]),
        )
        conn.execute(
            "UPDATE finance_item_inbounds SET voucher_date=?,reason=?,quantity=?,unit_price=? WHERE id=? AND deleted_at IS NULL",
            (str(clean["voucher_date"]).strip(), str(clean["reason"] or "").strip(), quantity,
             int(clean["unit_price"]), inbound_id),
        )
        row = conn.execute("SELECT * FROM finance_item_inbounds WHERE id=?", (inbound_id,)).fetchone()
        conn.commit()
        return dict(row)
    except Exception:
        conn.rollback()
        raise


def delete_inbound(conn: sqlite3.Connection, inbound_id: int, role: str = "ADMIN", actor_id: int | None = None) -> dict[str, Any]:
    if not can(role, "delete"):
        raise PermissionError("FORBIDDEN")
    inbound_id = int(inbound_id)
    conn.execute("BEGIN IMMEDIATE")
    try:
        current = conn.execute(
            "SELECT * FROM finance_item_inbounds WHERE id=? AND deleted_at IS NULL", (inbound_id,)
        ).fetchone()
        if current is None:
            raise KeyError("Phiếu nhập kho không tồn tại")
        quantity = int(current["quantity"])
        item = conn.execute("SELECT quantity FROM finance_items WHERE id=?", (current["item_id"],)).fetchone()
        if item is None or int(item["quantity"]) < quantity:
            raise StockConflictError("Không thể xóa phiếu nhập vì hàng đã được xuất kho")
        now = _now()
        conn.execute(
            "UPDATE finance_items SET quantity=quantity-?,updated_at=? WHERE id=?",
            (quantity, now, current["item_id"]),
        )
        conn.execute(
            "UPDATE finance_item_inbounds SET deleted_at=?,deleted_by=? WHERE id=? AND deleted_at IS NULL",
            (now, actor_id, inbound_id),
        )
        conn.commit()
        return {"id": inbound_id, "deleted": True, "quantity_reversed": quantity}
    except Exception:
        conn.rollback()
        raise


def export_csv(rows: Iterable[Mapping[str, Any]]) -> str:
    out = io.StringIO(newline=""); writer = csv.writer(out); writer.writerow(COLUMNS)
    for no, row in enumerate(rows, 1):
        writer.writerow((no, row.get("code", ""), row.get("category", ""), row.get("fullname", ""), row.get("course_ids", ""), row.get("unit", ""), row.get("branch", ""), row.get("quantity", 0), row.get("sale_price", 0), row.get("price_adjustment", 0), row.get("status", ""), ""))
    return "\ufeff" + out.getvalue()


def route_contract() -> dict[str, Any]:
    return {
        "route": ROUTE, "entity": ENTITY, "tabs": TABS, "headers": COLUMNS,
        "filters": FILTERS, "rbac": {key: sorted(value) for key, value in RBAC.items()},
        "read_roles": sorted(role for role, actions in RBAC.items() if "read" in actions),
        "write_roles": sorted(role for role, actions in RBAC.items() if "create" in actions),
        "status_options": [("Hoạt động", "Hoạt động"), ("Tạm khóa", "Tạm khóa")],
        "page_sizes": (5, 10, 25, 50),
        "api_hooks": ("GET /api/finance/items", "POST /api/finance/items", "PATCH /api/finance/items/<id>", "GET /api/export/finance-items"),
        "category_api_hooks": ("GET /api/finance/item-categories", "POST /api/finance/item-categories", "PATCH /api/finance/item-categories/<id>", "DELETE /api/finance/item-categories/<id>"),
    }


CONTRACT = {"route": ROUTE, "entity": ENTITY, "tabs": TABS, "columns": COLUMNS, "filters": FILTERS, "schema": SCHEMA, "rbac": RBAC, "maturity": "SOURCE_PRESENT", "api_hooks": ("GET /api/finance/items", "POST /api/finance/items", "PATCH /api/finance/items/<id>", "GET /api/export/finance-items"), "category_api_hooks": ("GET /api/finance/item-categories", "POST /api/finance/item-categories", "PATCH /api/finance/item-categories/<id>", "DELETE /api/finance/item-categories/<id>")}


def register(app_or_router: Any = None, service: Any = None) -> dict[str, Any]:
    target = service if service is not None else app_or_router
    connection = getattr(target, "db", None)
    if connection is not None:
        ensure_schema(connection)
    return _register_metadata(app_or_router, service, name="finance_item", routes=(ROUTE,), schema=ENTITY)
