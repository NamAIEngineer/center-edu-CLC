#!/usr/bin/env python3
"""Center EDU independent rebuild.

Small production-shaped local service: persistent SQLite, cookie sessions,
password hashing, role checks, audit events, and JSON APIs.  The reference
application is not copied; this implementation uses an explicit domain model
that can be expanded when authenticated reference evidence becomes available.
"""

from __future__ import annotations

import argparse
import base64
import binascii
import csv
import datetime as dt
import getpass
import hashlib
import hmac
import importlib
import io
import logging
import math
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import threading
import time
import zipfile
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple
from urllib.parse import parse_qs, urlparse
from modules.html_sanitizer import sanitize_rich_text
from modules.course_lecture_import import LessonWorkbookError, parse_lesson_workbook

TRAINING_NATURAL_NAMES = (
    "Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy",
    "Võ Ngọc Mai", "Đặng Nhật Minh", "Bùi Thu Hà", "Phan Đức Anh",
    "Hoàng Yến Nhi", "Đỗ Quang Huy", "Nguyễn Thảo Vy", "Trần Gia Bảo",
    "Lê Minh Khang", "Phạm Ngọc Hân", "Vũ Minh Khôi", "Đinh Hà My",
)
TRAINING_ABSENCE_STATUSES = (
    "Chưa phê duyệt", "Đồng ý", "Từ chối", "Hủy", "Nhận thông tin",
)

def training_seed_value(route_name: str, key: str, row_number: int) -> Any:
    """Route-owned synthetic values shared by initial seed and backfill."""
    names = TRAINING_NATURAL_NAMES
    if route_name == "/training/absent-v2":
        if key in {"hoc_vien", "student_name", "student_id"}:
            return f"{names[(row_number - 1) % len(names)]}\nHV-EDU-{80 - row_number:03d} · {((row_number * 3) % 27) + 1:02d}/{((row_number * 5) % 12) + 1:02d}/20{10 + row_number % 8:02d}"
        if key in {"buoi_nghi", "session_name"}:
            day = ((row_number - 1) % 20) + 1
            weekday = ("Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật")[dt.date(2026, 11, day).weekday()]
            klass = ["Starters 1", "IELTS Target 6.5", "English Foundation", "Tiếng Anh giao tiếp"][(row_number - 1) % 4]
            return f"{klass}\n18:30-20:00 {day:02d}/11/2026 - {weekday}"
        if key in {"ly_do", "reason"}: return ["Sức khỏe", "Gia đình", "Lịch cá nhân", "Công việc"][(row_number - 1) % 4]
        if key in {"trang_thai", "status"}: return ["Chưa phê duyệt", "Đồng ý", "Từ chối", "Hủy", "Nhận thông tin"][(row_number - 1) % 5]
        if key in {"binh_luan", "comment"}: return ""
    if route_name == "/training/event":
        if key in {"luot_xem", "views", "view_count"}: return row_number * 7
        if key in {"noi_dung", "description", "content", "title"}:
            title = ["Workshop kỹ năng học tập", "Ngày hội trải nghiệm tiếng Anh", "Tọa đàm định hướng lộ trình"][(row_number - 1) % 3]
            return f"{title}\nTạo lúc {8 + row_number % 10:02d}:{(row_number * 7) % 60:02d} {((row_number - 1) % 20) + 1:02d} Tháng 11-2026 bởi Nguyễn Ngọc Mai"
        if key in {"a_xem_a_gui", "sent", "viewed_sent", "read_sent"}: return f"{(row_number % 8) + 2}/12"
        if key in {"trang_thai", "status"}: return "Đã gửi" if row_number % 2 == 0 else "Chưa gửi"
        if key in {"binh_luan", "comment", "cong_cu", "actions"}: return ""
    return None


def training_seed_extra(route_name: str, row_number: int) -> Dict[str, Any]:
    """Route-owned fields the observed table renders but the spec form omits."""
    if route_name == "/training/event" and row_number % 2 == 0:
        day = ((row_number - 1) % 20) + 1
        return {"hen_gui_luc": f"{9 + row_number % 9:02d}:{(row_number * 11) % 60:02d} {day:02d}/11/2026"}
    return {}


def generated_route_seed_value(route_name: str, key: str, row_number: int) -> Any:
    """Return domain-shaped values for routes whose screen specs lack fixtures.

    These values are local seed data only.  They replace the generic screen
    generator's ``<label> Demo NN`` markers while keeping the route's existing
    schema and row count unchanged.
    """
    k = str(key or "").lower()
    n = max(1, int(row_number))
    names = ("Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy")
    if route_name == "/training/announcement":
        if k in {"thong_bao", "title", "fullnames"}: return ("Lịch học tháng 11", "Thông báo nghỉ lễ", "Cập nhật tài liệu học tập")[ (n - 1) % 3 ]
        if "xem" in k or "gui" in k or k in {"sent", "viewed_sent"}: return f"{n + 8}/{n + 20}"
        if "trang_thai" in k or k == "status": return "Đã gửi" if n % 3 else "Đã lên lịch"
        if "tao" in k or "nguoi" in k or "creator" in k: return ("Nguyễn Thu Hà", "Trần Minh Anh")[n % 2]
        if "chi_nhanh" in k or "branch" in k: return "Trung tâm Cầu Giấy"
        if "binh_luan" in k or "comment" in k: return "Cho phép bình luận"
        if k in {"image", "file_paths"}: return "tai-lieu-thang-11.pdf" if k == "file_paths" else "Ảnh lịch học tháng 11"
        if k in {"important"}: return "Không"
        if k in {"send_noti"}: return "Gửi ngay"
        if k in {"range"}: return "Toàn trung tâm"
        if k in {"field_4"}: return "Tài liệu lịch học"
        if k in {"hanh_ong", "cong_cu", "actions"}: return "Xem chi tiết"
    elif route_name == "/training/post":
        if "lop" in k or "class" in k: return ("TA-NEN-TANG-01", "IELTS-MUC-TIEU-02")[n % 2]
        if "noi_dung" in k or "content" in k or "fullnames" in k: return ("Tài liệu ôn tập buổi 3", "Bài đọc hiểu tuần này", "Bài tập phát âm")[ (n - 1) % 3 ]
        if "nguoi_tao" in k or "creator" in k: return ("Trần Minh Anh", "Lê Quốc Bảo")[n % 2]
        if "ngay" in k or "date" in k or "time" in k: return f"2026-11-{(n % 20) + 1:02d}"
        if "trang_thai" in k or k == "status": return "Đã phê duyệt"
        if "chi_nhanh" in k or "branch" in k: return "Trung tâm Cầu Giấy"
        if "binh_luan" in k or "comment" in k: return "Cho phép bình luận"
        if k in {"image", "file_paths"}: return "tai-lieu-on-tap-thang-11.pdf" if k == "file_paths" else "Ảnh tài liệu học tập"
        if k.startswith("field_"): return "Tài liệu học tập"
        if k in {"hanh_ong", "cong_cu", "actions"}: return "Xem chi tiết"
    elif route_name == "/crm/event2/index":
        if k in {"image", "file_paths"}: return ""
        if "luot" in k or "count" in k: return n * 3
        if "noi_dung" in k or "description" in k or "title" in k or "fullname" in k: return ("Đăng ký tư vấn IELTS tháng 11", "Đăng ký lớp tiếng Anh nền tảng")[n % 2]
        if "trang_thai" in k or k == "status": return "Đang kích hoạt"
        if "toi" in k or "max" in k or "number" in k: return 30 + n * 5
        if "link" in k or "url" in k: return f"/dang-ky/tu-van-{n:02d}"
        if k == "code": return f"FORM-2026-{n:03d}"
    elif route_name == "/crm/discount":
        if "ma_uu" in k or k in {"code", "discount_code"}: return f"KM-2026-{n:03d}"
        if "ten_uu" in k or "name" in k or "discount_name" in k: return ("Ưu đãi tháng 11", "Ưu đãi học viên mới")[n % 2]
        if "bat_au" in k or "ngay" in k or "date" in k: return "01/11/2026 - 30/11/2026"
        if "noi_dung" in k or "content" in k: return "Giảm học phí khóa học tháng 11"
        if "ap_dung" in k or "apply" in k: return "Khóa học IELTS"
        if "trang_thai" in k or k.startswith("status"): return "Đang hoạt động"
        if "cong_cu" in k or "action" in k: return "Xem chi tiết"
    elif route_name == "/crm/packet":
        if "goi_hoc" in k or k in {"name", "fullname"}: return ("Gói IELTS Foundation 30 buổi", "Gói tiếng Anh nền tảng")[n % 2]
        if "khoa_hoc" in k or "course" in k: return ("IELTS Foundation", "Tiếng Anh nền tảng")[n % 2]
        if "ngay" in k or "date" in k: return "01/11/2026 - 30/11/2026"
        if "trang_thai" in k or k.startswith("status"): return "Hoạt động"
        if k in {"gia", "price", "price_vnd"}: return "15.000.000 VND"
        if "giam" in k or "discount" in k: return "1.500.000 VND"
        if "thuc_thu" in k or "net_price" in k or k == "net_price_vnd": return "13.500.000 VND"
        if "cong_cu" in k or "action" in k: return "Xem chi tiết"
    if route_name in {"/training/announcement", "/training/post", "/crm/event2/index", "/crm/discount", "/crm/packet"}:
        return ""
    return None

try:
    from screen_engine import load_specs
except ImportError:  # pragma: no cover - direct package invocation fallback
    load_specs = None  # type: ignore[assignment]

try:
    from modules.report_engine import load_report_engine
except ImportError:  # pragma: no cover - direct package invocation fallback
    load_report_engine = None  # type: ignore[assignment]

try:
    from modules.report_training import test_report_rows
    from modules.finance_report_adapter import FinanceReportProvider
    from modules.report_crm_center import CrmCenterReportAdapter, normalize_row as normalize_crm_report_row
    from modules.seed_quality import sanitize_payload as sanitize_customer_payload
except ImportError:  # pragma: no cover - direct package invocation fallback
    test_report_rows = None  # type: ignore[assignment]
    FinanceReportProvider = None  # type: ignore[assignment,misc]
    CrmCenterReportAdapter = None  # type: ignore[assignment,misc]
    normalize_crm_report_row = None  # type: ignore[assignment]
    sanitize_customer_payload = lambda value: value  # type: ignore[assignment]

try:
    from modules.finance import FinanceSpend
except ImportError:  # pragma: no cover - direct package invocation fallback
    FinanceSpend = None  # type: ignore[assignment,misc]

try:
    from modules.crm_next import AppointmentRepository
except ImportError:  # pragma: no cover - direct package invocation fallback
    AppointmentRepository = None  # type: ignore[assignment,misc]

try:
    from modules.crm_routes import CRMRoutesStore
except ImportError:  # pragma: no cover - direct package invocation fallback
    CRMRoutesStore = None  # type: ignore[assignment,misc]

try:
    from modules.finance_assessment import FinanceAssessment
except ImportError:  # pragma: no cover - direct package invocation fallback
    FinanceAssessment = None  # type: ignore[assignment,misc]

try:
    from modules.finance_reserve import FinanceReserve
except ImportError:  # pragma: no cover - direct package invocation fallback
    FinanceReserve = None  # type: ignore[assignment,misc]

try:
    from modules.finance_points import FinancePoints
except ImportError:  # pragma: no cover - direct package invocation fallback
    FinancePoints = None  # type: ignore[assignment,misc]

try:
    from modules.finance_item import ensure_schema as ensure_finance_item_schema, seed as seed_finance_items, list_items as list_finance_items, create_item as create_finance_item, update_item as update_finance_item, export_csv as export_finance_items, list_exports as list_finance_item_exports, create_export as create_finance_item_export, list_inbounds as list_finance_item_inbounds, create_inbound as create_finance_item_inbound, update_inbound as update_finance_item_inbound, delete_inbound as delete_finance_item_inbound, StockConflictError as FinanceItemStockConflictError, list_categories as list_finance_item_categories, create_category as create_finance_item_category, update_category as update_finance_item_category, delete_category as delete_finance_item_category, CategoryInUseError as FinanceItemCategoryInUseError
except ImportError:  # pragma: no cover - direct package invocation fallback
    ensure_finance_item_schema = seed_finance_items = list_finance_items = create_finance_item = update_finance_item = export_finance_items = list_finance_item_exports = create_finance_item_export = list_finance_item_inbounds = create_finance_item_inbound = update_finance_item_inbound = delete_finance_item_inbound = list_finance_item_categories = create_finance_item_category = update_finance_item_category = delete_finance_item_category = None  # type: ignore[assignment,misc]
    FinanceItemStockConflictError = RuntimeError  # type: ignore[assignment,misc]
    FinanceItemCategoryInUseError = ValueError  # type: ignore[assignment,misc]

try:
    from modules.finance_debit_item import DebitItemRepository
except ImportError:  # pragma: no cover - direct package invocation fallback
    DebitItemRepository = None  # type: ignore[assignment,misc]

try:
    from modules.finance_wallet import ensure_schema as ensure_finance_wallet_schema, seed as seed_finance_wallets, list_wallets, export_csv as export_finance_wallets, READ_ROLES as FINANCE_WALLET_READ_ROLES
except ImportError:  # pragma: no cover - direct package invocation fallback
    ensure_finance_wallet_schema = seed_finance_wallets = list_wallets = export_finance_wallets = None  # type: ignore[assignment,misc]
    FINANCE_WALLET_READ_ROLES = frozenset()

try:
    from modules.center_lane import (
        CONTRACTS as W6_CONTRACTS,
        ensure_schema as ensure_w6_schema,
        seed as seed_w6_route,
        list_records as list_w6_records,
        create_record as create_w6_record,
        update_record as update_w6_record,
        archive_record as archive_w6_record,
        export_csv as export_w6_csv,
        EXPORT_KEY_ALIASES as W6_EXPORT_KEY_ALIASES,
    )
except ImportError:  # pragma: no cover - direct package invocation fallback
    W6_CONTRACTS = {}
    W6_EXPORT_KEY_ALIASES = {}
    ensure_w6_schema = seed_w6_route = list_w6_records = create_w6_record = update_w6_record = archive_w6_record = export_w6_csv = None  # type: ignore[assignment,misc]

try:
    from modules.branch_manager import Actor as BranchActor, BranchManagerStore, ScopeDenied
except ImportError:  # pragma: no cover - direct package invocation fallback
    BranchActor = None  # type: ignore[assignment]
    BranchManagerStore = None  # type: ignore[assignment]
    class ScopeDenied(PermissionError):
        pass

try:
    from modules.permissions import STAFF_PERMISSION_GROUPS, route_allowed, sanitized_policy
except ImportError:  # pragma: no cover - packaging fallback
    STAFF_PERMISSION_GROUPS = frozenset()
    def route_allowed(role: str | None, route: str, groups: Sequence[str] = ()) -> bool:
        return str(role or '').upper() in {'ADMIN', 'STAFF'}

    def sanitized_policy(role: str | None, groups: Sequence[str] = ()) -> Dict[str, Any]:
        return {'allowed_routes': ['*'] if str(role or '').upper() in {'ADMIN', 'STAFF'} else [], 'allowed_actions': ['read']}


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
DEFAULT_DB = ROOT / "data" / "center-edu.sqlite3"
MODULE_LOG = logging.getLogger("center_edu.module_loader")
SESSION_TTL = int(os.environ.get("CENTER_EDU_SESSION_TTL", "28800"))
PBKDF2_ITERATIONS = 220_000

# Sale contract is a presentation projection of the finance contract domain.
# Keep the generic screen transport read-only for this route so it cannot
# create a second writable contract store.
GENERIC_SCREEN_WRITE_BLOCKED_ROUTES = frozenset({"/sale/contract"})

# The reference upload screen exposes these human-facing columns.  The
# private reference endpoint/format is still UNKNOWN, so this is an explicit
# local contract derived from the observed DOM.  ``No.`` is a display-only
# column and is intentionally not persisted.
STUDENT_IMPORT_FIELDS = (
    "student_code", "identifier", "full_name", "english_name", "email",
    "phone", "username", "sales_rep", "date_of_birth", "gender", "class_codes",
    "parent1_code", "parent1_name", "parent1_phone", "parent1_email",
    "parent1_username", "parent2_code", "parent2_name", "parent2_phone",
    "parent2_email", "parent2_username", "expected_start_date",
    "expected_sessions", "province", "ward", "address", "school",
    "class_name", "birth_place", "note",
)


def cookie_secure_enabled() -> bool:
    """Require HTTPS-only session cookies when the deployment terminates TLS."""
    return os.environ.get("CENTER_EDU_COOKIE_SECURE", "0").strip().lower() in {"1", "true", "yes", "on"}


SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN','STAFF','TEACHER','STUDENT','BRANCH_MANAGER')),
    phone TEXT NOT NULL DEFAULT '',
    date_of_birth TEXT,
    gender TEXT NOT NULL DEFAULT '',
    nationality TEXT NOT NULL DEFAULT '',
    account_code TEXT NOT NULL DEFAULT '',
    permissions_json TEXT NOT NULL DEFAULT '[]',
    department TEXT NOT NULL DEFAULT '',
    position TEXT NOT NULL DEFAULT '',
    english_name TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    skype TEXT NOT NULL DEFAULT '',
    facebook TEXT NOT NULL DEFAULT '',
    zalo TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    avatar_data TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    level TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    sessions_count INTEGER,
    hours REAL,
    fee_method TEXT NOT NULL DEFAULT '',
    fee REAL,
    daily_evaluation TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS course_syllabus_sessions (
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    session_number INTEGER NOT NULL CHECK (session_number >= 1),
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (course_id, session_number)
);

CREATE TABLE IF NOT EXISTS course_syllabus_documents (
    course_id INTEGER PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_bytes BLOB NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS course_lecture_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL,
    session_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    homework TEXT NOT NULL DEFAULT '',
    equipment TEXT NOT NULL DEFAULT '',
    attachment_name TEXT NOT NULL DEFAULT '',
    attachment_type TEXT NOT NULL DEFAULT '',
    attachment_data BLOB,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(course_id, session_number)
        REFERENCES course_syllabus_sessions(course_id, session_number) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_course_lecture_plans_course_session
    ON course_lecture_plans(course_id, session_number, id);

CREATE TABLE IF NOT EXISTS course_lecture_plan_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lecture_id INTEGER NOT NULL REFERENCES course_lecture_plans(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size > 0),
    file_data BLOB NOT NULL,
    is_legacy INTEGER NOT NULL DEFAULT 0 CHECK (is_legacy IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_course_lecture_plan_files_lecture
    ON course_lecture_plan_files(lecture_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_course_lecture_plan_files_legacy
    ON course_lecture_plan_files(lecture_id) WHERE is_legacy=1;

CREATE TABLE IF NOT EXISTS course_skills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    assessment_type TEXT NOT NULL CHECK (assessment_type IN ('NUMBER','PERCENT','CHAR','TEXT')),
    max_grade REAL,
    symbols_json TEXT NOT NULL DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(course_id,name)
);

CREATE TABLE IF NOT EXISTS course_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    schedule_type TEXT NOT NULL CHECK (schedule_type IN ('CURRICULUM','STUDENT_PROGRESS')),
    session_number INTEGER NOT NULL CHECK (session_number >= 1),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(course_id,name)
);

CREATE TABLE IF NOT EXISTS course_assignment_skills (
    assignment_id INTEGER NOT NULL REFERENCES course_assignments(id) ON DELETE CASCADE,
    skill_id INTEGER NOT NULL REFERENCES course_skills(id) ON DELETE CASCADE,
    PRIMARY KEY(assignment_id,skill_id)
);

CREATE TABLE IF NOT EXISTS report_export_settings (
    route TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
    updated_by INTEGER REFERENCES users(id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    room TEXT NOT NULL DEFAULT '',
    schedule TEXT NOT NULL DEFAULT '',
    start_date TEXT,
    end_date TEXT,
    sessions_count INTEGER,
    hours REAL,
    payment_method TEXT NOT NULL DEFAULT '',
    max_students INTEGER,
    max_students_per_session INTEGER,
    absence_max_sessions_class INTEGER,
    primary_manager TEXT NOT NULL DEFAULT '',
    secondary_manager TEXT NOT NULL DEFAULT '',
    daily_evaluation TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    vn_teacher_sessions INTEGER,
    foreign_teacher_sessions INTEGER,
    teacher_id INTEGER REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','OPEN','IN_PROGRESS','COMPLETED','CANCELLED')),
    status_apply_from TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1
);

-- Setup/classroom is an independent local contract derived from the
-- authenticated reference table headers.  It is deliberately separate from
-- classes.room: a room is a scheduling attribute, while this entity owns the
-- room catalogue and its availability state.
CREATE TABLE IF NOT EXISTS classrooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 0 CHECK (capacity >= 0),
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
    potential_customer_id INTEGER REFERENCES potential_customers(id) ON DELETE SET NULL,
    student_code TEXT NOT NULL UNIQUE,
    identifier TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL,
    english_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    sales_rep TEXT NOT NULL DEFAULT '',
    date_of_birth TEXT,
    gender TEXT NOT NULL DEFAULT '',
    class_codes TEXT NOT NULL DEFAULT '',
    parent1_code TEXT NOT NULL DEFAULT '',
    parent1_name TEXT NOT NULL DEFAULT '',
    parent1_phone TEXT NOT NULL DEFAULT '',
    parent1_email TEXT NOT NULL DEFAULT '',
    parent1_username TEXT NOT NULL DEFAULT '',
    parent2_code TEXT NOT NULL DEFAULT '',
    parent2_name TEXT NOT NULL DEFAULT '',
    parent2_phone TEXT NOT NULL DEFAULT '',
    parent2_email TEXT NOT NULL DEFAULT '',
    parent2_username TEXT NOT NULL DEFAULT '',
    expected_start_date TEXT,
    expected_sessions INTEGER,
    province TEXT NOT NULL DEFAULT '',
    ward TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    school TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    birth_place TEXT NOT NULL DEFAULT '',
    referral_source TEXT NOT NULL DEFAULT '',
    enrollment_year INTEGER,
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','PAUSED','GRADUATED','INACTIVE')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS app_registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
    invoice_id INTEGER REFERENCES finance_bills(id) ON DELETE SET NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    fee_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (fee_status IN ('PENDING','PARTIAL','PAID')),
    fee_amount INTEGER NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
    fee_due_date TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX IF NOT EXISTS app_registrations_student_active_idx
ON app_registrations(student_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'ENROLLED' CHECK (status IN ('ENROLLED','DROPPED','COMPLETED')),
    start_date TEXT,
    sessions_count INTEGER,
    schedule TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    enrolled_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    session_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT','LATE','EXCUSED')),
    departure_status TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (departure_status IN ('UNKNOWN','RETURNED')),
    departure_marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    departure_marked_at TEXT,
    homework_completion TEXT NOT NULL DEFAULT '' CHECK (homework_completion IN ('','NONE','PARTIAL','COMPLETE')),
    homework_status TEXT NOT NULL DEFAULT 'NOT_MARKED' CHECK (homework_status IN ('NOT_MARKED','NOT_DONE','PARTIAL','COMPLETED')),
    note TEXT NOT NULL DEFAULT '',
    marked_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_id, student_id, session_date)
);

CREATE TABLE IF NOT EXISTS timetable_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    session_number INTEGER,
    session_slot_id INTEGER REFERENCES session_slots(id) ON DELETE SET NULL,
    classroom_id INTEGER REFERENCES classrooms(id) ON DELETE RESTRICT,
    session_date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    room TEXT NOT NULL DEFAULT '',
    teacher_id INTEGER REFERENCES users(id),
    assistant_teacher_id INTEGER REFERENCES users(id),
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED','COMPLETED','CANCELLED')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_id, session_date, start_time)
);

CREATE TABLE IF NOT EXISTS timetable_session_teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES timetable_sessions(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    assignment_type TEXT NOT NULL CHECK (assignment_type IN ('PRIMARY','ASSISTANT')),
    position INTEGER NOT NULL DEFAULT 0,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(session_id, assignment_type, position)
);

CREATE INDEX IF NOT EXISTS timetable_session_teachers_teacher_idx
    ON timetable_session_teachers(teacher_id, session_id);

-- Ca học is a local contract derived from the observed setup/classroom tab.
-- The private reference schema remains UNKNOWN; this bounded entity stores
-- the observed time range and selected weekdays, plus internal stable keys for
-- timetable linkage.
CREATE TABLE IF NOT EXISTS session_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    day_of_weeks TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS evaluations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    session_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED')),
    score REAL,
    criteria_scores_json TEXT NOT NULL DEFAULT '{}',
    note TEXT NOT NULL DEFAULT '',
    marked_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_id, student_id, session_date)
);

CREATE TABLE IF NOT EXISTS evaluation_session_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    session_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    updated_by INTEGER NOT NULL REFERENCES users(id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(class_id, session_date)
);

CREATE TABLE IF NOT EXISTS tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    test_date TEXT NOT NULL,
    max_score REAL NOT NULL DEFAULT 10,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('DRAFT','OPEN','CLOSED')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS test_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_id INTEGER NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    score REAL,
    note TEXT NOT NULL DEFAULT '',
    marked_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(test_id, student_id)
);

CREATE TABLE IF NOT EXISTS homework (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('DRAFT','OPEN','CLOSED')),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Homework on the reference screen belongs to a scheduled class session and
-- has one submission per enrolled student. Keep this separate from the
-- course-level assignment catalogue above, which remains available to staff.
CREATE TABLE IF NOT EXISTS homework_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES timetable_sessions(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    answer TEXT NOT NULL DEFAULT '',
    submitted_at TEXT,
    score REAL CHECK(score IS NULL OR score >= 0),
    attachment_name TEXT NOT NULL DEFAULT '',
    attachment_type TEXT NOT NULL DEFAULT '',
    attachment_data BLOB,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(session_id, student_id)
);

CREATE TABLE IF NOT EXISTS homework_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES timetable_sessions(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_homework_comments_session_student
    ON homework_comments(session_id, student_id, id);

CREATE TABLE IF NOT EXISTS trial_registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    guardian_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    trial_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONFIRMED','CANCELLED')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS enrollment_confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    contract_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
    confirmed_by INTEGER REFERENCES users(id),
    confirmed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    parent_name TEXT NOT NULL DEFAULT '',
    test_date TEXT NOT NULL,
    score REAL,
    sales_owner TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'BOOKED' CHECK (status IN ('BOOKED','SCORED','CANCELLED')),
    confirmation_status TEXT NOT NULL DEFAULT '' CHECK (confirmation_status IN ('','CONFIRMED')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pending_enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    course_id INTEGER REFERENCES courses(id),
    preferred_day TEXT NOT NULL DEFAULT '',
    preferred_session TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING','ASSIGNED','CANCELLED')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Finance, survey and call-center surfaces are evidence-derived local
-- contracts.  The reference browser observation exposed headers/filters, but
-- private API schemas and mutation semantics remain UNKNOWN.  Keep these
-- entities isolated so an empty local table is truthful and cannot be read as
-- reference data.
CREATE TABLE IF NOT EXISTS finance_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_code TEXT NOT NULL UNIQUE,
    contract_code TEXT NOT NULL DEFAULT '',
    class_code TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    customer_name TEXT NOT NULL DEFAULT '',
    payment_amount REAL,
    sales_owner TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    center TEXT NOT NULL DEFAULT '',
    branch TEXT NOT NULL DEFAULT '',
    employee TEXT NOT NULL DEFAULT '',
    confirmation_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (confirmation_status IN ('PENDING','CONFIRMED','REJECTED')),
    payment_method TEXT NOT NULL DEFAULT '',
    customer_type TEXT CHECK (customer_type IN ('STUDENT','LEAD')),
    customer_id INTEGER,
    total_amount INTEGER,
    note TEXT NOT NULL DEFAULT '',
    invoice_date TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS finance_bill_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_id INTEGER NOT NULL REFERENCES finance_bills(id) ON DELETE CASCADE,
    catalog_item_id INTEGER REFERENCES finance_catalog_items(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    inventory_item_id INTEGER REFERENCES finance_items(id) ON DELETE SET NULL,
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    description TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
    amount INTEGER NOT NULL CHECK (amount >= 0),
    position INTEGER NOT NULL,
    UNIQUE(bill_id,position)
);
CREATE TABLE IF NOT EXISTS finance_bill_due_dates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_id INTEGER NOT NULL REFERENCES finance_bills(id) ON DELETE CASCADE,
    due_date TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    note TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL,
    UNIQUE(bill_id,position)
);
CREATE TABLE IF NOT EXISTS finance_bill_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_id INTEGER NOT NULL REFERENCES finance_bills(id) ON DELETE CASCADE,
    method TEXT NOT NULL CHECK (method IN ('wallet','cash','bank_transfer','vnpay','card','installment')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    UNIQUE(bill_id,method)
);

-- Finance contract is a first-class local domain entity.  It joins the
-- observed contract -> bill -> revenue workflow without pretending to know
-- the reference application's private API.  Bills keep their historical
-- contract_code; this table owns the durable contract record and balances.
CREATE TABLE IF NOT EXISTS finance_catalog_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_code TEXT NOT NULL UNIQUE,
    item_type TEXT NOT NULL CHECK (item_type IN ('COURSE','PACKET','PRODUCT','CHARGE')),
    name TEXT NOT NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    unit TEXT NOT NULL DEFAULT 'Gói',
    unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    sessions INTEGER,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_finance_catalog_active ON finance_catalog_items(status,item_type,name);
CREATE TABLE IF NOT EXISTS finance_contracts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_code TEXT NOT NULL UNIQUE,
    customer_type TEXT NOT NULL DEFAULT 'STUDENT' CHECK (customer_type IN ('LEAD','STUDENT')),
    account_id INTEGER,
    student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    item_id INTEGER REFERENCES finance_catalog_items(id) ON DELETE SET NULL,
    package_name TEXT NOT NULL DEFAULT '',
    created_date TEXT NOT NULL,
    expiry_date TEXT,
    payment_due_date TEXT,
    payment_due_amount REAL CHECK (payment_due_amount IS NULL OR payment_due_amount >= 0),
    payment_note TEXT NOT NULL DEFAULT '',
    discount_code TEXT NOT NULL DEFAULT '',
    discount_id INTEGER REFERENCES generated_screen_records(id) ON DELETE SET NULL,
    status_learning INTEGER CHECK (status_learning IS NULL OR status_learning BETWEEN 0 AND 7),
    direct_discount REAL NOT NULL DEFAULT 0 CHECK (direct_discount >= 0),
    total_amount REAL NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    debt_amount REAL NOT NULL DEFAULT 0 CHECK (debt_amount >= 0),
    sales_owner TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING','PARTIAL','PAID','OVERDUE')),
    contract_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (contract_status IN ('ACTIVE','EXPIRED','CANCELLED','COMPLETED','REFUNDED','TRANSFERRED')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_finance_contracts_student ON finance_contracts(student_id, id);
CREATE INDEX IF NOT EXISTS idx_finance_contracts_status ON finance_contracts(contract_status, payment_status, id);
CREATE TABLE IF NOT EXISTS finance_contract_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_id INTEGER NOT NULL REFERENCES finance_contracts(id) ON DELETE CASCADE,
    catalog_item_id INTEGER REFERENCES finance_catalog_items(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    item_type TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    course_name TEXT NOT NULL DEFAULT '',
    class_code TEXT NOT NULL DEFAULT '',
    class_name TEXT NOT NULL DEFAULT '',
    unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
    amount INTEGER NOT NULL CHECK (amount >= 0),
    position INTEGER NOT NULL,
    UNIQUE(contract_id,position)
);
CREATE INDEX IF NOT EXISTS idx_finance_contract_lines_contract ON finance_contract_lines(contract_id,position);
CREATE TABLE IF NOT EXISTS finance_contract_due_dates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_id INTEGER NOT NULL REFERENCES finance_contracts(id) ON DELETE CASCADE,
    due_date TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    note TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL,
    UNIQUE(contract_id,position)
);
CREATE INDEX IF NOT EXISTS idx_finance_contract_due_dates_contract ON finance_contract_due_dates(contract_id,position);
CREATE TABLE IF NOT EXISTS finance_contract_promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_id INTEGER NOT NULL REFERENCES finance_contracts(id) ON DELETE CASCADE,
    promotion_id INTEGER REFERENCES generated_screen_records(id) ON DELETE SET NULL,
    promotion_code TEXT NOT NULL DEFAULT '',
    promotion_name TEXT NOT NULL,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('VND','%')),
    discount_value REAL NOT NULL CHECK (discount_value >= 0),
    applied_discount INTEGER NOT NULL CHECK (applied_discount >= 0),
    gift_count INTEGER NOT NULL DEFAULT 0 CHECK (gift_count >= 0),
    gift_value INTEGER NOT NULL DEFAULT 0 CHECK (gift_value >= 0),
    apply_type TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL,
    UNIQUE(contract_id,position)
);
CREATE INDEX IF NOT EXISTS idx_finance_contract_promotions_contract ON finance_contract_promotions(contract_id,position);

-- Contract transfer ledger.  This local entity models the observed transfer
-- list without asserting the reference application's private mutation API.
CREATE TABLE IF NOT EXISTS finance_transfers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transfer_code TEXT NOT NULL UNIQUE,
    transfer_date TEXT NOT NULL,
    from_student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    to_student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    contract_id INTEGER REFERENCES finance_contracts(id) ON DELETE SET NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE SET NULL,
    amount_received REAL NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSED','CANCELLED')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_finance_transfers_date ON finance_transfers(transfer_date, id);
CREATE INDEX IF NOT EXISTS idx_finance_transfers_status ON finance_transfers(status, id);

-- Item export receipts (phiếu xuất kho vật phẩm). Soft-deleted rows feed the
-- observed "Thống kê danh sách phiếu xuất kho vật phẩm bị xóa" report; the
-- receipt keeps its original export status after deletion.
CREATE TABLE IF NOT EXISTS finance_item_exports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    export_code TEXT NOT NULL UNIQUE,
    branch TEXT NOT NULL DEFAULT '',
    export_date TEXT NOT NULL,
    staff_name TEXT NOT NULL DEFAULT '',
    customer_name TEXT NOT NULL DEFAULT '',
    invoice_code TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    item_id INTEGER REFERENCES finance_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    total_quantity INTEGER NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
    total_amount REAL NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    status TEXT NOT NULL DEFAULT 'Đã xuất kho',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,
    deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_finance_item_exports_deleted ON finance_item_exports(deleted_at, export_date);

-- Contract/bill deletion audit trail (feeds the observed "Thống kê danh
-- sách hợp đồng/hóa đơn bị xóa" report). Every row here is itself a deletion
-- event, unlike finance_item_exports which keeps undeleted receipts too.
CREATE TABLE IF NOT EXISTS finance_contract_bill_deletions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_code TEXT NOT NULL DEFAULT '',
    branch TEXT NOT NULL DEFAULT '',
    customer_name TEXT NOT NULL DEFAULT '',
    customer_code TEXT NOT NULL DEFAULT '',
    customer_date TEXT NOT NULL DEFAULT '',
    paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    due_amount REAL NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
    payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING','PARTIAL','PAID','OVERDUE')),
    contract_status TEXT NOT NULL DEFAULT 'CANCELLED' CHECK (contract_status IN ('ACTIVE','EXPIRED','CANCELLED','COMPLETED')),
    delete_note TEXT NOT NULL DEFAULT '',
    deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_finance_contract_bill_deletions_date ON finance_contract_bill_deletions(deleted_at, id);

CREATE TABLE IF NOT EXISTS finance_revenues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    price REAL,
    discount_type TEXT NOT NULL DEFAULT '',
    discount_value REAL,
    amount_due REAL,
    center TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS parents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL DEFAULT '',
    date_of_birth TEXT,
    gender TEXT NOT NULL DEFAULT '',
    image_data TEXT NOT NULL DEFAULT '',
    job TEXT NOT NULL DEFAULT '',
    organization TEXT NOT NULL DEFAULT '',
    position TEXT NOT NULL DEFAULT '',
    zalo TEXT NOT NULL DEFAULT '',
    facebook TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    student_ids_json TEXT NOT NULL DEFAULT '[]',
    source_type TEXT NOT NULL DEFAULT '',
    source_id TEXT NOT NULL DEFAULT '',
    branch_id INTEGER,
    relationship TEXT NOT NULL DEFAULT 'Phụ huynh',
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_parents_student ON parents(student_id, id);

-- Parent logins use their own identity table and keep sessions separate from
-- staff/student accounts.  Each request resolves the active parent record so
-- removing a child link or disabling a parent takes effect immediately.
CREATE TABLE IF NOT EXISTS parent_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_parent_sessions_parent ON parent_sessions(parent_id, expires_at);

CREATE TABLE IF NOT EXISTS surveys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    due_date TEXT,
    completed_count INTEGER NOT NULL DEFAULT 0,
    sent_count INTEGER NOT NULL DEFAULT 0,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','CLOSED')),
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS survey_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    survey_id INTEGER NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS survey_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id INTEGER NOT NULL REFERENCES survey_pages(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('INPUT','CHECKBOX','DROPDOWN','COMMENT','RATING','IMAGE')),
    label TEXT NOT NULL,
    options_json TEXT NOT NULL DEFAULT '[]',
    position INTEGER NOT NULL DEFAULT 0,
    required INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS survey_responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    survey_id INTEGER NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
    respondent_name TEXT NOT NULL DEFAULT '',
    respondent_role TEXT NOT NULL DEFAULT '',
    answers_json TEXT NOT NULL DEFAULT '{}',
    submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(survey_id, respondent_name, submitted_at)
);

CREATE TABLE IF NOT EXISTS call_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
    potential_customer_id INTEGER REFERENCES potential_customers(id) ON DELETE SET NULL,
    phone TEXT NOT NULL DEFAULT '',
    full_name TEXT NOT NULL DEFAULT '',
    party_role TEXT NOT NULL DEFAULT '',
    call_type TEXT NOT NULL DEFAULT '',
    staff_name TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '',
    duration_seconds INTEGER,
    recording_ref TEXT NOT NULL DEFAULT '',
    called_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CRM potential customers.  This is an independent rebuild contract based on
-- the authenticated reference surface (list/search/status/sale assignment,
-- detail and care history); it does not copy reference records.
CREATE TABLE IF NOT EXISTS potential_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_code TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    parent_name TEXT NOT NULL DEFAULT '',
    parent_phone TEXT NOT NULL DEFAULT '',
    parent_email TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','QUALIFIED','CONVERTED','LOST')),
    sale_owner TEXT NOT NULL DEFAULT '',
    sale_owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    sale_assistant TEXT NOT NULL DEFAULT '',
    interest TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    date_of_birth TEXT,
    branch TEXT NOT NULL DEFAULT '',
    tag TEXT NOT NULL DEFAULT '',
    care_course TEXT NOT NULL DEFAULT '',
    interested_course TEXT NOT NULL DEFAULT '',
    test_appointment TEXT,
    test_score REAL,
    trial_status TEXT NOT NULL DEFAULT '',
    care_progress TEXT NOT NULL DEFAULT '',
    last_contact_at TEXT,
    next_follow_up_at TEXT,
    branch_id INTEGER,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS potential_customer_followups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    potential_customer_id INTEGER NOT NULL REFERENCES potential_customers(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL CHECK (action_type IN ('CALL','MESSAGE','NOTE','APPOINTMENT')),
    outcome TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    next_follow_up_at TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity_action_id
    ON audit_events(entity, entity_id, action, id);

-- Class posts are durable class activity events.  The report must not infer
-- posts from a class roster: only rows written here count as published
-- activity.  This local table is intentionally independent from the observed
-- reference private API.
CREATE TABLE IF NOT EXISTS class_post_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED')),
    posted_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_class_post_events_class_date
    ON class_post_events(class_id, posted_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_class_post_events_status
    ON class_post_events(status, posted_at DESC);

-- Generic records back the configuration-driven screens whose private
-- reference API was not observable.  Values are local JSON contracts keyed
-- by the observed route; this table never imports reference sample rows.
CREATE TABLE IF NOT EXISTS generated_screen_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    route TEXT NOT NULL,
    data_json TEXT NOT NULL DEFAULT '{}',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ,deleted_at TEXT,
    version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_generated_screen_records_route
    ON generated_screen_records(route, id);

CREATE TABLE IF NOT EXISTS training_absence_comment_attachments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL REFERENCES generated_screen_records(id) ON DELETE CASCADE,
    audit_event_id INTEGER NOT NULL UNIQUE REFERENCES audit_events(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size BETWEEN 1 AND 5242880),
    file_data BLOB NOT NULL,
    uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_training_absence_attachments_record
    ON training_absence_comment_attachments(record_id, id);

CREATE TABLE IF NOT EXISTS registration_form_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    form_id INTEGER NOT NULL REFERENCES generated_screen_records(id),
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    course_id INTEGER NOT NULL REFERENCES courses(id),
    schedule TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL,
    potential_customer_id INTEGER REFERENCES potential_customers(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_registration_form_submissions_form
    ON registration_form_submissions(form_id, id);
"""


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, details: Optional[Mapping[str, Any]] = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = dict(details or {})


def _validation_text(exc: BaseException) -> str:
    """Render a ValueError's message, flattening a dict-of-field-errors payload."""
    arg = exc.args[0] if exc.args else exc
    if isinstance(arg, dict):
        return "; ".join(str(v) for v in arg.values())
    return str(exc)


def optimistic_token(payload: Mapping[str, Any]) -> tuple[Any, Any]:
    """Return the client supplied optimistic concurrency token."""
    return payload.get("version"), payload.get("updated_at")


def _full_body_without_token(payload: Mapping[str, Any], required_fields: Sequence[str]) -> bool:
    """Classify explicit/full-shape writes so they cannot silently overwrite.

    ``patch``/``partial`` is the compatibility escape hatch for narrow field
    merges. Full forms mark themselves ``full_body``; the server then requires
    a token without guessing from field counts.
    """
    if payload.get("patch") is True or payload.get("partial") is True:
        return False
    if payload.get("full_body") is True or payload.get("replace") is True:
        return True
    # Legacy narrow requests omit the marker and are treated as merge-safe
    # PATCH payloads.  Full forms must opt in explicitly so the server can
    # require a token without breaking older field-level integrations.
    return False


def check_optimistic_conflict(
    current: Mapping[str, Any],
    payload: Mapping[str, Any],
    *,
    required_fields: Sequence[str] = (),
) -> tuple[Any, Any]:
    """Validate a token and return it for an atomic compare-and-update.

    Full-body writes without a token are rejected with 428.  Tokenless narrow
    updates remain an explicit PATCH-style compatibility contract.  A token
    mismatch is checked before SQL and is checked again by the ``WHERE``
    predicate at the write boundary.
    """
    version, updated_at = optimistic_token(payload)
    if version is None and updated_at is None:
        if _full_body_without_token(payload, required_fields):
            raise AppError(
                428,
                "CONCURRENCY_TOKEN_REQUIRED",
                "Bản ghi đầy đủ phải gửi version hoặc updated_at. Hãy tải lại rồi lưu lại.",
                {"current": dict(current), "retry": "reload"},
            )
        return None, None
    current_version = current["version"] if "version" in current.keys() else None
    current_updated_at = current["updated_at"] if "updated_at" in current.keys() else None
    mismatch = (version is not None and str(version) != str(current_version)) or (
        updated_at is not None and str(updated_at) != str(current_updated_at)
    )
    if mismatch:
        raise AppError(
            409,
            "CONFLICT",
            "Bản ghi đã được thay đổi. Hãy tải lại rồi thử lại.",
            {"current": dict(current), "retry": "reload"},
        )
    return version, updated_at


def concurrency_conflict(current: Mapping[str, Any]) -> AppError:
    return AppError(
        409,
        "CONFLICT",
        "Bản ghi đã được thay đổi. Hãy tải lại rồi thử lại.",
        {"current": dict(current), "retry": "reload"},
    )


def require_delete_updated_at(current: Mapping[str, Any], expected_updated_at: Any) -> str:
    """Require the row version shown to the user before a destructive action."""
    token = str(expected_updated_at or "")
    if not token:
        raise AppError(
            428, "CONCURRENCY_TOKEN_REQUIRED",
            "Xóa bản ghi phải gửi updated_at. Hãy tải lại rồi thử lại.",
            {"retry": "reload"},
        )
    if token != str(current["updated_at"]):
        raise concurrency_conflict(current)
    return token


def now() -> int:
    return int(time.time())


def follow_up_datetime(value: Any, field: str = "next_follow_up_at") -> Optional[str]:
    """Validate the CRM follow-up datetime wire format.

    Follow-up values are persisted and later used for date filtering. Keep the
    protocol strict so malformed or ambiguous text cannot become a scheduled
    care appointment. Empty values intentionally clear the optional field.
    """
    if value in (None, ""):
        return None
    text = str(value).strip()
    if len(text) != 16 or text[10] != " ":
        raise AppError(400, "VALIDATION_ERROR", f"{field} must be YYYY-MM-DD HH:MM")
    try:
        dt.datetime.strptime(text, "%Y-%m-%d %H:%M")
    except (TypeError, ValueError) as exc:
        raise AppError(400, "VALIDATION_ERROR", f"{field} must be YYYY-MM-DD HH:MM") from exc
    return text


def password_hash(password: str, *, salt: Optional[bytes] = None) -> str:
    if not password or len(password) > 512:
        raise ValueError("invalid password")
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return "pbkdf2_sha256${}${}${}".format(
        PBKDF2_ITERATIONS, salt.hex(), digest.hex()
    )


def password_matches(password: str, encoded: str) -> bool:
    # Keep verification bounded to the same input contract as password_hash.
    # Reject oversized values before PBKDF2 to avoid unnecessary work for a
    # malformed login candidate.
    if not isinstance(password, str) or not password or len(password) > 512:
        return False
    if not isinstance(encoded, str):
        return False
    try:
        algorithm, iterations_text, salt_hex, digest_hex = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        iterations = int(iterations_text)
        # Keep malformed persisted hashes from turning login into an
        # unbounded PBKDF2 workload. The current contract uses 220,000.
        if iterations < 1 or iterations > 1_000_000:
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations)
        )
        return hmac.compare_digest(candidate.hex(), digest_hex)
    except (ValueError, TypeError, OverflowError):
        return False


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(db_path), timeout=10, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    db.executescript(SCHEMA)
    # Preserve files created by the single-file API used before this table.
    # The partial unique index makes this copy idempotent across every restart.
    db.execute(
        "INSERT INTO course_lecture_plan_files(lecture_id,file_name,mime_type,file_size,file_data,is_legacy) "
        "SELECT p.id,p.attachment_name,p.attachment_type,length(p.attachment_data),p.attachment_data,1 "
        "FROM course_lecture_plans p WHERE p.attachment_data IS NOT NULL AND p.attachment_name<>'' "
        "AND NOT EXISTS(SELECT 1 FROM course_lecture_plan_files f WHERE f.lecture_id=p.id AND f.is_legacy=1)"
    )
    db.commit()
    # Existing proof databases predate the evidence-backed course/class fields.
    # Add only nullable/defaulted columns; this preserves all existing rows and
    # keeps a restart/recovery safe after the next controlled deployment.
    migrations = {
        "attendance": {
            "homework_completion": "TEXT NOT NULL DEFAULT '' CHECK (homework_completion IN ('','NONE','PARTIAL','COMPLETE'))",
            "homework_status": "TEXT NOT NULL DEFAULT 'NOT_MARKED' CHECK (homework_status IN ('NOT_MARKED','NOT_DONE','PARTIAL','COMPLETED'))",
            "departure_status": "TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (departure_status IN ('UNKNOWN','RETURNED'))",
            "departure_marked_by": "INTEGER REFERENCES users(id) ON DELETE SET NULL",
            "departure_marked_at": "TEXT",
        },
        "courses": {
            "sessions_count": "INTEGER",
            "hours": "REAL",
            "fee_method": "TEXT NOT NULL DEFAULT ''",
            "fee": "REAL",
            "daily_evaluation": "TEXT NOT NULL DEFAULT ''",
            "unit": "TEXT NOT NULL DEFAULT ''",
            "subject": "TEXT NOT NULL DEFAULT ''",
        },
        "classes": {
            "name": "TEXT NOT NULL DEFAULT ''",
            "start_date": "TEXT",
            "end_date": "TEXT",
            "sessions_count": "INTEGER",
            "hours": "REAL",
            "payment_method": "TEXT NOT NULL DEFAULT ''",
            "max_students": "INTEGER",
            "max_students_per_session": "INTEGER",
            "absence_max_sessions_class": "INTEGER",
            "primary_manager": "TEXT NOT NULL DEFAULT ''",
            "secondary_manager": "TEXT NOT NULL DEFAULT ''",
            "daily_evaluation": "TEXT NOT NULL DEFAULT ''",
            "notes": "TEXT NOT NULL DEFAULT ''",
            "vn_teacher_sessions": "INTEGER",
            "foreign_teacher_sessions": "INTEGER",
            "version": "INTEGER NOT NULL DEFAULT 1",
            "status_apply_from": "TEXT",
        },
        "students": {
            "potential_customer_id": "INTEGER REFERENCES potential_customers(id) ON DELETE SET NULL",
            "identifier": "TEXT NOT NULL DEFAULT ''",
            "english_name": "TEXT NOT NULL DEFAULT ''",
            "username": "TEXT NOT NULL DEFAULT ''",
            "sales_rep": "TEXT NOT NULL DEFAULT ''",
            "date_of_birth": "TEXT",
            "gender": "TEXT NOT NULL DEFAULT ''",
            "class_codes": "TEXT NOT NULL DEFAULT ''",
            "parent1_code": "TEXT NOT NULL DEFAULT ''",
            "parent1_name": "TEXT NOT NULL DEFAULT ''",
            "parent1_phone": "TEXT NOT NULL DEFAULT ''",
            "parent1_email": "TEXT NOT NULL DEFAULT ''",
            "parent1_username": "TEXT NOT NULL DEFAULT ''",
            "parent2_code": "TEXT NOT NULL DEFAULT ''",
            "parent2_name": "TEXT NOT NULL DEFAULT ''",
            "parent2_phone": "TEXT NOT NULL DEFAULT ''",
            "parent2_email": "TEXT NOT NULL DEFAULT ''",
            "parent2_username": "TEXT NOT NULL DEFAULT ''",
            "expected_start_date": "TEXT",
            "expected_sessions": "INTEGER",
            "province": "TEXT NOT NULL DEFAULT ''",
            "ward": "TEXT NOT NULL DEFAULT ''",
            "address": "TEXT NOT NULL DEFAULT ''",
            "school": "TEXT NOT NULL DEFAULT ''",
            "class_name": "TEXT NOT NULL DEFAULT ''",
            "birth_place": "TEXT NOT NULL DEFAULT ''",
            "referral_source": "TEXT NOT NULL DEFAULT ''",
            "enrollment_year": "INTEGER",
            "note": "TEXT NOT NULL DEFAULT ''",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "users": {
            "phone": "TEXT NOT NULL DEFAULT ''",
            "date_of_birth": "TEXT",
            "gender": "TEXT NOT NULL DEFAULT ''",
            "nationality": "TEXT NOT NULL DEFAULT ''",
            "account_code": "TEXT NOT NULL DEFAULT ''",
            "permissions_json": "TEXT NOT NULL DEFAULT '[]'",
            "english_name": "TEXT NOT NULL DEFAULT ''",
            "address": "TEXT NOT NULL DEFAULT ''",
            "skype": "TEXT NOT NULL DEFAULT ''",
            "facebook": "TEXT NOT NULL DEFAULT ''",
            "zalo": "TEXT NOT NULL DEFAULT ''",
            "note": "TEXT NOT NULL DEFAULT ''",
            "avatar_data": "TEXT NOT NULL DEFAULT ''",
            "department": "TEXT NOT NULL DEFAULT ''",
            "position": "TEXT NOT NULL DEFAULT ''",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "finance_contracts": {
            "customer_type": "TEXT NOT NULL DEFAULT 'STUDENT'",
            "account_id": "INTEGER REFERENCES students(id) ON DELETE SET NULL",
            "item_id": "INTEGER REFERENCES finance_catalog_items(id) ON DELETE SET NULL",
            "payment_due_date": "TEXT",
            "payment_due_amount": "REAL",
            "payment_note": "TEXT NOT NULL DEFAULT ''",
            "discount_code": "TEXT NOT NULL DEFAULT ''",
            "discount_id": "INTEGER REFERENCES generated_screen_records(id) ON DELETE SET NULL",
            "status_learning": "INTEGER CHECK (status_learning IS NULL OR status_learning BETWEEN 0 AND 7)",
            "direct_discount": "REAL NOT NULL DEFAULT 0",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "timetable_sessions": {
            "session_slot_id": "INTEGER REFERENCES session_slots(id) ON DELETE SET NULL",
            "session_number": "INTEGER",
            "classroom_id": "INTEGER REFERENCES classrooms(id) ON DELETE RESTRICT",
        },
        "enrollments": {
            "start_date": "TEXT",
            "sessions_count": "INTEGER",
            "schedule": "TEXT NOT NULL DEFAULT ''",
            "note": "TEXT NOT NULL DEFAULT ''",
            "updated_at": "TEXT NOT NULL DEFAULT ''",
        },
        "session_slots": {
            "day_of_weeks": "TEXT NOT NULL DEFAULT '[]'",
        },
        "evaluations": {
            "criteria_scores_json": "TEXT NOT NULL DEFAULT '{}'",
        },
        "call_history": {
            "student_id": "INTEGER REFERENCES students(id) ON DELETE SET NULL",
            "potential_customer_id": "INTEGER REFERENCES potential_customers(id) ON DELETE SET NULL",
        },
        "potential_customers": {
            "parent_name": "TEXT NOT NULL DEFAULT ''",
            "parent_phone": "TEXT NOT NULL DEFAULT ''",
            "parent_email": "TEXT NOT NULL DEFAULT ''",
            "date_of_birth": "TEXT",
            "branch": "TEXT NOT NULL DEFAULT ''",
            "tag": "TEXT NOT NULL DEFAULT ''",
            "care_course": "TEXT NOT NULL DEFAULT ''",
            "interested_course": "TEXT NOT NULL DEFAULT ''",
            "test_appointment": "TEXT",
            "test_score": "REAL",
            "trial_status": "TEXT NOT NULL DEFAULT ''",
            "care_progress": "TEXT NOT NULL DEFAULT ''",
            "deleted_at": "TEXT",
            "branch_id": "INTEGER",
            "sale_owner_user_id": "INTEGER REFERENCES users(id) ON DELETE SET NULL",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "parents": {
            "username": "TEXT NOT NULL DEFAULT ''",
            "password_hash": "TEXT NOT NULL DEFAULT ''",
            "date_of_birth": "TEXT",
            "gender": "TEXT NOT NULL DEFAULT ''",
            "image_data": "TEXT NOT NULL DEFAULT ''",
            "job": "TEXT NOT NULL DEFAULT ''",
            "organization": "TEXT NOT NULL DEFAULT ''",
            "position": "TEXT NOT NULL DEFAULT ''",
            "zalo": "TEXT NOT NULL DEFAULT ''",
            "facebook": "TEXT NOT NULL DEFAULT ''",
            "address": "TEXT NOT NULL DEFAULT ''",
            "student_ids_json": "TEXT NOT NULL DEFAULT '[]'",
            "source_type": "TEXT NOT NULL DEFAULT ''",
            "source_id": "TEXT NOT NULL DEFAULT ''",
            "branch_id": "INTEGER",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "class_post_events": {
            "status": "TEXT NOT NULL DEFAULT 'PUBLISHED'",
            "posted_at": "TEXT",
            "created_at": "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP",
            "updated_at": "TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP",
        },
        "generated_screen_records": {
            "deleted_at": "TEXT",
            "version": "INTEGER NOT NULL DEFAULT 1",
        },
        "finance_bills": {
            "version": "INTEGER NOT NULL DEFAULT 1",
            "customer_type": "TEXT CHECK (customer_type IN ('STUDENT','LEAD'))",
            "customer_id": "INTEGER",
            "total_amount": "INTEGER",
        },
        "finance_bill_lines": {
            "course_id": "INTEGER REFERENCES courses(id) ON DELETE SET NULL",
            "inventory_item_id": "INTEGER REFERENCES finance_items(id) ON DELETE SET NULL",
            "class_id": "INTEGER REFERENCES classes(id) ON DELETE SET NULL",
        },
        "app_registrations": {
            "invoice_id": "INTEGER REFERENCES finance_bills(id) ON DELETE SET NULL",
        },
        "timetable_sessions": {
            "session_number": "INTEGER",
            "classroom_id": "INTEGER REFERENCES classrooms(id) ON DELETE SET NULL",
            "assistant_teacher_id": "INTEGER REFERENCES users(id)",
            "note": "TEXT NOT NULL DEFAULT ''",
        },
        "customer_tests": {"confirmation_status": "TEXT NOT NULL DEFAULT '' CHECK (confirmation_status IN ('','CONFIRMED'))"},
    }
    for table, columns in migrations.items():
        existing = {row[1] for row in db.execute(f"PRAGMA table_info({table})").fetchall()}
        for name, declaration in columns.items():
            if name not in existing:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {declaration}")
    # The legacy columns remain a projection for older clients. Copy their
    # assignments into the normalized session-teacher store once so new
    # interval and per-teacher notes have one durable source of truth.
    db.execute(
        "INSERT OR IGNORE INTO timetable_session_teachers "
        "(session_id,teacher_id,assignment_type,position,start_time,end_time,note) "
        "SELECT id,teacher_id,'PRIMARY',0,start_time,end_time,'' FROM timetable_sessions "
        "WHERE teacher_id IS NOT NULL"
    )
    db.execute(
        "INSERT OR IGNORE INTO timetable_session_teachers "
        "(session_id,teacher_id,assignment_type,position,start_time,end_time,note) "
        "SELECT id,assistant_teacher_id,'ASSISTANT',0,start_time,end_time,'' FROM timetable_sessions "
        "WHERE assistant_teacher_id IS NOT NULL"
    )
    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_students_potential_customer_unique "
        "ON students(potential_customer_id) WHERE potential_customer_id IS NOT NULL"
    )
    # Preserve both legacy homework representations during the additive migration.
    db.execute(
        "UPDATE attendance SET homework_completion=CASE homework_status "
        "WHEN 'NOT_DONE' THEN 'NONE' WHEN 'PARTIAL' THEN 'PARTIAL' "
        "WHEN 'COMPLETED' THEN 'COMPLETE' ELSE '' END "
        "WHERE homework_completion='' AND homework_status<>'NOT_MARKED'"
    )
    db.execute(
        "UPDATE attendance SET homework_status=CASE homework_completion "
        "WHEN 'NONE' THEN 'NOT_DONE' WHEN 'PARTIAL' THEN 'PARTIAL' "
        "WHEN 'COMPLETE' THEN 'COMPLETED' ELSE 'NOT_MARKED' END "
        "WHERE homework_status='NOT_MARKED' AND homework_completion<>''"
    )
    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS app_registrations_invoice_unique_idx "
        "ON app_registrations(invoice_id) WHERE invoice_id IS NOT NULL"
    )
    db.execute(
        "CREATE INDEX IF NOT EXISTS timetable_sessions_classroom_id_idx "
        "ON timetable_sessions(classroom_id)"
    )
    # Legacy sessions have no lesson ordinal. Assign one deterministically so
    # existing class histories can join the course syllabus after upgrade.
    missing_ordinals = db.execute(
        "SELECT id,class_id FROM timetable_sessions WHERE session_number IS NULL "
        "ORDER BY class_id,session_date,start_time,id"
    ).fetchall()
    next_number: Dict[int, int] = {}
    for session in missing_ordinals:
        class_id = int(session["class_id"])
        if class_id not in next_number:
            highest = db.execute(
                "SELECT MAX(session_number) FROM timetable_sessions WHERE class_id=?",
                (class_id,),
            ).fetchone()[0]
            next_number[class_id] = int(highest or 0) + 1
        db.execute(
            "UPDATE timetable_sessions SET session_number=? WHERE id=?",
            (next_number[class_id], session["id"]),
        )
        next_number[class_id] += 1
    db.commit()
    return db


def row_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
    return dict(row) if row is not None else None


def rows_dict(rows: Iterable[sqlite3.Row]) -> List[Dict[str, Any]]:
    return [dict(row) for row in rows]


def weekly_session_dates(start_date: str, weekdays: Any, count: int) -> List[str]:
    """Return the first `count` ISO dates on selected ISO weekdays (Mon=1)."""
    try:
        if not isinstance(start_date, str) or len(start_date) != 10:
            raise ValueError("invalid ISO date")
        start = dt.date.fromisoformat(start_date)
    except (TypeError, ValueError) as exc:
        raise AppError(400, "VALIDATION_ERROR", "start_date must be YYYY-MM-DD") from exc
    if not isinstance(weekdays, list) or not weekdays or any(
        isinstance(day, bool) or not isinstance(day, int) or day < 1 or day > 7 for day in weekdays
    ) or len(set(weekdays)) != len(weekdays):
        raise AppError(400, "VALIDATION_ERROR", "weekly_days must contain unique weekdays from 1 to 7")
    if isinstance(count, bool) or not isinstance(count, int) or count < 1 or count > 500:
        raise AppError(400, "VALIDATION_ERROR", "course sessions_count must be between 1 and 500")
    selected = set(weekdays)
    dates: List[str] = []
    date = start
    while len(dates) < count:
        if date.isoweekday() in selected:
            dates.append(date.isoformat())
        try:
            date += dt.timedelta(days=1)
        except OverflowError as exc:
            raise AppError(400, "VALIDATION_ERROR", "weekly schedule exceeds supported date range") from exc
    return dates


def production_enabled(explicit: Optional[bool] = None) -> bool:
    """Return whether the explicit admin-only bootstrap contract is active."""
    if explicit is not None:
        return bool(explicit)
    return os.environ.get("CENTER_EDU_PRODUCTION", "").strip().lower() in {"1", "true", "yes", "on"}


def production_admin_password(*, interactive: bool = False) -> str:
    """Read a production bootstrap password without a source fallback."""
    password = os.environ.get("CENTER_EDU_ADMIN_PASSWORD", "")
    if not password:
        password_file = os.environ.get("CENTER_EDU_ADMIN_PASSWORD_FILE", "").strip()
        if password_file:
            try:
                password = Path(password_file).read_text(encoding="utf-8").strip()
            except OSError as exc:
                raise RuntimeError("CENTER_EDU_ADMIN_PASSWORD_FILE could not be read") from exc
    if not password and interactive:
        password = getpass.getpass("Center EDU admin password: ")
    if not password:
        raise RuntimeError(
            "Production bootstrap requires CENTER_EDU_ADMIN_PASSWORD, "
            "CENTER_EDU_ADMIN_PASSWORD_FILE, or an interactive prompt"
        )
    if len(password) > 512:
        raise RuntimeError("production admin password is too long")
    return password


def bootstrap_production(db: sqlite3.Connection, *, interactive: bool = False) -> bool:
    """Create exactly one admin on an empty DB; never mutate populated data."""
    if db.execute("SELECT COUNT(*) FROM users").fetchone()[0]:
        return False
    password = production_admin_password(interactive=interactive)
    db.execute(
        "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
        ("admin", "admin@center.edu.vn", "Center Administrator", password_hash(password), "ADMIN"),
    )
    db.commit()
    return True


def seed(db: sqlite3.Connection) -> None:
    """Create safe demo data only when a database is empty."""
    if db.execute("SELECT COUNT(*) FROM users").fetchone()[0]:
        return
    demo_password = os.environ.get("CENTER_EDU_DEMO_PASSWORD", "replace-before-first-start")
    users = [
        ("admin", "admin@center.edu.vn", "Center Administrator", "ADMIN"),
        ("staff", "staff@center.edu.vn", "Academic Staff", "STAFF"),
        ("teacher", "teacher@center.edu.vn", "Demo Teacher", "TEACHER"),
        ("student", "student@center.edu.vn", "Demo Student", "STUDENT"),
    ]
    for username, email, full_name, role in users:
        db.execute(
            "INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?,?)",
            (username, email, full_name, password_hash(demo_password), role),
        )
    teacher_id = db.execute("SELECT id FROM users WHERE username='teacher'").fetchone()[0]
    student_user_id = db.execute("SELECT id FROM users WHERE username='student'").fetchone()[0]
    db.execute(
        "INSERT INTO students(user_id,student_code,full_name,email,phone,sales_rep) VALUES(?,?,?,?,?,?)",
        (student_user_id, "HV-0001", "Demo Student", "student@center.edu.vn", "0900000000", "Demo Sales"),
    )
    db.execute(
        "INSERT INTO courses(code,name,level,description,daily_evaluation) VALUES(?,?,?,?,?)",
        ("ENG-FND", "English Foundation", "Foundation", "Core English foundation course.", "Foundation Daily Evaluation"),
    )
    db.execute(
        "INSERT INTO courses(code,name,level,description,daily_evaluation) VALUES(?,?,?,?,?)",
        ("IELTS-65", "IELTS Target 6.5", "Intermediate", "Structured IELTS preparation.", "IELTS Daily Evaluation"),
    )
    course_id = db.execute("SELECT id FROM courses WHERE code='ENG-FND'").fetchone()[0]
    db.execute(
        "INSERT INTO classes(course_id,code,room,schedule,teacher_id,status) VALUES(?,?,?,?,?,?)",
        (course_id, "ENG-FND-01", "Room A1", "Tue/Thu 18:30", teacher_id, "OPEN"),
    )
    db.execute(
        "INSERT INTO classrooms(code,name,capacity,description,status) VALUES(?,?,?,?,?)",
        ("ROOM-A1", "Phòng học A1", 18, "Phòng học mẫu cho dữ liệu demo.", "ACTIVE"),
    )
    class_id = db.execute("SELECT id FROM classes WHERE code='ENG-FND-01'").fetchone()[0]
    student_id = db.execute("SELECT id FROM students WHERE student_code='HV-0001'").fetchone()[0]
    db.execute("INSERT INTO enrollments(class_id,student_id) VALUES(?,?)", (class_id, student_id))
    db.execute(
        "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,room,teacher_id) VALUES(?,?,?,?,?,?)",
        (class_id, "2026-11-03", "18:30", "20:00", "Room A1", teacher_id),
    )
    db.execute(
        "INSERT INTO tests(class_id,name,test_date,max_score) VALUES(?,?,?,?)",
        (class_id, "Foundation checkpoint", "2026-11-05", 10),
    )
    db.execute(
        "INSERT INTO homework(class_id,title,description,due_date,status,created_by) VALUES(?,?,?,?,?,?)",
        (class_id, "Vocabulary review", "Review unit 1 vocabulary.", "2026-11-06", "OPEN", teacher_id),
    )
    db.execute(
        "INSERT INTO trial_registrations(full_name,guardian_name,phone,trial_date,status) VALUES(?,?,?,?,?)",
        ("Demo Trial Learner", "Demo Guardian", "0911111111", "2026-11-07", "NEW"),
    )
    db.execute(
        "INSERT INTO enrollment_confirmations(student_id,class_id,contract_code,status) VALUES(?,?,?,?)",
        (student_id, class_id, "CTR-DEMO-001", "APPROVED"),
    )
    db.execute(
        "INSERT INTO customer_tests(customer_name,parent_name,test_date,score,sales_owner,note,status) VALUES(?,?,?,?,?,?,?)",
        ("Demo Candidate", "Demo Parent", "2026-11-08", 7.5, "Academic Team", "Initial placement", "SCORED"),
    )
    db.execute(
        "INSERT INTO pending_enrollments(customer_name,phone,course_id,preferred_day,preferred_session,status) VALUES(?,?,?,?,?,?)",
        ("Pending Learner", "0922222222", course_id, "Tue/Thu", "18:30", "WAITING"),
    )
    # Rich synthetic rows are opt-in.  The default test fixture stays small
    # and deterministic; an isolated customer-facing demo can opt in with
    # CENTER_EDU_RICH_DEMO=1 without changing the production seed contract.
    rich_demo = os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() in {"1", "true", "yes", "on"}
    if rich_demo:
        # Synthetic setup/session fixtures keep an isolated rich demo visually
        # useful without importing reference data.  Weekday values follow the
        # observed seven-column schedule (0=Sunday, 1=Monday ... 6=Saturday).
        observed_slots = {
            ("08:45", "09:45"): [0, 1, 2, 3, 4, 5, 6],
            ("09:00", "11:00"): [1],
            ("14:00", "14:30"): [0, 1, 2, 3, 4, 5, 6],
            ("14:10", "15:00"): [0, 1, 2, 3, 4, 5, 6],
            ("14:15", "16:00"): [0, 1, 2, 3, 4, 5, 6],
            ("17:00", "17:30"): [0, 1, 2, 3, 4, 5, 6],
            ("17:00", "19:00"): [2],
            ("19:00", "19:30"): [0, 1, 2, 3, 4, 5, 6],
        }
        for start_time, end_time in observed_slots:
            code = f"DEMO-SESSION-{start_time.replace(':', '')}-{end_time.replace(':', '')}"
            db.execute(
                "INSERT OR IGNORE INTO session_slots(code,name,start_time,end_time,day_of_weeks,status) VALUES(?,?,?,?,?,?)",
                (code, f"{start_time}–{end_time}", start_time, end_time, json.dumps(observed_slots[(start_time, end_time)]), "ACTIVE"),
            )
        second_course = db.execute("SELECT id FROM courses WHERE code='IELTS-65'").fetchone()
        second_course_id = second_course[0] if second_course else course_id
        admin_id = db.execute("SELECT id FROM users WHERE username='admin'").fetchone()[0]
        # Synthetic teacher directory data is isolated to rich demo databases.
        # It exercises the observed teacher-management contract without
        # importing reference identities or customer data.
        teacher_ids = [teacher_id]
        for index in range(2, 13):
            username = f"teacher{index:02d}"
            email = f"teacher{index:02d}@demo.center.edu.vn"
            cur = db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role,phone,date_of_birth,gender,nationality,account_code,permissions_json,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (username, email, f"Giáo viên Demo {index:02d}", password_hash(demo_password), "TEACHER",
                 f"0901{index:06d}", f"198{index % 10}-{(index % 9) + 1:02d}-15",
                 "F" if index % 2 else "M", ["Vietnamese", "American", "British"][index % 3],
                 f"GV-{index:04d}", json.dumps(["Teacher", "Xem danh sách lớp"], ensure_ascii=False), 1),
            )
            teacher_ids.append(cur.lastrowid)
        for index, (code, schedule, status) in enumerate([
            ("ENG-FND-02", "Thứ 2 / Thứ 4 · 18:30 - 20:00", "OPEN"),
            ("IELTS-65-01", "Thứ 3 / Thứ 5 · 19:00 - 20:30", "IN_PROGRESS"),
            ("IELTS-65-02", "Thứ 7 / Chủ nhật · 09:00 - 10:30", "PLANNED"),
            ("ENG-FND-03", "Thứ 6 · 18:00 - 19:30", "OPEN"),
        ], start=2):
            db.execute(
                "INSERT INTO classes(course_id,code,room,schedule,teacher_id,status) VALUES(?,?,?,?,?,?)",
                (course_id if index % 2 == 0 else second_course_id, code, f"Room B{index}", schedule, teacher_ids[(index - 2) % len(teacher_ids)], status),
            )
        for index, status in enumerate(["CONFIRMED", "CONFIRMED", "PENDING", "CONFIRMED", "REJECTED"], start=1):
            db.execute(
                "INSERT INTO finance_bills(invoice_code,contract_code,class_code,subject,customer_name,payment_amount,sales_owner,created_by,center,branch,employee,confirmation_status,payment_method,note,invoice_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (f"DEMO-INV-{index:03d}", f"DEMO-CONTRACT-{index:03d}", f"ENG-FND-{index:01d}", "Học phí", f"Demo Customer {index}", 1000000 * index, "Academic Team", admin_id, "Center EDU", "Chi nhánh Demo", "Academic Team", status, "Chuyển khoản", "Dữ liệu demo nội bộ", f"2026-11-{index + 1:02d}"),
            )
        for code, name, amount in [
            ("TUITION", "Học phí khóa học", 3000000),
            ("MATERIAL", "Vật phẩm học tập", 250000),
            ("REGISTRATION", "Phí ghi danh", 500000),
            ("MAKEUP", "Phí học bù", 150000),
        ]:
            db.execute(
                "INSERT INTO finance_revenues(code,name,status,price,discount_type,discount_value,amount_due,center,note,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)",
                (code, name, "ACTIVE", amount, "FIXED", 0, amount, "Center EDU", "Dữ liệu demo nội bộ", admin_id),
            )
        # Deterministic, synthetic volume for the customer-facing demo only.
        # Tests and ordinary local runs retain the compact seed above.
        existing_classes = db.execute("SELECT COUNT(*) FROM classes").fetchone()[0]
        for index in range(existing_classes + 1, 26):
            db.execute(
                "INSERT INTO classes(course_id,code,room,schedule,teacher_id,status,max_students,notes) VALUES(?,?,?,?,?,?,?,?)",
                (course_id if index % 2 else second_course_id, f"DEMO-CLASS-{index:02d}", f"Room C{index:02d}", "Thứ 2 / Thứ 4 · 18:30 - 20:00" if index % 2 else "Thứ 3 / Thứ 5 · 19:00 - 20:30", teacher_ids[(index - 1) % len(teacher_ids)], ["OPEN", "IN_PROGRESS", "PLANNED"][index % 3], 20 + (index % 3) * 5, "Dữ liệu demo tổng hợp"),
            )
        for index in range(2, 81):
            db.execute(
                "INSERT INTO students(student_code,identifier,full_name,email,phone,sales_rep,gender,class_codes,school,referral_source,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (f"HV-DEMO-{index:03d}", f"ID-DEMO-{index:03d}", f"Demo Learner {index:03d}", f"learner{index:03d}@demo.center.edu.vn", f"0900{index:06d}", "Demo Sales", "F" if index % 2 else "M", f"DEMO-CLASS-{(index % 25) + 1:02d}", "Demo School", ["Website", "Referral", "Event"][index % 3], ["ACTIVE", "PAUSED", "GRADUATED"][index % 3]),
            )
        # Give every demo class an explicit lifecycle, timetable history and
        # enrolled learners so list/report views render real non-zero values.
        class_rows = db.execute("SELECT id,code,status FROM classes ORDER BY id").fetchall()
        student_rows = db.execute("SELECT id FROM students ORDER BY id").fetchall()
        for class_index, class_row in enumerate(class_rows, start=1):
            start_date = dt.date(2026, 9, 1) + dt.timedelta(days=(class_index % 12) * 3)
            end_date = start_date + dt.timedelta(days=90)
            completed_count = 26 if class_row["status"] == "IN_PROGRESS" else (8 if class_row["status"] == "OPEN" else 0)
            db.execute(
                "UPDATE classes SET start_date=?,end_date=?,sessions_count=?,hours=?,max_students=COALESCE(max_students,30) WHERE id=?",
                (start_date.isoformat(), end_date.isoformat(), 60, 90, class_row["id"]),
            )
            assigned = student_rows[(class_index * 3) % max(1, len(student_rows)):((class_index * 3) % max(1, len(student_rows))) + 4]
            if not assigned:
                assigned = student_rows[:4]
            for student_row in assigned:
                db.execute("INSERT OR IGNORE INTO enrollments(class_id,student_id,status) VALUES(?,?,?)", (class_row["id"], student_row["id"], "ENROLLED"))
            for session_index in range(1, completed_count + 1):
                session_date = start_date + dt.timedelta(days=session_index * 2)
                db.execute(
                    "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,room,teacher_id,status) SELECT ?,?,?,?,?,teacher_id,'COMPLETED' FROM classes WHERE id=?",
                    (class_row["id"], session_date.isoformat(), "18:30", "20:00", f"Room {class_index:02d}", class_row["id"]),
                )
                for student_row in assigned[:3]:
                    attendance_status = ["PRESENT", "PRESENT", "EXCUSED", "ABSENT"][((session_index + student_row["id"]) % 4)]
                    db.execute(
                        "INSERT OR IGNORE INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,?,?)",
                        (class_row["id"], student_row["id"], session_date.isoformat(), attendance_status, admin_id),
                    )
            for session_index in range(completed_count + 1, completed_count + 4):
                session_date = start_date + dt.timedelta(days=session_index * 2)
                db.execute(
                    "INSERT INTO timetable_sessions(class_id,session_date,start_time,end_time,room,teacher_id,status) SELECT ?,?,?,?,?,teacher_id,'SCHEDULED' FROM classes WHERE id=?",
                    (class_row["id"], session_date.isoformat(), "18:30", "20:00", f"Room {class_index:02d}", class_row["id"]),
                )
        existing_bills = db.execute("SELECT COUNT(*) FROM finance_bills").fetchone()[0]
        for index in range(existing_bills + 1, 71):
            db.execute(
                "INSERT INTO finance_bills(invoice_code,contract_code,class_code,subject,customer_name,payment_amount,sales_owner,created_by,center,branch,employee,confirmation_status,payment_method,note,invoice_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (f"DEMO-INV-{index:03d}", f"DEMO-CONTRACT-{index:03d}", f"DEMO-CLASS-{(index % 25) + 1:02d}", "Học phí", f"Demo Customer {index:03d}", 750000 + index * 12500, "Academic Team", admin_id, "Center EDU", f"Chi nhánh {(index % 4) + 1}", "Academic Team", ["CONFIRMED", "PENDING", "REJECTED"][index % 3], "Chuyển khoản", "Dữ liệu demo tổng hợp", f"2026-10-{(index % 28) + 1:02d}"),
            )
        for index in range(1, 21):
            db.execute(
                "INSERT INTO potential_customers(customer_code,full_name,phone,email,source,status,sale_owner,interest,note) VALUES(?,?,?,?,?,?,?,?,?)",
                (f"LEAD-DEMO-{index:03d}", f"Demo Prospect {index:03d}", f"0912{index:06d}", f"prospect{index:03d}@demo.center.edu.vn", ["Website", "Facebook", "Referral"][index % 3], ["NEW", "CONTACTED", "QUALIFIED"][index % 3], "Demo Sales", "English course", "Dữ liệu demo tổng hợp"),
            )
        # Generic reference-derived routes have no private API contract.  Seed
        # a small, deterministic local dataset for every route so the rich
        # demo renders real looking entities, filters and pagination.  Values
        # are synthetic and derived only from observed labels; reference rows
        # are never copied into the product.
        def _demo_label(label: str, key: str) -> str:
            value = (label or key or "Bản ghi").strip()
            if value.lower().startswith("column_") or value.lower() in {"field", "input"}:
                value = value.replace("_", " ")
            aliases = {
                "created_at": "Ngày tạo", "updated_at": "Ngày cập nhật", "department_id": "Phòng ban",
                "position_id": "Chức vụ", "role_id": "Vai trò", "status": "Trạng thái",
                "note_select": "Ghi chú", "column_8": "Thông tin bổ sung",
            }
            return aliases.get(key.lower(), value[:1].upper() + value[1:])

        def _generated_demo_value(label: str, key: str, route_name: str, row_number: int, field_type: str = "text", options: list[Any] | None = None) -> Any:
            options = options or []
            if options:
                return str(options[(row_number - 1) % len(options)])
            normalized = f"{label} {key}".lower()
            if field_type in {"number", "integer"} or any(token in normalized for token in ("số lượng", "count", "total", "tổng số", "amount", "tiền", "điểm")):
                return row_number * 10
            if field_type in {"date", "datetime", "dateinput"} or any(token in normalized for token in ("ngày", "date", "thời gian")):
                return f"2026-{((row_number - 1) % 9) + 1:02d}-{((row_number - 1) % 27) + 1:02d}"
            if any(token in normalized for token in ("trạng thái", "status", "state")):
                return ["Đang hoạt động", "Đang xử lý", "Đã hoàn thành"][(row_number - 1) % 3]
            if any(token in normalized for token in ("email", "e-mail")):
                return f"demo{row_number:02d}@center.edu.vn"
            if any(token in normalized for token in ("số điện thoại", "điện thoại", "phone", "mobile")):
                return f"090{row_number:07d}"
            if any(token in normalized for token in ("giáo viên", "teacher")):
                return f"Giáo viên Demo {row_number:02d}"
            if any(token in normalized for token in ("học viên", "student", "khách hàng", "customer")):
                return f"Học viên Demo {row_number:02d}"
            if any(token in normalized for token in ("lớp", "class")):
                return f"Lớp Demo {row_number:02d}"
            if any(token in normalized for token in ("chi nhánh", "branch", "trung tâm", "center")):
                return f"Chi nhánh Demo {(row_number % 4) + 1}"
            if any(token in normalized for token in ("mã", "code", "id", "số hóa đơn", "invoice")):
                return f"DEMO-{re.sub(r'[^a-z0-9]+', '-', route_name.lower()).strip('-')[:12].upper()}-{row_number:03d}"
            if field_type == "textarea":
                return f"Dữ liệu demo tổng hợp {row_number:02d}"
            return f"{label or key or 'Bản ghi'} Demo {row_number:02d}"


        specs_path = ROOT / "screen_specs" / "reference-screen-specs.json"
        try:
            specs_data = json.loads(specs_path.read_text(encoding="utf-8"))
        except (OSError, ValueError, json.JSONDecodeError):
            specs_data = {}
        for ordinal, spec in enumerate(specs_data.get("screens", []) if isinstance(specs_data, dict) else [], start=1):
            if not isinstance(spec, dict) or not spec.get("route"):
                continue
            route = str(spec["route"])
            if db.execute("SELECT 1 FROM generated_screen_records WHERE route=? LIMIT 1", (route,)).fetchone():
                continue
            data: Dict[str, Any] = {}
            form = spec.get("form") if isinstance(spec.get("form"), dict) else {}
            fields = form.get("fields") if isinstance(form.get("fields"), list) else []
            columns = spec.get("columns") if isinstance(spec.get("columns"), list) else []
            # Keep table columns and form fields together.  A form often has
            # additional required fields that are not visible in the list.
            descriptors: List[Dict[str, Any]] = [item for item in columns if isinstance(item, dict)]
            descriptors.extend(item for item in fields if isinstance(item, dict))
            seen_keys: set[str] = set()
            unique_descriptors: List[Dict[str, Any]] = []
            for item in descriptors:
                key = str(item.get("name") or item.get("key") or "").strip()
                if not key or key in seen_keys or key.lower() == "no":
                    continue
                seen_keys.add(key)
                unique_descriptors.append(item)
            for row_number in range(1, 13):
                data = {}
                for field in unique_descriptors:
                    key = str(field.get("name") or field.get("key") or "").strip()
                    label = _demo_label(str(field.get("label") or field.get("observed_label") or ""), key)
                    field_type = str(field.get("type") or "text").lower()
                    options = field.get("options") if isinstance(field.get("options"), list) else []
                    data[key] = training_seed_value(route, key, row_number)
                    if data[key] is None:
                        data[key] = generated_route_seed_value(route, key, row_number)
                    if data[key] is None:
                        data[key] = _generated_demo_value(label, key, route, row_number, field_type, options)
                data.update(training_seed_extra(route, row_number))
                if not data:
                    data["name"] = f"Bản ghi Demo {row_number:02d}"
                db.execute(
                    "INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)",
                    (route, json.dumps(data, ensure_ascii=False, sort_keys=True), admin_id),
                )
    db.commit()


class _AdapterSourceProvider:
    """Expose the base SQLite query surface to scoped report adapters."""

    def __init__(self, provider: "_SQLiteReportProvider"):
        self.provider = provider

    def query_report(self, *, entity: str, filters: Mapping[str, Any]) -> Iterable[Mapping[str, Any]]:
        return self.provider._query_report_base(entity=entity, filters=filters)


class _SQLiteReportProvider:
    """SQLite adapter for the configuration-driven report engine.

    Report definitions come from the observed screen inventory.  This adapter
    only reads persisted local domain tables and returns empty rows when a
    report's source data is unavailable; it never manufactures a report row.
    """

    def __init__(self, service: "CenterEduService"):
        self.service = service
        self.training_adapter = test_report_rows
        self.finance_adapter = FinanceReportProvider(service.db) if FinanceReportProvider is not None else None
        self.crm_adapter = (
            CrmCenterReportAdapter(_AdapterSourceProvider(self))
            if CrmCenterReportAdapter is not None else None
        )

    @staticmethod
    def _like(rows: List[Dict[str, Any]], filters: Mapping[str, Any]) -> List[Dict[str, Any]]:
        needle = str(filters.get("q") or filters.get("query") or "").strip().lower()
        if not needle:
            return rows
        return [row for row in rows if needle in json.dumps(row, ensure_ascii=False, default=str).lower()]

    def query_report(self, *, entity: str, filters: Mapping[str, Any]) -> Iterable[Mapping[str, Any]]:
        """Route report entities through the scoped, real-data adapters first."""
        rows: Iterable[Mapping[str, Any]]
        if entity == "report_training_test" and self.training_adapter is not None:
            rows = self.training_adapter(self.service.db, filters)
        elif self.finance_adapter is not None and (
            entity.startswith("report_finance_")
            or entity in {"finance_revenues", "finance_bills", "contracts", "report_crm_contract_index", "report_crm_bill_index"}
        ):
            finance_rows = list(self.finance_adapter.query_report(entity=entity, filters=filters))
            # An empty contract report is genuinely empty.  Falling through to
            # invoice or revenue rows invents unrelated student-finance rows.
            rows = finance_rows if finance_rows or entity in {"report_finance_debt", "report_finance_student_finance"} else self._query_report_base(entity=entity, filters=filters)
        elif self.crm_adapter is not None and entity.startswith(("report_crm_", "report_center_", "report_cso_", "report_callcenter_")):
            rows = self.crm_adapter.query_report(entity=entity, filters=filters)
        else:
            rows = self._query_report_base(entity=entity, filters=filters)
        actor_role = str(filters.get("_actor_role") or "").upper()
        if actor_role == "BRANCH_MANAGER":
            try:
                actor = self.service.user(int(filters.get("_actor_id")))
            except (TypeError, ValueError):
                actor = None
            return self.service.scope_report_rows(actor, entity, rows) if actor is not None else []
        return rows

    def _query_report_base(self, *, entity: str, filters: Mapping[str, Any]) -> Iterable[Mapping[str, Any]]:
        db = self.service.db
        kind = str(entity or "").lower()
        rows: List[Dict[str, Any]] = []
        if "attendance" in kind or kind.endswith("diligence"):
            sql = """
                SELECT s.student_code,s.full_name,
                       COALESCE(SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END),0) AS present,
                       COALESCE(SUM(CASE WHEN a.status='EXCUSED' THEN 1 ELSE 0 END),0) AS excused,
                       COALESCE(SUM(CASE WHEN a.status='ABSENT' THEN 1 ELSE 0 END),0) AS unexcused,
                       COUNT(a.id) AS total
                FROM students s JOIN enrollments e ON e.student_id=s.id AND e.status='ENROLLED'
                JOIN classes c ON c.id=e.class_id LEFT JOIN attendance a ON a.class_id=e.class_id AND a.student_id=s.id
                GROUP BY s.id ORDER BY s.student_code
            """
            rows = rows_dict(db.execute(sql).fetchall())
        elif "class" in kind or "schedule" in kind or "allocation" in kind:
            rows = rows_dict(db.execute(
                "SELECT c.code AS class_code,co.name AS course_name,c.status,c.start_date,c.end_date,"
                "COUNT(e.id) AS enrolled,c.room,c.schedule FROM classes c JOIN courses co ON co.id=c.course_id "
                "LEFT JOIN enrollments e ON e.class_id=c.id AND e.status='ENROLLED' GROUP BY c.id ORDER BY c.id DESC"
            ).fetchall())
        elif "student" in kind or "enroll" in kind or "birth" in kind:
            rows = rows_dict(db.execute(
                "SELECT s.student_code,s.full_name,s.date_of_birth,s.school,s.status,s.referral_source,"
                "s.parent1_name,s.parent1_phone,s.class_codes FROM students s ORDER BY s.id DESC"
            ).fetchall())
        elif "finance" in kind or "revenue" in kind or "debt" in kind or "payment" in kind or "inventory" in kind:
            rows = rows_dict(db.execute(
                "SELECT f.invoice_code,f.contract_code,f.customer_name,f.payment_amount,f.confirmation_status,"
                "f.payment_method,f.invoice_date,f.center,f.branch,f.employee FROM finance_bills f "
                "ORDER BY COALESCE(f.invoice_date,f.created_at) DESC,f.id DESC"
            ).fetchall())
            if not rows:
                rows = rows_dict(db.execute(
                    "SELECT code,name,status,price,amount_due,center,created_at FROM finance_revenues ORDER BY id DESC"
                ).fetchall())
            # A compact test database may be created before rich-demo mode is
            # enabled.  Contracts are still backfilled idempotently and are a
            # durable finance source, so use them as the final local source
            # instead of reporting a fabricated zero row or losing the report
            # entirely.  Unsupported invoice-only dimensions stay empty.
            if not rows:
                rows = rows_dict(db.execute(
                    "SELECT f.contract_code,f.package_name AS name,f.contract_status AS status,"
                    "f.total_amount AS total_amount,f.paid_amount,f.debt_amount,"
                    "f.sales_owner,f.created_date,f.expiry_date "
                    "FROM finance_contracts f ORDER BY f.created_date DESC,f.id DESC"
                ).fetchall())
        elif "contract" in kind:
            rows = rows_dict(db.execute(
                "SELECT f.contract_code,s.full_name AS student_name,f.package_name,f.created_date,f.expiry_date,"
                "f.total_amount,f.paid_amount,f.debt_amount,f.sales_owner,f.payment_status,f.contract_status,f.note "
                "FROM finance_contracts f LEFT JOIN students s ON s.id=f.student_id ORDER BY f.created_date DESC,f.id DESC"
            ).fetchall())
        elif "customer" in kind or "care" in kind or "crm" in kind:
            rows = rows_dict(db.execute(
                "SELECT customer_code,full_name,phone,source,sale_owner,status,created_at,interest,care_course "
                "FROM potential_customers WHERE deleted_at IS NULL ORDER BY id DESC"
            ).fetchall())
        elif "teacher" in kind or "staff" in kind:
            rows = rows_dict(db.execute(
                "SELECT username,full_name,role,phone,email,active,nationality FROM users "
                "WHERE role IN ('TEACHER','STAFF') ORDER BY full_name"
            ).fetchall())
        elif "test" in kind or "examination" in kind:
            rows = rows_dict(db.execute(
                "SELECT t.name,t.test_date,t.max_score,t.status,c.code AS class_code "
                "FROM tests t JOIN classes c ON c.id=t.class_id ORDER BY t.test_date DESC,t.id DESC"
            ).fetchall())
        elif "evaluation" in kind or "notebook" in kind or "homework" in kind:
            rows = rows_dict(db.execute(
                "SELECT e.session_date,e.status,e.score,e.note,c.code AS class_code,s.full_name "
                "FROM evaluations e JOIN classes c ON c.id=e.class_id JOIN students s ON s.id=e.student_id "
                "ORDER BY e.session_date DESC,e.id DESC"
            ).fetchall())
        return self._like(rows, filters)


class CenterEduService:
    def __init__(
        self,
        db_path: Path,
        *,
        production: Optional[bool] = None,
        production_interactive: bool = False,
        production_tenant_name: Optional[str] = None,
        production_initial_branch_code: Optional[str] = None,
        production_initial_branch_name: Optional[str] = None,
    ):
        self.db_path = Path(db_path)
        self.db_lock = threading.RLock()
        self.db = connect(self.db_path)
        self.production = production_enabled(production)
        if self.production:
            bootstrap_production(self.db, interactive=production_interactive)
        else:
            seed(self.db)
        if BranchManagerStore is None:
            raise RuntimeError("Branch manager module is unavailable")
        self.branch_store = BranchManagerStore(self.db)
        if not self.production:
            self.branch_store.ensure_default_scope()
        else:
            # Production always gets one empty tenant.  The name is operator
            # supplied when available; the neutral fallback carries no demo
            # rows or credentials.  Re-opening an existing DB is idempotent.
            tenant_name = production_tenant_name or os.environ.get("CENTER_EDU_TENANT_NAME", "").strip() or "Center EDU"
            tenant = self.branch_store.ensure_tenant(tenant_name)
            admin = self.db.execute("SELECT id FROM users WHERE username='admin' LIMIT 1").fetchone()
            if admin is not None:
                self.branch_store.ensure_user_role(user_id=int(admin["id"]), tenant_id=int(tenant["id"]), role="ADMIN")
            branch_code = production_initial_branch_code or os.environ.get("CENTER_EDU_INITIAL_BRANCH_CODE", "").strip()
            branch_name = production_initial_branch_name or os.environ.get("CENTER_EDU_INITIAL_BRANCH_NAME", "").strip()
            if branch_code or branch_name:
                if not branch_code or not branch_name:
                    raise RuntimeError("CENTER_EDU_INITIAL_BRANCH_CODE and CENTER_EDU_INITIAL_BRANCH_NAME are both required")
                self.branch_store.ensure_initial_branch(tenant_id=int(tenant["id"]), code=branch_code, name=branch_name)
        if not self.production:
            self._ensure_branch_scope_mappings()
        # W6 owns additive Center/Setup/CSO/Callcenter/Tenant local contracts.
        # Keep these routes behind the existing generated-screen transport so
        # the shared shell/API remains backward compatible while the worker's
        # persistent tables become reachable.
        self.w6_routes = frozenset(W6_CONTRACTS)
        if ensure_w6_schema is not None:
            ensure_w6_schema(self.db)
            if not self.production and os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() in {"1", "true", "yes", "on"}:
                for _route in self.w6_routes:
                    try:
                        seed_w6_route(self.db, _route)
                    except (KeyError, ValueError):
                        # A route without an explicit worker seed remains
                        # unavailable rather than becoming a fabricated row.
                        continue
        if FinanceSpend is None:  # pragma: no cover - packaging failure
            raise RuntimeError("FinanceSpend module is unavailable")
        self.finance_spend_store = FinanceSpend(self.db)
        if AppointmentRepository is None:  # pragma: no cover - packaging failure
            raise RuntimeError("AppointmentRepository module is unavailable")
        self.appointment_store = AppointmentRepository(self.db)
        if FinanceAssessment is None:  # pragma: no cover - packaging failure
            raise RuntimeError("FinanceAssessment module is unavailable")
        self.finance_assessment_store = FinanceAssessment(self.db)
        if FinanceReserve is None:  # pragma: no cover - packaging failure
            raise RuntimeError("FinanceReserve module is unavailable")
        self.finance_reserve_store = FinanceReserve(self.db)
        if FinancePoints is None:  # pragma: no cover - packaging failure
            raise RuntimeError("FinancePoints module is unavailable")
        self.finance_points_store = FinancePoints(self.db)
        if ensure_finance_item_schema is None or DebitItemRepository is None:  # pragma: no cover - packaging failure
            raise RuntimeError("Finance inventory modules are unavailable")
        ensure_finance_item_schema(self.db)
        self.finance_debit_item_store = DebitItemRepository(self.db)
        if ensure_finance_wallet_schema is None:  # pragma: no cover - packaging failure
            raise RuntimeError("Finance wallet module is unavailable")
        ensure_finance_wallet_schema(self.db)
        if not self.production:
            self._ensure_rich_domain_backfill()
        if not self.production and os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() in {"1", "true", "yes", "on"}:
            self.finance_spend_store.seed_demo()
            self.appointment_store.seed_demo()
            self.finance_assessment_store.seed_demo()
            self.finance_reserve_store.seed_demo()
            self.finance_points_store.seed_demo()
            seed_finance_items(self.db, count=10)
            self.finance_debit_item_store.seed_demo(minimum=10)
            seed_finance_wallets(self.db, count=20)
        if not self.production:
            self._ensure_generated_demo_records()
            self._ensure_branch_scope_mappings()
        if load_report_engine is None:  # pragma: no cover - packaging failure
            raise RuntimeError("Report engine module is unavailable")
        self.report_engine_v2 = load_report_engine(_SQLiteReportProvider(self))
        # Worker-owned modules are discovered after the core service is ready.
        # A module is optional: one import/registration failure is recorded and
        # skipped so the shell and already-integrated routes remain available.
        self.module_registry: Dict[str, Dict[str, Any]] = {}
        self.module_load_errors: Dict[str, str] = {}
        self._autoload_modules()
        # Optional worker stores own their schema.  Rich demo data is seeded
        # only in disposable/demo runtimes; an empty production-like DB stays
        # empty and therefore cannot be mistaken for live reference data.
        if not self.production and os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() in {"1", "true", "yes", "on"}:
            history_store = getattr(self, "finance_history_move_store", None)
            if history_store is not None and hasattr(history_store, "seed_demo"):
                history_store.seed_demo()

    def _ensure_branch_scope_mappings(self) -> None:
        """Pin legacy rows to the disposable default branch without changing data."""
        for table, entity in (("students", "student"), ("classes", "class"), ("finance_bills", "report")):
            try:
                rows = self.db.execute(f"SELECT id FROM {table}").fetchall()
            except sqlite3.Error:
                continue
            for row in rows:
                self.db.execute(
                    "INSERT OR IGNORE INTO bm_entity_scopes(entity,entity_id,tenant_id,branch_id) VALUES(?,?,?,?)",
                    (entity, int(row[0]), 1, 1),
                )
        self.db.commit()

    def branch_actor(self, user: sqlite3.Row):
        scope = self.branch_store.user_scope(int(user["id"]))
        if scope and BranchActor is not None:
            return BranchActor(int(user["id"]), int(scope[0]), str(scope[1]))
        # Keep legacy ADMIN/STAFF access. A BRANCH_MANAGER row created by a
        # disposable integration fixture may not yet have a bm_user_roles
        # row; its tenant still defaults to the local tenant and assignment
        # checks remain fail-closed in BranchManagerStore.
        return BranchActor(int(user["id"]), 1, str(user["role"])) if BranchActor is not None else None

    def is_branch_manager(self, user: sqlite3.Row) -> bool:
        scope = self.branch_store.user_scope(int(user["id"]))
        return str(user["role"]).upper() == "BRANCH_MANAGER" or bool(scope and str(scope[1]).upper() == "BRANCH_MANAGER")

    def resolve_branch_id(self, user: sqlite3.Row, requested: Any = None) -> int | None:
        """Resolve a client-selected branch inside the authenticated scope.

        Managers never fall back to ``branches[0]`` when they have multiple
        assignments. Admin/staff may omit a branch to retain tenant-wide
        visibility; a supplied branch is still validated server-side.
        """
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            branch_id = int(requested) if requested not in (None, "") else None
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "branch_id must be numeric") from exc
        branches = self.branch_store.branches(actor)
        allowed = {int(branch["id"]) for branch in branches}
        if branch_id is not None:
            if branch_id not in allowed:
                raise AppError(403, "SCOPE_DENIED", "branch outside authenticated scope")
            return branch_id
        # A production tenant with one active branch gets a deterministic
        # default. Once multiple branches exist, every operational write must
        # name its branch; this prevents records from silently landing in
        # branches[0]. An empty tenant remains usable for admin setup only.
        if str(user["role"]).upper() in {"ADMIN", "STAFF"}:
            if len(allowed) == 1:
                return next(iter(allowed))
            if len(allowed) > 1:
                raise AppError(400, "BRANCH_REQUIRED", "select a branch before writing")
            return None
        if not allowed:
            raise AppError(403, "SCOPE_DENIED", "no active branch is configured")
        if len(allowed) > 1:
            raise AppError(403, "BRANCH_REQUIRED", "select a branch before writing")
        return next(iter(allowed))

    def _write_branch_ids(self, user: sqlite3.Row, payload: Mapping[str, Any]) -> List[int]:
        """Resolve one or more explicit branch assignments for a write."""
        raw = payload.get("branch_ids")
        if raw in (None, ""):
            raw = [payload.get("branch_id")] if payload.get("branch_id") not in (None, "") else []
        elif not isinstance(raw, (list, tuple, set)):
            raw = [raw]
        values: List[int] = []
        for item in raw:
            try:
                value = int(item)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "branch_ids must be numeric") from exc
            if value not in values:
                values.append(value)
        if not values:
            resolved = self.resolve_branch_id(user)
            return [] if resolved is None else [resolved]
        for value in values:
            self.resolve_branch_id(user, value)
        return values

    def _write_branch_id(self, user: sqlite3.Row, payload: Mapping[str, Any]) -> int:
        branch_ids = self._write_branch_ids(user, payload)
        if len(branch_ids) != 1:
            raise AppError(400, "BRANCH_REQUIRED", "exactly one branch is required for this record")
        return branch_ids[0]

    def branch_default_id(self, user: sqlite3.Row) -> int:
        """Compatibility wrapper for older callers; manager-safe resolution."""
        branch_id = self.resolve_branch_id(user)
        if branch_id is None:
            raise AppError(403, "SCOPE_DENIED", "branch selection is required")
        return int(branch_id)

    def scoped_entity_ids(self, user: sqlite3.Row, entity: str, branch_id: Any = None) -> set[int] | None:
        if not self.is_branch_manager(user) and branch_id in (None, ""):
            return None
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            parsed_branch = int(branch_id) if branch_id not in (None, "") else None
            return self.branch_store.entity_scope_ids(actor, entity, parsed_branch)
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc

    def require_entity_scope(self, user: sqlite3.Row, entity: str, entity_id: Any) -> None:
        if not self.is_branch_manager(user):
            return
        try:
            allowed = self.branch_store.scope_entity(self.branch_actor(user), entity, int(entity_id))
        except (TypeError, ValueError):
            allowed = False
        if not allowed:
            raise AppError(404, "NOT_FOUND", f"{entity} not found")

    def branch_scope(self, user: sqlite3.Row) -> Dict[str, Any]:
        actor = self.branch_actor(user)
        branches = self.branch_store.branches(actor) if actor is not None else []
        if _staff_teacher_only(user):
            assigned = {
                int(row[0]) for row in self.db.execute(
                    "SELECT branch_id FROM bm_entity_scopes WHERE entity='staff' AND entity_id=? AND tenant_id=?",
                    (int(user["id"]), int(actor.tenant_id) if actor is not None else 1),
                ).fetchall()
            }
            branches = [branch for branch in branches if int(branch["id"]) in assigned]
        return {
            "tenant_id": int(actor.tenant_id) if actor is not None else 1,
            "role": str(user["role"]),
            "branches": branches,
            "branch_manager": self.is_branch_manager(user),
        }

    def public_center_brand(self) -> Dict[str, Any]:
        """Return the active tenant's non-secret public identity for the shell and invoices."""
        return self.branch_store.public_brand()

    def update_center_brand(self, user: sqlite3.Row, payload: Mapping[str, Any]) -> Dict[str, Any]:
        if str(user["role"]).upper() != "ADMIN":
            raise AppError(403, "FORBIDDEN", "center branding requires admin scope")
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "tenant scope is unavailable")
        try:
            result = self.branch_store.update_brand(actor, payload)
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc
        except ValueError as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(user["id"], "UPDATE", "tenant_brand", actor.tenant_id, {})
        return result

    def branch_admin_list(self, user: sqlite3.Row) -> List[Dict[str, Any]]:
        if str(user["role"]).upper() != "ADMIN":
            raise AppError(403, "FORBIDDEN", "branch administration requires admin scope")
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            return self.branch_store.all_branches(actor)
        except ScopeDenied as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc

    def create_branch(self, user: sqlite3.Row, payload: Mapping[str, Any]) -> Dict[str, Any]:
        if str(user["role"]).upper() != "ADMIN":
            raise AppError(403, "FORBIDDEN", "branch administration requires admin scope")
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            row = self.branch_store.create_branch(
                actor,
                code=clean_text(payload.get("code"), 64),
                name=clean_text(payload.get("name"), 160),
            )
        except ScopeDenied as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except ValueError as exc:
            message = str(exc)
            raise AppError(409 if "already exists" in message else 400, "DUPLICATE_BRANCH" if "already exists" in message else "VALIDATION_ERROR", message) from exc
        self.audit(user["id"], "CREATE", "branch", row["id"], {"code": row["code"]})
        return row

    def update_branch(self, user: sqlite3.Row, branch_id: Any, payload: Mapping[str, Any]) -> Dict[str, Any]:
        if str(user["role"]).upper() != "ADMIN":
            raise AppError(403, "FORBIDDEN", "branch administration requires admin scope")
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            row = self.branch_store.update_branch(
                actor,
                int(branch_id),
                name=payload.get("name"),
                status=payload.get("status"),
            )
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        except ScopeDenied as exc:
            raise AppError(404, "NOT_FOUND", "branch not found") from exc
        self.audit(user["id"], "UPDATE", "branch", row["id"], {"status": row["status"]})
        return row

    def delete_branch(self, user: sqlite3.Row, branch_id: Any) -> Dict[str, Any]:
        if str(user["role"]).upper() != "ADMIN":
            raise AppError(403, "FORBIDDEN", "branch administration requires admin scope")
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            result = self.branch_store.delete_branch(actor, int(branch_id))
        except ScopeDenied as exc:
            raise AppError(404, "NOT_FOUND", "branch not found") from exc
        except ValueError as exc:
            raise AppError(409, "BRANCH_IN_USE", str(exc)) from exc
        self.audit(user["id"], "DELETE", "branch", int(branch_id), {})
        return result

    def branch_records(self, user: sqlite3.Row, query: str = "", branch_id: Any = None) -> List[Dict[str, Any]]:
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            parsed_branch = int(branch_id) if branch_id not in (None, "") else None
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "branch_id must be numeric") from exc
        try:
            return self.branch_store.list_records(actor, query=clean_text(query, 160), branch_id=parsed_branch)
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc

    def add_branch_record(self, user: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            branch_id = int(payload.get("branch_id"))
            record_id = self.branch_store.create(actor, branch_id=branch_id, label=clean_text(payload.get("label"), 160), value=clean_text(payload.get("value", ""), 1000))
            return self.branch_store.read(actor, record_id)
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc
        except ValueError as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def update_branch_record(self, user: sqlite3.Row, record_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            parsed = int(record_id)
            self.branch_store.update(actor, parsed, label=payload.get("label"), value=payload.get("value"))
            return self.branch_store.read(actor, parsed)
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def delete_branch_record(self, user: sqlite3.Row, record_id: Any) -> Dict[str, Any]:
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        try:
            self.branch_store.delete(actor, int(record_id))
            return {"id": int(record_id), "deleted": True}
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc

    def bulk_update_branch_records(self, user: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        actor = self.branch_actor(user)
        if actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
        raw_ids = payload.get("record_ids")
        if not isinstance(raw_ids, list) or not raw_ids:
            raise AppError(400, "VALIDATION_ERROR", "record_ids must be a non-empty list")
        try:
            ids = [int(value) for value in raw_ids]
            self.branch_store.bulk_update(actor, ids, value=clean_text(payload.get("value", ""), 1000))
            return {"record_ids": ids, "updated": len(ids)}
        except ScopeDenied as exc:
            raise AppError(403, "SCOPE_DENIED", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def scope_report_rows(self, user: sqlite3.Row, entity: str, rows: Iterable[Mapping[str, Any]]) -> List[Dict[str, Any]]:
        """Filter report rows through authenticated branch mappings.

        Report adapters expose different keys. Missing or unmapped scope is
        hidden for branch managers; no client supplied branch/tenant value is
        trusted. ADMIN/STAFF retain the existing report result.
        """
        materialized = [dict(row) for row in rows]
        if not self.is_branch_manager(user):
            return materialized
        kind = str(entity or "").lower()
        if "student" in kind or "enroll" in kind or "attendance" in kind or "birth" in kind:
            domain, table, key_columns, db_column = "student", "students", ("student_code", "ma_hoc_sinh"), "student_code"
        elif "class" in kind or "schedule" in kind or "allocation" in kind or "diligence" in kind:
            domain, table, key_columns, db_column = "class", "classes", ("class_code", "ma_lop"), "code"
        elif "finance" in kind or "bill" in kind or "revenue" in kind or "payment" in kind or "contract" in kind:
            domain, table, key_columns, db_column = "report", "finance_bills", ("invoice_code", "hoa_don", "contract_code"), "invoice_code"
        else:
            return []
        actor = self.branch_actor(user)
        if actor is None:
            return []
        allowed: List[Dict[str, Any]] = []
        for row in materialized:
            candidate = row.get("id")
            if candidate in (None, ""):
                lookup = next((row.get(key) for key in key_columns if row.get(key) not in (None, "")), None)
                if lookup not in (None, ""):
                    found = self.db.execute(f"SELECT id FROM {table} WHERE {db_column}=? LIMIT 1", (str(lookup),)).fetchone()
                    candidate = found[0] if found else None
            try:
                if candidate is not None and self.branch_store.scope_entity(actor, domain, int(candidate)):
                    allowed.append(row)
            except (TypeError, ValueError, ScopeDenied):
                continue
        return allowed

    def register_module(self, name: str, *, module: Any = None, metadata: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
        """Record a module registration without exposing internal paths.

        Worker ``register(app_or_router, service)`` hooks may call this after
        they install schema/seed/route adapters.  The HTTP shell remains the
        compatibility boundary; metadata is intentionally small and sanitized.
        """
        key = clean_text(name, 120) or "unnamed"
        value: Dict[str, Any] = {"name": key, "registered": True}
        if metadata:
            for field in ("routes", "source", "status", "schema", "seed"):
                if field in metadata:
                    value[field] = metadata[field]
        self.module_registry[key] = value
        return value

    def _autoload_modules(self) -> None:
        """Safely call optional worker module registration hooks.

        Modules are imported independently.  A broken optional lane cannot
        prevent the core Center EDU service from starting.  Existing explicit
        imports remain authoritative for compatibility; this loader adds the
        registry seam for workers that expose ``register``.
        """
        modules_dir = ROOT / "modules"
        if not modules_dir.is_dir():
            return
        for path in sorted(modules_dir.glob("*.py")):
            # Test helpers live beside production lane modules so workers can
            # keep focused coverage local.  They are never production
            # registration units: importing one during service startup can
            # pull unittest-only dependencies and create a misleading
            # LOAD_ERROR in the module registry.  Keep the autoloader
            # fail-soft for optional production modules while excluding these
            # explicitly named test files.
            if path.name.startswith("_") or path.name.startswith("test_"):
                continue
            name = path.stem
            import_name = f"modules.{name}"
            try:
                module = importlib.import_module(import_name)
                hook = getattr(module, "register", None)
                if not callable(hook):
                    self.module_registry[name] = {
                        "name": name,
                        "registered": False,
                        "status": "NO_REGISTER_HOOK",
                    }
                    continue
                result = hook(self, self)
                metadata = result if isinstance(result, Mapping) else {}
                self.register_module(name, module=module, metadata=metadata)
            except Exception as exc:  # pragma: no cover - exercised via focused loader test
                message = f"{type(exc).__name__}: {exc}"
                self.module_load_errors[name] = message[:300]
                # Keep sanitized diagnostics available to health/debug views;
                # never include tracebacks, environment values or secrets.
                self.module_registry[name] = {
                    "name": name,
                    "registered": False,
                    "status": "LOAD_ERROR",
                    "error": message[:300],
                }
                MODULE_LOG.warning("optional module %s skipped: %s", name, message[:300])

    def frontend_module_names(self) -> List[str]:
        """Return the allowlisted browser module filenames.

        Only direct ``static/modules/*.js`` files are returned.  This keeps
        the endpoint same-origin and prevents arbitrary filesystem disclosure.
        """
        if not (STATIC_DIR / "modules").is_dir():
            return []
        return sorted(
            path.name
            for path in (STATIC_DIR / "modules").glob("*.js")
            if path.is_file() and re.fullmatch(r"[A-Za-z0-9_.-]+\.js", path.name)
        )

    def _w6_spec(self, route: str) -> Dict[str, Any]:
        """Adapt a W6 RouteContract to the generated-screen view model."""
        contract = W6_CONTRACTS.get(route)
        if contract is None:
            raise AppError(404, "SCREEN_SPEC_NOT_FOUND", "screen contract not found")
        # W6 owns a few utility routes that are rendered by the shared local
        # screen engine.  Their durable fields remain the local contract, but
        # the observed navigation chrome (tabs, controls, action labels and
        # table headings) is already captured in the sanitized screen-spec
        # artifact.  Expose that shape here so the common wrapper can apply it
        # once instead of every lane reimplementing the same parity logic.
        observed = self._screen_specs().get(route, {})
        local_columns = list(contract.columns)
        observed_columns = list(observed.get("columns") or []) if isinstance(observed, Mapping) else []
        if observed_columns:
            keys = [key for key, _label in local_columns]
            columns = []
            for index, item in enumerate(observed_columns):
                label = str(item.get("label") or "") if isinstance(item, Mapping) else str(item)
                key = keys[index] if index < len(keys) else f"observed_{index + 1}"
                columns.append({"key": key, "label": label})
        else:
            columns = [{"key": key, "label": label} for key, label in local_columns]
        filters = [dict(item) for item in contract.filters]
        if isinstance(observed, Mapping) and observed.get("filters"):
            # Tenant checkboxes are row controls rather than a filter strip;
            # keep its compact local selector until a dedicated grid renderer
            # owns those controls.  Other utility routes use the full observed
            # list (including placeholders/options) verbatim.
            # The observed artifact contains legacy duplicate text/select
            # nodes for customer-care. The route-owned contract is the
            # transport authority: expose its 14 controls, including the
            # three multi-selects and paired search controls.
            if route == "/cso/customer-care":
                # Keep the paired *_search names as API-only filters; the
                # reference renders one compact control for each multi-select.
                filters = [dict(item) for item in contract.filters if not str(item.get("name", "")).endswith("_search")]
            elif route != "/tenant/config_excel":
                filters = [dict(item) for item in observed.get("filters", []) if isinstance(item, Mapping)]
        buttons = [str(item) for item in (observed.get("buttons") or []) if str(item).strip() and "trung tâm" not in str(item).lower()] if isinstance(observed, Mapping) else []
        if not buttons:
            buttons = ["Thêm mới", "Excel"]
        return {
            "route": route,
            "title": contract.title,
            "entity": contract.entity,
            "columns": columns,
            "filters": filters,
            "tabs": [str(item) for item in (observed.get("tabs") or []) if str(item).strip()] if isinstance(observed, Mapping) else [],
            "buttons": buttons,
            "form": {"fields": [dict(item) for item in contract.fields]},
            "api_status": "LOCAL_CONTRACT",
            "runtime_status": "SOURCE_PRESENT",
        }

    def _w6_rows(self, route: str, query: str = "", *, role: str, filters: Mapping[str, Any] | None = None) -> List[Dict[str, Any]]:
        if list_w6_records is None:
            return []
        selected_filters = dict(filters or {})
        if query:
            selected_filters["q"] = query
        rows = list_w6_records(self.db, route, selected_filters, role=role)
        return [{"id": row["id"], "route": route, "data": row["data"],
                 "created_at": row.get("created_at", ""), "updated_at": row.get("updated_at", ""),
                 "version": row.get("version", 1)}
                for row in rows]

    def _ensure_rich_domain_backfill(self) -> None:
        """Backfill durable demo domains after a code upgrade.

        ``seed`` intentionally exits when a database already has users.  The
        customer-facing rich demo must still converge after restart, so this
        method is idempotent and inserts only missing synthetic rows.  It is
        disabled for ordinary tests and production-shaped databases.
        """
        if self.production or os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() not in {"1", "true", "yes", "on"}:
            return
        admin = self.db.execute("SELECT id FROM users WHERE username='admin' LIMIT 1").fetchone()
        if admin is None:
            return
        admin_id = admin["id"]
        # Customer-facing rich demo identities are natural Vietnamese labels;
        # retain the stable usernames/password contract used by local tests.
        self.db.execute("UPDATE users SET full_name=? WHERE username='admin' AND full_name='Center Administrator'", ("Nguyễn Ngọc Mai",))
        self.db.execute("UPDATE users SET full_name=? WHERE username='staff' AND full_name='Academic Staff'", ("Trần Thu Hà",))
        self.db.execute("UPDATE users SET full_name=? WHERE username='teacher' AND full_name='Demo Teacher'", ("Ms Nga",))
        self.db.execute("UPDATE users SET full_name=? WHERE username='student' AND full_name='Demo Student'", ("Nguyễn Minh Anh",))
        demo_password = os.environ.get("CENTER_EDU_DEMO_PASSWORD", "replace-before-first-start")
        teacher_names = [
            "Ms Nga", "Nguyễn Văn Cường", "Lê Quốc Bảo", "Trần Minh Anh", "Phạm Bảo Ánh",
            "Nguyễn Thị Huyền Trúc", "Nguyễn Trung Dũng", "Trần Thị Hoài Phượng", "Nguyễn Phương Linh",
            "Phạm Vinh Tiến", "Đặng Thu Hà", "Vũ Minh Khôi",
        ]
        staff_names = [
            "Trần Thu Hà", "Nguyễn Mai Anh", "Lê Hoàng Anh", "Phạm Thùy Dương", "Trần Minh Tú",
            "Bùi Linh Trang", "Phùng Kim Ngân", "Phạm Ngọc Anh", "Nguyễn Thu Ba", "Phạm Thị Du",
        ]
        # Keep at least twelve teachers and ten staff accounts, including
        # active teachers that can be assigned to live classes.
        teacher_count = self.db.execute("SELECT COUNT(*) FROM users WHERE role='TEACHER'").fetchone()[0]
        for index in range(teacher_count + 1, 13):
            username = f"teacher{index:02d}"
            try:
                self.db.execute(
                    "INSERT INTO users(username,email,full_name,password_hash,role,phone,date_of_birth,gender,nationality,account_code,permissions_json,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)",
                    (username, f"{username}@demo.center.edu.vn", f"Giáo viên Demo {index:02d}", password_hash(demo_password), "TEACHER",
                     f"0901{index:06d}", f"198{index % 10}-{(index % 9) + 1:02d}-15", "F" if index % 2 else "M",
                     ["Vietnamese", "American", "British"][index % 3], f"GV-{index:04d}", json.dumps(["Teacher", "Xem danh sách lớp"], ensure_ascii=False)),
                )
            except sqlite3.IntegrityError:
                continue
        for position, row in enumerate(self.db.execute("SELECT id,username,full_name FROM users WHERE role='TEACHER' AND (username='teacher' OR username GLOB 'teacher[0-9]*') ORDER BY id").fetchall()):
            if str(row["full_name"] or "").startswith(("Demo ", "Giáo viên Demo")) or row["username"] == "teacher":
                self.db.execute("UPDATE users SET full_name=? WHERE id=?", (teacher_names[position % len(teacher_names)], row["id"]))
        staff_count = self.db.execute("SELECT COUNT(*) FROM users WHERE role='STAFF'").fetchone()[0]
        for index in range(staff_count + 1, 11):
            username = f"staff{index:02d}"
            try:
                self.db.execute(
                    "INSERT INTO users(username,email,full_name,password_hash,role,phone,date_of_birth,gender,nationality,account_code,permissions_json,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)",
                    (username, f"{username}@demo.center.edu.vn", f"Nhân viên Demo {index:02d}", password_hash(demo_password), "STAFF",
                     f"0902{index:06d}", f"199{index % 10}-{(index % 9) + 1:02d}-20", "F" if index % 2 else "M", "Vietnamese",
                     f"NV-{index:04d}", json.dumps(["Staff", "Xem báo cáo"], ensure_ascii=False)),
                )
            except sqlite3.IntegrityError:
                continue
        for position, row in enumerate(self.db.execute("SELECT id,username,full_name FROM users WHERE role='STAFF' AND (username='staff' OR username GLOB 'staff[0-9]*') ORDER BY id").fetchall()):
            if str(row["full_name"] or "").startswith(("Academic Staff", "Nhân viên Demo")) or row["username"] == "staff":
                self.db.execute("UPDATE users SET full_name=? WHERE id=?", (staff_names[position % len(staff_names)], row["id"]))
        # Converge the first rich-demo seed batch as well.  The initial seed
        # predates the natural Vietnamese identity contract and may already
        # have durable rows, so this is an idempotent presentation cleanup
        # limited to exact scaffold markers.  IDs and relationships stay
        # unchanged; user-created names are not matched by these prefixes.
        natural_names = [
            "Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy",
            "Võ Ngọc Mai", "Đặng Nhật Minh", "Bùi Thu Hà", "Phan Đức Anh",
            "Hoàng Yến Nhi", "Đỗ Quang Huy", "Nguyễn Thảo Vy", "Trần Gia Bảo",
            "Lê Minh Khang", "Phạm Ngọc Hân", "Vũ Thanh Tùng", "Đinh Hà My",
            "Nguyễn Hải Đăng", "Trương Tú Anh", "Huỳnh Anh Khoa", "Mai Phương Thảo",
        ]
        for index, row in enumerate(self.db.execute("SELECT id,invoice_code,contract_code,customer_name,sales_owner,employee,note FROM finance_bills ORDER BY id").fetchall(), start=1):
            if not any(str(row[key] or "").startswith(prefix) for key in ("invoice_code", "contract_code", "customer_name", "sales_owner", "employee", "note") for prefix in ("DEMO-", "Demo ", "Academic Team", "Dữ liệu demo")):
                continue
            invoice_code = str(row["invoice_code"] or "")
            contract_code = str(row["contract_code"] or "")
            if invoice_code.startswith("DEMO-INV-"):
                invoice_code = invoice_code.replace("DEMO-INV-", "HD-INV-", 1)
            if contract_code.startswith("DEMO-CONTRACT-"):
                contract_code = contract_code.replace("DEMO-CONTRACT-", "HD-", 1)
            customer = natural_names[(index - 1) % len(natural_names)] if str(row["customer_name"] or "").startswith("Demo ") else row["customer_name"]
            sales = "Nguyễn Ngọc Mai" if str(row["sales_owner"] or "") == "Academic Team" else row["sales_owner"]
            employee = "Nguyễn Ngọc Mai" if str(row["employee"] or "") == "Academic Team" else row["employee"]
            note = "" if str(row["note"] or "").startswith("Dữ liệu demo") else row["note"]
            self.db.execute("UPDATE finance_bills SET invoice_code=?,contract_code=?,customer_name=?,sales_owner=?,employee=?,note=? WHERE id=?", (invoice_code, contract_code, customer, sales, employee, note, row["id"]))
        for row in self.db.execute("SELECT id,contract_code,sales_owner,note FROM finance_contracts ORDER BY id").fetchall():
            code = str(row["contract_code"] or "")
            sales = "Nguyễn Ngọc Mai" if str(row["sales_owner"] or "") == "Academic Team" else row["sales_owner"]
            note = "Hợp đồng học phí theo lộ trình" if str(row["note"] or "").startswith("Dữ liệu demo") else row["note"]
            new_code = code.replace("DEMO-CONTRACT-", "HD-", 1) if code.startswith("DEMO-CONTRACT-") else code
            if new_code != code or sales != row["sales_owner"] or note != row["note"]:
                self.db.execute("UPDATE finance_contracts SET contract_code=?,sales_owner=?,note=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?", (new_code, sales, note, row["id"]))
        # Durable references use the same contract code in enrollment records;
        # reconcile only the known synthetic prefix after the contract update.
        for table in ("enrollment_confirmations",):
            try:
                self.db.execute(f"UPDATE {table} SET contract_code=REPLACE(contract_code,'DEMO-CONTRACT-','HD-') WHERE contract_code LIKE 'DEMO-CONTRACT-%'")
            except sqlite3.OperationalError:
                pass
        self.db.execute("UPDATE finance_catalog_items SET item_code=REPLACE(item_code,'DEMO-ITEM-','VAT-PHAM-'), name=CASE WHEN name='Gói học phí Demo' THEN 'Gói học phí tiêu chuẩn' ELSE name END WHERE item_code LIKE 'DEMO-ITEM-%' OR name='Gói học phí Demo'")
        self.db.execute("UPDATE finance_transfers SET transfer_code=REPLACE(transfer_code,'CN-DEMO-','CN-EDU-'), note='' WHERE transfer_code LIKE 'CN-DEMO-%' OR note LIKE 'Dữ liệu demo%'")
        teacher_ids = [row["id"] for row in self.db.execute("SELECT id FROM users WHERE role='TEACHER' AND active=1 ORDER BY id").fetchall()]
        if teacher_ids:
            for offset, row in enumerate(self.db.execute("SELECT id FROM classes ORDER BY id").fetchall()):
                self.db.execute("UPDATE classes SET teacher_id=? WHERE id=?", (teacher_ids[offset % len(teacher_ids)], row["id"]))
        class_names = [
            "Starters 1", "IELTS 6.5 tối 2-4-6", "Tiếng Anh giao tiếp tối", "Foundation buổi sáng",
            "IELTS mục tiêu 6.5", "Tiếng Anh thiếu nhi", "Pre IELTS cuối tuần", "Lớp nền tảng 3",
        ]
        for position, row in enumerate(self.db.execute("SELECT id,code FROM classes WHERE code LIKE 'DEMO-CLASS-%' ORDER BY id").fetchall()):
            new_code = class_names[position % len(class_names)]
            if position >= len(class_names):
                new_code = f"{new_code} {position + 1}"
            if self.db.execute("SELECT 1 FROM classes WHERE code=? AND id<>?", (new_code, row["id"])).fetchone():
                new_code = f"{new_code} {row['id']}"
            self.db.execute("UPDATE classes SET code=? WHERE id=?", (new_code, row["id"]))
            self.db.execute("UPDATE students SET class_codes=REPLACE(class_codes,?,?) WHERE class_codes LIKE ?", (row["code"], new_code, f"%{row['code']}%"))
        # Existing databases can have been created before rich-demo mode was
        # enabled.  Converge their student directory before seeding dependent
        # domains (parents, contracts and transfers).  The one-time seed path
        # already creates these rows for a fresh rich DB; this idempotent block
        # repairs only the missing tail on an older compact DB.
        student_count = self.db.execute("SELECT COUNT(*) FROM students").fetchone()[0]
        if student_count < 80:
            class_codes = [row["code"] for row in self.db.execute("SELECT code FROM classes ORDER BY id").fetchall()]
            for index in range(student_count + 1, 81):
                code = f"HV-DEMO-{index:03d}"
                if self.db.execute("SELECT 1 FROM students WHERE student_code=?", (code,)).fetchone():
                    continue
                class_code = class_codes[(index - 1) % len(class_codes)] if class_codes else ""
                self.db.execute(
                    "INSERT OR IGNORE INTO students(student_code,identifier,full_name,email,phone,sales_rep,gender,class_codes,school,referral_source,status,enrollment_year) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (code, f"ID-DEMO-{index:03d}", f"Demo Learner {index:03d}",
                     f"learner{index:03d}@demo.center.edu.vn", f"0900{index:06d}", "Demo Sales",
                     "F" if index % 2 else "M", class_code, "Demo School",
                     ["Website", "Referral", "Event"][index % 3],
                     ["ACTIVE", "PAUSED", "GRADUATED"][index % 3], 2026),
                )
        # Parent records are explicit so the student directory can join and
        # filter them without relying on denormalized display-only fields.
        students = self.db.execute("SELECT id,student_code,full_name FROM students ORDER BY id").fetchall()
        # Rich demo presentation uses plausible Vietnamese identities so
        # customer-facing screens do not expose scaffold labels.  Only rows
        # generated by the demo seed are changed; user-created identities are
        # preserved across restarts.
        demo_student_names = [
            "Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy",
            "Võ Ngọc Mai", "Đặng Nhật Minh", "Bùi Thu Hà", "Phan Đức Anh",
            "Hoàng Yến Nhi", "Đỗ Quang Huy", "Nguyễn Thảo Vy", "Trần Gia Bảo",
            "Lê Minh Khang", "Phạm Ngọc Hân", "Vũ Thanh Tùng", "Đinh Hà My",
            "Nguyễn Hải Đăng", "Trương Tú Anh", "Huỳnh Anh Khoa", "Mai Phương Thảo",
            "Cao Minh Quân", "Dương Khánh An", "Ngô Bảo Châu", "Lý Hoàng Long",
            "Đào Ngọc Ánh", "Phạm Tuấn Kiệt", "Nguyễn Hà Linh", "Trần Đức Minh",
            "Lê Quỳnh Chi", "Võ Thành Đạt", "Bùi Minh Thư", "Phan Nhật Nam",
            "Hoàng Minh Châu", "Đỗ Anh Tú", "Nguyễn Phúc An", "Trần Ngọc Diệp",
            "Lê Quốc Bảo", "Phạm Thanh Vân", "Vũ Minh Khôi", "Đinh Ngọc Lan",
        ]
        for index, row in enumerate(students):
            if str(row["full_name"] or "").startswith("Demo ") or str(row["student_code"] or "").startswith("HV-DEMO-"):
                name = demo_student_names[index % len(demo_student_names)]
                code = f"HV-EDU-{index + 1:03d}"
                self.db.execute(
                    "UPDATE students SET student_code=?,full_name=?,identifier=?,phone=?,note=? WHERE id=?",
                    (code, name, f"EDU-{index + 1:04d}", f"090{index + 1:07d}", "Học viên đang theo học tại trung tâm", row["id"]),
                )
        students = self.db.execute("SELECT id,student_code,full_name FROM students ORDER BY id").fetchall()
        for index, student in enumerate(students, start=1):
            code = f"PH-{student['student_code']}"
            if self.db.execute("SELECT 1 FROM parents WHERE parent_code=?", (code,)).fetchone():
                continue
            self.db.execute(
                "INSERT INTO parents(parent_code,full_name,phone,email,relationship,student_id,status) VALUES(?,?,?,?,?,?,?)",
                (code, f"Phụ huynh {student['full_name']}", f"0918{index:06d}", f"parent{index:03d}@demo.center.edu.vn", "Phụ huynh", student["id"], "ACTIVE"),
            )
        # Rich mode can be enabled after a compact database was created (the
        # focused tests deliberately do this).  Converge the finance source
        # tables before reconciling contracts so finance reports have durable
        # local rows on both fresh and upgraded demo databases.  Rows are
        # deterministic and idempotent; existing user-created invoices and
        # revenue definitions are preserved.
        existing_bill_count = self.db.execute("SELECT COUNT(*) FROM finance_bills").fetchone()[0]
        if existing_bill_count < 70:
            demo_names = [
                "Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy",
                "Võ Ngọc Mai", "Đặng Nhật Minh", "Bùi Thu Hà", "Phan Đức Anh",
                "Hoàng Yến Nhi", "Đỗ Quang Huy", "Nguyễn Thảo Vy", "Trần Gia Bảo",
                "Lê Minh Khang", "Phạm Ngọc Hân", "Vũ Thanh Tùng", "Đinh Hà My",
            ]
            class_codes = [row["code"] for row in self.db.execute("SELECT code FROM classes ORDER BY id").fetchall()]
            class_code = class_codes[0] if class_codes else ""
            for index in range(1, 71):
                invoice_code = f"HD-{index:04d}"
                if self.db.execute("SELECT 1 FROM finance_bills WHERE invoice_code=?", (invoice_code,)).fetchone():
                    continue
                customer = demo_names[(index - 1) % len(demo_names)]
                amount = 750000 + index * 12500
                status = ("CONFIRMED", "PENDING", "REJECTED")[index % 3]
                self.db.execute(
                    "INSERT INTO finance_bills(invoice_code,contract_code,class_code,subject,customer_name,payment_amount,sales_owner,created_by,center,branch,employee,confirmation_status,payment_method,note,invoice_date) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (invoice_code, f"HD-{index:04d}", class_code, "Học phí", customer,
                     amount, "Nguyễn Ngọc Mai", admin_id, "Center EDU", f"Chi nhánh {(index % 4) + 1}",
                     "Nguyễn Ngọc Mai", status, "Chuyển khoản", "", f"2026-10-{((index - 1) % 28) + 1:02d}"),
                )
        revenue_defs = (
            ("TUITION", "Học phí khóa học", 3000000),
            ("MATERIAL", "Vật phẩm học tập", 250000),
            ("REGISTRATION", "Phí ghi danh", 500000),
            ("MAKEUP", "Phí học bù", 150000),
        )
        for code, name, amount in revenue_defs:
            if self.db.execute("SELECT 1 FROM finance_revenues WHERE code=?", (code,)).fetchone():
                continue
            self.db.execute(
                "INSERT INTO finance_revenues(code,name,status,price,discount_type,discount_value,amount_due,center,note,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)",
                (code, name, "ACTIVE", amount, "FIXED", 0, amount, "Center EDU", "", admin_id),
            )
        # Contracts reconcile the durable invoice stream. Existing contract
        # codes are reused; no bill is deleted or overwritten.
        bills = self.db.execute("SELECT * FROM finance_bills WHERE contract_code<>'' ORDER BY id").fetchall()
        first_student = students[0]["id"] if students else None
        first_class = self.db.execute("SELECT id FROM classes ORDER BY id LIMIT 1").fetchone()
        for index, bill in enumerate(bills, start=1):
            code = str(bill["contract_code"] or f"DEMO-CONTRACT-{index:03d}")
            if self.db.execute("SELECT 1 FROM finance_contracts WHERE contract_code=?", (code,)).fetchone():
                continue
            student = students[(index - 1) % len(students)] if students else None
            class_row = self.db.execute("SELECT id,course_id FROM classes WHERE code=? LIMIT 1", (bill["class_code"],)).fetchone() if bill["class_code"] else None
            class_row = class_row or first_class
            course_id = class_row["course_id"] if class_row and "course_id" in class_row.keys() else None
            amount = float(bill["payment_amount"] or 0)
            paid = amount if bill["confirmation_status"] == "CONFIRMED" else (amount * 0.5 if bill["confirmation_status"] == "PENDING" else 0)
            total = round(amount * 1.2, 2)
            debt = max(0.0, total - paid)
            payment_status = "PAID" if debt == 0 else ("PARTIAL" if paid else "PENDING")
            self.db.execute(
                "INSERT INTO finance_contracts(contract_code,student_id,class_id,course_id,package_name,created_date,expiry_date,total_amount,paid_amount,debt_amount,sales_owner,created_by,payment_status,contract_status,note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (code, student["id"] if student else first_student, class_row["id"] if class_row else None, course_id,
                 str(bill["subject"] or "Gói học phí"), str(bill["invoice_date"] or "2026-10-01"), "2027-10-01", total, paid, debt,
                 str(bill["sales_owner"] or "Nguyễn Ngọc Mai"), bill["created_by"] or admin_id, payment_status, "ACTIVE", "Hợp đồng học phí theo lộ trình"),
            )
        # A small database used by focused smoke tests may have fewer bills;
        # still provide the minimum domain volume promised by the demo.
        existing_contracts = self.db.execute("SELECT COUNT(*) FROM finance_contracts").fetchone()[0]
        # The observed contract table has 86 local-demo records.  Keep this
        # volume deterministic and isolated to RICH_DEMO so pagination and
        # summary cards exercise the same scale without importing reference
        # identities or rows.
        for index in range(existing_contracts + 1, 87):
            code = f"DEMO-CONTRACT-{index:03d}"
            if self.db.execute("SELECT 1 FROM finance_contracts WHERE contract_code=?", (code,)).fetchone():
                continue
            student = students[(index - 1) % len(students)] if students else None
            class_row = self.db.execute("SELECT id,course_id FROM classes ORDER BY id LIMIT 1").fetchone()
            total = 3000000 + index * 25000
            paid = total if index % 3 == 0 else round(total * 0.5, 2)
            self.db.execute(
                "INSERT INTO finance_contracts(contract_code,student_id,class_id,course_id,package_name,created_date,expiry_date,total_amount,paid_amount,debt_amount,sales_owner,created_by,payment_status,contract_status,note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (code, student["id"] if student else None, class_row["id"] if class_row else None, class_row["course_id"] if class_row else None,
                 "Gói học phí tiêu chuẩn", f"2026-{((index - 1) % 9) + 1:02d}-01", "2027-12-31", total, paid, max(0, total - paid), "Nguyễn Ngọc Mai", admin_id,
                 "PAID" if paid == total else "PARTIAL", "ACTIVE", "Hợp đồng học phí theo lộ trình"),
            )
        # Keep a local catalogue for the contract create form.  This is
        # synthetic product data, separate from reference APIs and customer
        # data, and idempotent across restarts.
        catalog_count = self.db.execute("SELECT COUNT(*) FROM finance_catalog_items").fetchone()[0]
        if catalog_count == 0:
            courses = self.db.execute("SELECT id,code,name FROM courses ORDER BY id").fetchall()
            for index, course in enumerate(courses, start=1):
                self.db.execute(
                    "INSERT OR IGNORE INTO finance_catalog_items(item_code,item_type,name,course_id,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?,?)",
                    (f"COURSE-{course['code']}", "COURSE", course["name"], course["id"], "Khóa", 3000000 + index * 250000, 60, "ACTIVE"),
                )
            for index, (name, item_type, unit_price, unit) in enumerate((
                ("Gói học phí Demo", "PACKET", 4500000, "Gói"),
                ("Sách giáo trình", "PRODUCT", 250000, "Vật phẩm"),
                ("Phí kiểm tra đầu vào", "CHARGE", 150000, "Khoản thu"),
            ), start=1):
                self.db.execute(
                    "INSERT OR IGNORE INTO finance_catalog_items(item_code,item_type,name,unit_price,unit,status) VALUES(?,?,?,?,?,?)",
                    (f"DEMO-ITEM-{index:02d}", item_type, name, unit_price, unit, "ACTIVE"),
                )
        if self.db.execute("SELECT COUNT(*) FROM finance_transfers").fetchone()[0] == 0:
            contract_rows = self.db.execute("SELECT id,contract_code,student_id,course_id,total_amount FROM finance_contracts ORDER BY id LIMIT 15").fetchall()
            student_rows = self.db.execute("SELECT id FROM students ORDER BY id").fetchall()
            for index, contract in enumerate(contract_rows, start=1):
                if len(student_rows) < 2:
                    break
                from_student = contract["student_id"] or student_rows[(index - 1) % len(student_rows)]["id"]
                to_student = student_rows[index % len(student_rows)]["id"]
                if to_student == from_student:
                    to_student = student_rows[(index + 1) % len(student_rows)]["id"]
                self.db.execute(
                    "INSERT OR IGNORE INTO finance_transfers(transfer_code,transfer_date,from_student_id,to_student_id,contract_id,course_id,amount_received,note,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)",
                    (f"CN-DEMO-{index:03d}", f"2026-10-{((index - 1) % 20) + 1:02d}", from_student, to_student, contract["id"], contract["course_id"], float(contract["total_amount"] or 0), "Dữ liệu demo tổng hợp", ["PENDING", "PROCESSED", "CANCELLED"][index % 3], admin_id),
                )
        if self.db.execute("SELECT COUNT(*) FROM finance_item_exports").fetchone()[0] == 0:
            item_rows = self.db.execute("SELECT id,fullname,sale_price FROM finance_items ORDER BY id LIMIT 10").fetchall()
            export_student_rows = self.db.execute("SELECT full_name FROM students ORDER BY id LIMIT 10").fetchall()
            staff_rows = self.db.execute("SELECT full_name FROM users WHERE role='STAFF' ORDER BY id LIMIT 10").fetchall()
            export_reasons = ["Bán ra ngoài", "Quà tặng", "Hỏng/mất"]
            for index, item in enumerate(item_rows, start=1):
                if not export_student_rows or not staff_rows:
                    break
                staff_name = staff_rows[(index - 1) % len(staff_rows)]["full_name"]
                customer_name = export_student_rows[(index - 1) % len(export_student_rows)]["full_name"]
                unit_price = float(item["sale_price"] or 0)
                discount = 0.0
                self.db.execute(
                    "INSERT OR IGNORE INTO finance_item_exports(export_code,branch,export_date,staff_name,customer_name,invoice_code,reason,item_id,item_name,quantity,total_quantity,unit_price,discount,total_amount,status,created_by,deleted_at,deleted_by) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        f"PXK-DEMO-{index:03d}", "Trung tâm CenterOnline - Demo", f"2026-10-{((index - 1) % 20) + 1:02d}T10:00:00",
                        staff_name, customer_name, f"DEMO-CS4-HD-{index:02d}", export_reasons[index % len(export_reasons)],
                        item["id"], item["fullname"], 1, 1, unit_price, discount, unit_price - discount, "Đã xuất kho",
                        admin_id, f"2026-10-{((index - 1) % 20) + 1:02d}T10:05:00", admin_id,
                    ),
                )
        if self.db.execute("SELECT COUNT(*) FROM finance_contract_bill_deletions").fetchone()[0] == 0:
            deletion_source_rows = self.db.execute(
                "SELECT c.contract_code,c.total_amount,c.paid_amount,c.debt_amount,c.payment_status,c.contract_status,s.full_name AS student_name,s.student_code,c.created_date "
                "FROM finance_contracts c LEFT JOIN students s ON s.id=c.student_id ORDER BY c.id LIMIT 10"
            ).fetchall()
            delete_reasons = ["Khách hàng huỷ hợp đồng", "Nhập sai thông tin hợp đồng", "Trùng hợp đồng"]
            for index, row in enumerate(deletion_source_rows, start=1):
                self.db.execute(
                    "INSERT OR IGNORE INTO finance_contract_bill_deletions(contract_code,branch,customer_name,customer_code,customer_date,paid_amount,due_amount,payment_status,contract_status,delete_note,deleted_by,deleted_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        row["contract_code"], "Trung tâm CenterOnline - Demo", row["student_name"] or "", row["student_code"] or "",
                        row["created_date"] or "", float(row["paid_amount"] or 0), float(row["debt_amount"] or 0),
                        row["payment_status"] or "PENDING", "CANCELLED", delete_reasons[index % len(delete_reasons)],
                        admin_id, f"2026-10-{((index - 1) % 20) + 1:02d}T11:00:00",
                    ),
                )
        # Converge rich-demo CRM prospects to the observed customer-facing
        # contract. Existing synthetic placeholders are replaced with natural
        # Vietnamese names and all newly observed fields; user-created rows
        # retain their own identity. This remains idempotent across restarts.
        vietnamese_names = [
            "Nguyễn Minh Anh", "Trần Hoàng Nam", "Lê Khánh Linh", "Phạm Gia Huy",
            "Võ Ngọc Mai", "Đặng Nhật Minh", "Bùi Thu Hà", "Phan Đức Anh",
            "Hoàng Yến Nhi", "Đỗ Quang Huy", "Nguyễn Thảo Vy", "Trần Gia Bảo",
            "Lê Minh Khang", "Phạm Ngọc Hân", "Vũ Thanh Tùng", "Đinh Hà My",
            "Nguyễn Hải Đăng", "Trương Tú Anh", "Huỳnh Anh Khoa", "Mai Phương Thảo",
            "Cao Minh Quân", "Dương Khánh An", "Ngô Bảo Châu", "Lý Hoàng Long",
            "Đào Ngọc Ánh", "Phạm Tuấn Kiệt", "Nguyễn Hà Linh", "Trần Đức Minh",
            "Lê Quỳnh Chi", "Võ Thành Đạt", "Bùi Minh Thư", "Phan Nhật Nam",
            "Hoàng Minh Châu", "Đỗ Anh Tú", "Nguyễn Phúc An", "Trần Ngọc Diệp",
            "Lê Quốc Bảo", "Phạm Thanh Vân", "Vũ Minh Khôi", "Đinh Ngọc Lan",
            "Nguyễn Anh Duy", "Trương Minh Tâm", "Huỳnh Gia Linh", "Mai Hoàng Sơn",
            "Cao Bảo Ngọc", "Dương Minh Đức",
        ]
        potential_statuses = (["NEW"] * 10) + (["CONTACTED"] * 7) + (["CONVERTED"] * 27) + (["LOST"] * 2)
        branches = ["Cơ sở Quận 1", "Cơ sở Cầu Giấy", "Cơ sở Bình Thạnh", "Cơ sở Hải Châu"]
        sale_names = ["Nguyễn Ngọc Mai", "Lê Hoàng Anh", "Trần Minh Tú", "Phạm Thùy Dương"]
        course_names = ["IELTS Foundation", "Tiếng Anh giao tiếp", "IELTS Target 6.5", "Tiếng Anh thiếu nhi"]
        current_potential = self.db.execute("SELECT * FROM potential_customers ORDER BY id").fetchall()
        for index, row in enumerate(current_potential, start=1):
            if str(row["customer_code"]).startswith("LEAD-DEMO-") or str(row["full_name"]).startswith("Demo Prospect"):
                self.db.execute(
                    "UPDATE potential_customers SET customer_code=?,full_name=?,phone=?,email=?,source=?,status=?,sale_owner=?,sale_assistant=?,date_of_birth=?,branch=?,tag=?,care_course=?,interested_course=?,test_appointment=?,test_score=?,trial_status=?,care_progress=?,note=? WHERE id=?",
                    (f"KH-TIEM-{index:04d}", vietnamese_names[(index - 1) % len(vietnamese_names)], f"09{12000000 + index:08d}", f"khachhang{index:04d}@demo.center.edu.vn", ["Website", "Facebook", "Giới thiệu", "Sự kiện"][index % 4], potential_statuses[min(index - 1, len(potential_statuses) - 1)], sale_names[index % len(sale_names)], sale_names[(index + 1) % len(sale_names)],
                     f"19{88 + (index % 12):02d}-{(index % 12) + 1:02d}-{(index % 25) + 1:02d}", branches[index % len(branches)], "⭐" if index % 3 == 0 else "", course_names[index % len(course_names)], course_names[(index + 1) % len(course_names)], f"2026-{(index % 11) + 1:02d}-{(index % 24) + 1:02d}" if index % 4 else None, round(5.0 + (index % 51) / 10, 1) if index % 4 else None, "Đã đăng ký" if index % 3 == 0 else ("Đang chờ" if index % 3 == 1 else ""), f"{(index % 5) + 1}/5", "Đang theo dõi", row["id"]),
                )
            else:
                # Existing rows without scaffold markers may be user-created.
                # Leave their empty fields untouched across rich-demo restarts.
                pass
        existing_potential = self.db.execute("SELECT COUNT(*) FROM potential_customers").fetchone()[0]
        for index in range(existing_potential + 1, len(vietnamese_names) + 1):
            self.db.execute(
                "INSERT INTO potential_customers(customer_code,full_name,phone,email,source,status,sale_owner,sale_assistant,interest,note,date_of_birth,branch,tag,care_course,interested_course,test_appointment,test_score,trial_status,care_progress) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (f"KH-TIEM-{index:04d}", vietnamese_names[index - 1], f"09{12000000 + index:08d}", f"khachhang{index:04d}@demo.center.edu.vn", ["Website", "Facebook", "Giới thiệu", "Sự kiện"][index % 4], potential_statuses[index - 1], sale_names[index % len(sale_names)], sale_names[(index + 1) % len(sale_names)], course_names[index % len(course_names)], "Đang theo dõi", f"19{88 + (index % 12):02d}-{(index % 12) + 1:02d}-{(index % 25) + 1:02d}", branches[index % len(branches)], "⭐" if index % 3 == 0 else "", course_names[index % len(course_names)], course_names[(index + 1) % len(course_names)], f"2026-{(index % 11) + 1:02d}-{(index % 24) + 1:02d}" if index % 4 else None, round(5.0 + (index % 51) / 10, 1) if index % 4 else None, "Đã đăng ký" if index % 3 == 0 else ("Đang chờ" if index % 3 == 1 else ""), f"{(index % 5) + 1}/5"),
            )
        # Seed the local successful-care KPI with durable follow-up events so
        # the UI derives its value from persisted records, not a hard-coded label.
        success_events = self.db.execute("SELECT COUNT(*) FROM potential_customer_followups WHERE outcome='Chăm sóc thành công'").fetchone()[0]
        potential_rows = self.db.execute("SELECT id FROM potential_customers ORDER BY id LIMIT 46").fetchall()
        if success_events < 43 and potential_rows:
            for event_index in range(success_events, 43):
                customer_id = potential_rows[event_index % len(potential_rows)]["id"]
                self.db.execute(
                    "INSERT INTO potential_customer_followups(potential_customer_id,action_type,outcome,note,next_follow_up_at,created_by) VALUES(?,?,?,?,?,?)",
                    (customer_id, "CALL", "Chăm sóc thành công", "Đã tư vấn và ghi nhận nhu cầu học tập.", None, admin_id),
                )
        # Class-post events are explicit persisted activity, separate from
        # class membership.  Seed a small local-only set for the rich demo so
        # the report exercises its real event join; ordinary databases remain
        # empty and therefore truthfully report NO_DATA.
        if self.db.execute("SELECT COUNT(*) FROM class_post_events").fetchone()[0] == 0:
            class_rows_for_posts = self.db.execute(
                "SELECT id FROM classes ORDER BY id LIMIT 10"
            ).fetchall()
            author_ids = [row["id"] for row in self.db.execute(
                "SELECT id FROM users WHERE role IN ('ADMIN','STAFF','TEACHER') AND active=1 ORDER BY id"
            ).fetchall()]
            if class_rows_for_posts and author_ids:
                for post_index, class_row in enumerate(class_rows_for_posts, start=1):
                    self.db.execute(
                        "INSERT INTO class_post_events(class_id,author_id,content,status,posted_at) VALUES(?,?,?,?,?)",
                        (class_row["id"], author_ids[(post_index - 1) % len(author_ids)],
                         f"Cập nhật nội dung buổi học {post_index}", "PUBLISHED",
                         f"2026-10-{((post_index - 1) % 20) + 1:02d} 18:00:00"),
                    )
        self.db.commit()

    def _ensure_generated_demo_records(self) -> None:
        """Backfill rich synthetic rows on databases seeded before screen wave.

        Existing demo databases already contain users and therefore skip the
        one-time seed path.  Keep those databases useful after a code upgrade
        by adding rows only when a generated route has fewer than twelve
        records.  This never touches domain tables or reference data.
        """
        if self.production or os.environ.get("CENTER_EDU_RICH_DEMO", "").strip().lower() not in {"1", "true", "yes", "on"}:
            return
        admin = self.db.execute("SELECT id FROM users WHERE username='admin' LIMIT 1").fetchone()
        if admin is None:
            return
        generated_natural_names = TRAINING_NATURAL_NAMES
        specs = self._screen_specs()
        for route, spec in specs.items():
            count = self.db.execute("SELECT COUNT(*) FROM generated_screen_records WHERE route=? AND deleted_at IS NULL", (route,)).fetchone()[0]
            if count >= 12:
                continue
            fields = []
            seen = set()
            for item in (spec.get("columns", []) if isinstance(spec, dict) else []):
                if isinstance(item, dict):
                    key = str(item.get("key") or "").strip()
                    if key and key.lower() != "no" and key not in seen:
                        seen.add(key); fields.append(item)
            form = spec.get("form") if isinstance(spec, dict) else {}
            for item in (form.get("fields", []) if isinstance(form, dict) else []):
                if isinstance(item, dict):
                    key = str(item.get("name") or "").strip()
                    if key and key.lower() != "no" and key not in seen:
                        seen.add(key); fields.append(item)
            for row_number in range(count + 1, 13):
                data = {}
                for field in fields:
                    key = str(field.get("key") or field.get("name") or "").strip()
                    label = str(field.get("label") or key).strip()
                    lower = f"{label} {key}".lower()
                    options = field.get("options") if isinstance(field.get("options"), list) else []
                    route_value = training_seed_value(route, key, row_number)
                    if route_value is None:
                        route_value = generated_route_seed_value(route, key, row_number)
                    if route_value is not None:
                        value = route_value
                    elif options:
                        value = str(options[(row_number - 1) % len(options)])
                    elif "email" in lower:
                        value = f"demo{row_number:02d}@center.edu.vn"
                    elif any(token in lower for token in ("phone", "điện thoại", "số điện thoại")):
                        value = f"090{row_number:07d}"
                    elif any(token in lower for token in ("date", "ngày", "thời gian")):
                        value = f"2026-{((row_number - 1) % 9) + 1:02d}-{((row_number - 1) % 27) + 1:02d}"
                    elif any(token in lower for token in ("status", "trạng thái")):
                        value = ["Đang hoạt động", "Đang xử lý", "Đã hoàn thành"][(row_number - 1) % 3]
                    elif any(token in lower for token in ("mã", "code", "id", "invoice")):
                        value = f"DEMO-{row_number:03d}"
                    elif str(field.get("type") or "").lower() in {"number", "integer"}:
                        value = row_number * 10
                    else:
                        value = f"{label or 'Bản ghi'} Demo {row_number:02d}"
                    data[key] = value
                if not data:
                    data["name"] = f"Bản ghi Demo {row_number:02d}"
                self.db.execute("INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)", (route, json.dumps(data, ensure_ascii=False, sort_keys=True), admin[0]))
        # Existing generated rows were created by the earlier screen engine
        # and therefore bypass the backfill above.  Rewrite only exact engine
        # markers, preserving row IDs, route keys and any user-entered values.
        for row in self.db.execute("SELECT id,route,data_json FROM generated_screen_records WHERE deleted_at IS NULL").fetchall():
            try:
                payload = json.loads(row["data_json"] or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                continue
            changed = False
            for key, value in list(payload.items()):
                text = str(value or "")
                route_seed = generated_route_seed_value(row["route"], key, int(row["id"]))
                route_marker = bool(re.search(r"Demo\s*\d{1,3}|^Bản ghi\s+Demo|^Dữ liệu demo", text, re.IGNORECASE))
                if route_seed is not None and route_marker:
                    payload[key] = route_seed
                    changed = True
                    continue
                # Older route rows used generic labels (for example
                # ``Lượt xem Demo 01``). Repair only those generated markers;
                # persisted/user-entered values remain untouched.
                if row["route"] in {"/training/absent-v2", "/training/event"}:
                    # Older generated rows prefixed the display label (for
                    # example ``Lượt xem Demo 01``) rather than ending with
                    # the marker. Treat either shape as an engine marker so
                    # rich-demo backfill removes every synthetic label while
                    # preserving user-entered content.
                    marker = bool(re.search(r"(?:^| )Demo \d{2}(?:$|\s)", text))
                    generic_status = text in {"Đang hoạt động", "Đang xử lý", "Đã hoàn thành"}
                    if marker or generic_status:
                        route = row["route"]
                        if route == "/training/absent-v2":
                            if key in {"hoc_vien", "student_name", "student_id"}:
                                payload[key] = generated_natural_names[(int(row["id"]) - 1) % len(generated_natural_names)]
                            elif key in {"buoi_nghi", "session_name"}:
                                payload[key] = f"Buổi {((int(row['id']) - 1) % 6) + 1} · {((int(row['id']) - 1) % 20) + 1:02d}/11/2026"
                            elif key in {"ly_do", "reason"}:
                                payload[key] = ["Sức khỏe", "Gia đình", "Lịch cá nhân", "Công việc"][(int(row["id"]) - 1) % 4]
                            elif key in {"trang_thai", "status"}:
                                payload[key] = ["Chưa phê duyệt", "Đồng ý", "Từ chối", "Hủy", "Nhận thông tin"][(int(row["id"]) - 1) % 5]
                            else:
                                payload[key] = ""
                        else:
                            if key in {"luot_xem", "views", "view_count"}:
                                payload[key] = int(row["id"]) * 7
                            elif key in {"noi_dung", "description", "content", "title"}:
                                payload[key] = ["Workshop kỹ năng học tập", "Ngày hội trải nghiệm tiếng Anh", "Tọa đàm định hướng lộ trình"][(int(row["id"]) - 1) % 3]
                            elif key in {"a_xem_a_gui", "sent", "viewed_sent", "read_sent"}:
                                payload[key] = f"{(int(row['id']) % 8) + 2}/12"
                            elif key in {"trang_thai", "status"}:
                                payload[key] = "Đã gửi" if int(row["id"]) % 2 == 0 else "Chưa gửi"
                            else:
                                payload[key] = ""
                        changed = True
                        continue
                if text.startswith("Demo ") or text.startswith("Giáo viên Demo") or text.startswith("Học viên Demo"):
                    payload[key] = generated_natural_names[(int(row["id"]) + len(key)) % len(generated_natural_names)]
                    changed = True
                elif text.startswith("Dữ liệu demo"):
                    payload[key] = ""
                    changed = True
                elif text.startswith("DEMO-"):
                    prefix = "HD-" if "contract" in key.lower() or "invoice" in key.lower() else "MS-"
                    payload[key] = f"{prefix}{int(row['id']):04d}"
                    changed = True
                elif text == "Chưa cập nhật":
                    payload[key] = ""
                    changed = True
            if changed:
                self.db.execute("UPDATE generated_screen_records SET data_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (json.dumps(payload, ensure_ascii=False, sort_keys=True), row["id"]))
        self.db.commit()

    @staticmethod
    def _screen_specs() -> Dict[str, Dict[str, Any]]:
        """Load generated contracts without treating them as reference APIs."""
        path = ROOT / "screen_specs" / "reference-screen-specs.json"
        try:
            if load_specs is not None:
                return load_specs(path)
            value = json.loads(path.read_text(encoding="utf-8"))
            return {str(item["route"]): item for item in value.get("screens", []) if isinstance(item, dict) and item.get("route")}
        except (OSError, ValueError, json.JSONDecodeError):
            return {}

    def screen_specs(self, actor: sqlite3.Row, route: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        if route and route in self.w6_routes:
            return [self._w6_spec(route)]
        specs = list(self._screen_specs().values())
        if route:
            specs = [item for item in specs if item.get("route") == route]
        # The reference post editor stores its rich-text body outside the
        # scraped input list. Expose the body in the local write contract so
        # the create form can persist an actual post rather than a file label.
        specs = [
            {**item, "form": {**item.get("form", {}), "fields": [
                *item.get("form", {}).get("fields", []),
                {"name": "content", "label": "Nội dung", "type": "textarea", "required": True, "source_status": "LOCAL_EXTENSION"},
            ]}} if item.get("route") == "/training/post" else item
            for item in specs
        ]
        material_fields = [
            {"name": "name", "label": "Tên tài liệu", "type": "text", "required": True, "source_status": "LOCAL_EXTENSION"},
            {"name": "category", "label": "Danh mục", "type": "select", "required": False, "source_status": "LOCAL_EXTENSION"},
            {"name": "subject", "label": "Môn học", "type": "text", "required": False, "source_status": "LOCAL_EXTENSION"},
            {"name": "status", "label": "Trạng thái", "type": "select", "required": False, "source_status": "LOCAL_EXTENSION"},
            {"name": "material_url", "label": "Liên kết tài liệu", "type": "url", "required": False, "source_status": "LOCAL_EXTENSION"},
        ]
        specs = [
            {**item, "title": "Tài liệu", "form": {**item.get("form", {}), "fields": material_fields}}
            if item.get("route") in {"/training/elearn/topic", "/training/elearn/exam_first_test"} else item
            for item in specs
        ]
        # The public link and registration count are server-owned values. The
        # observed admin popup edits the form definition, not those columns.
        specs = [
            {**item, "form": {**item.get("form", {}), "fields": [
                {**field, "label": {
                    "image": "Ảnh", "code": "Mã form", "fullname": "Tiêu đề",
                    "description": "Mô tả", "number_of_people": "Đăng ký tối đa",
                    "cost": "Chi phí", "status": "Kích hoạt",
                }.get(field.get("name"), field.get("label"))}
                for field in item.get("form", {}).get("fields", [])
            ] + [{"name": "content", "label": "Nội dung", "type": "richtext", "required": False, "source_status": "LOCAL_EXTENSION"}]}}
            if item.get("route") == "/crm/event2/index" else item
            for item in specs
        ]
        return [self._screen_form_contract(item) for item in specs]

    @staticmethod
    def _screen_form_contract(spec: Dict[str, Any]) -> Dict[str, Any]:
        """Expose the localized promotion form as the write API contract."""
        route = str(spec.get("route") or "")
        if route != "/crm/discount" or CRMRoutesStore is None:
            return spec
        try:
            contract = CRMRoutesStore.contract(route)
        except (KeyError, ValueError):
            return spec

        result = dict(spec)
        form = dict(spec.get("form") or {})
        fields: List[Dict[str, Any]] = []
        for source in contract.get("fields", []):
            if not isinstance(source, Mapping):
                continue
            field = {
                "name": str(source.get("name") or ""),
                "label": str(source.get("label") or ""),
                "type": str(source.get("kind") or "text"),
                "required": bool(source.get("required")),
                "options": list(source.get("options") or []),
                "source_status": "LOCAL_PRODUCT_CONTRACT",
            }
            for key in ("default_value", "hint", "multiple", "wide"):
                if key in source:
                    field[key] = source[key]
            if field["type"] == "number":
                field.update({"min": 0, "step": 1})
            if field["name"] == "note":
                field.update({"type": "textarea", "wide": True})
            fields.append(field)

        for field in fields:
            if field.get("name") == "item_detail":
                field["options"] = []
            elif field.get("name") == "center_name":
                field["type"] = "center-tree"
        form["fields"] = fields
        form["create_title"] = "Tạo ưu đãi"
        form["edit_title"] = "Cập nhật ưu đãi"
        result["form"] = form
        result["api_status"] = "LOCAL_PRODUCT_CONTRACT"
        result["form_status"] = "LOCAL_PRODUCT_CONTRACT"
        return result

    def _screen_spec(self, actor: sqlite3.Row, route: str) -> Dict[str, Any]:
        spec = next(iter(self.screen_specs(actor, route)), None)
        if spec is None:
            raise AppError(404, "SCREEN_SPEC_NOT_FOUND", "screen contract not found")
        return spec

    @staticmethod
    def _generated_record_id(value: Any) -> Optional[int]:
        if isinstance(value, bool):
            return None
        if isinstance(value, float) and not value.is_integer():
            return None
        try:
            parsed = int(value)
        except (TypeError, ValueError, OverflowError):
            return None
        return parsed if 0 < parsed <= 9223372036854775807 else None

    @staticmethod
    def _teacher_scoped_generated_absence(actor: sqlite3.Row) -> bool:
        if actor["role"] == "TEACHER":
            return True
        if actor["role"] != "STAFF":
            return False
        groups = set(staff_permission_groups(actor))
        return "Giáo viên" in groups and not groups.intersection({"Quản lý đào tạo", "Đào tạo không ghi danh"})

    @staticmethod
    def _require_generated_training_write(actor: sqlite3.Row, route: str) -> None:
        if not route.startswith("/training/") or actor["role"] == "ADMIN":
            return
        if actor["role"] == "STAFF" and set(staff_permission_groups(actor)).intersection({
            "Quản lý đào tạo", "Đào tạo không ghi danh",
        }):
            return
        raise AppError(403, "FORBIDDEN", "Tài khoản không có quyền ghi dữ liệu đào tạo")

    def _validate_generated_absence(self, data: Dict[str, Any], *, require_active_enrollment: bool) -> None:
        student_id = self._generated_record_id(data.get("student_id"))
        class_id = self._generated_record_id(data.get("class_id"))
        if student_id is None or class_id is None:
            raise AppError(400, "VALIDATION_ERROR", "Chọn học viên và lớp học hợp lệ")
        student = self.db.execute("SELECT id FROM students WHERE id=?", (student_id,)).fetchone()
        classroom = self.db.execute("SELECT id FROM classes WHERE id=?", (class_id,)).fetchone()
        if student is None or classroom is None:
            raise AppError(400, "VALIDATION_ERROR", "Học viên hoặc lớp học không tồn tại")
        enrollment_sql = "SELECT 1 FROM enrollments WHERE student_id=? AND class_id=?"
        if require_active_enrollment:
            enrollment_sql += " AND status='ENROLLED'"
        if self.db.execute(enrollment_sql + " LIMIT 1", (student_id, class_id)).fetchone() is None:
            raise AppError(400, "VALIDATION_ERROR", "Học viên chưa được ghi danh vào lớp đã chọn")
        from_date = self._date(data.get("from_date"), "from_date")
        to_date = self._date(data.get("to_date"), "to_date")
        if from_date > to_date:
            raise AppError(400, "VALIDATION_ERROR", "Đến ngày phải từ ngày bắt đầu trở đi")
        data.update({"student_id": student_id, "class_id": class_id,
                     "from_date": from_date, "to_date": to_date})

    def _generated_absence_display_data(
        self, data: Mapping[str, Any], record: Optional[Mapping[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Resolve the IDs used by the absence form into safe table labels."""
        result = dict(data)
        student_id = self._generated_record_id(data.get("student_id"))
        class_id = self._generated_record_id(data.get("class_id"))
        student = self.db.execute(
            "SELECT full_name,student_code,date_of_birth FROM students WHERE id=?", (student_id,),
        ).fetchone() if student_id is not None else None
        classroom = self.db.execute(
            "SELECT name,code FROM classes WHERE id=?", (class_id,),
        ).fetchone() if class_id is not None else None
        if student is not None:
            result.update({
                "student_name": student["full_name"] or "",
                "student_code": student["student_code"] or "",
                "date_of_birth": student["date_of_birth"] or "",
            })
        if classroom is not None:
            result.update({
                "class_name": classroom["name"] or classroom["code"] or "",
                "class_code": classroom["code"] or "",
            })
        def date_label(value: Any) -> str:
            raw = str(value or "").strip()
            try:
                return dt.date.fromisoformat(raw).strftime("%d/%m/%Y")
            except ValueError:
                return raw

        start = str(data.get("from_date") or "").strip()
        end = str(data.get("to_date") or "").strip()
        start_label, end_label = date_label(start), date_label(end)
        period = start_label if start and start == end else " - ".join(
            item for item in (start_label, end_label) if item
        )
        sessions: List[str] = []
        if class_id is not None and start and end:
            scheduled = self.db.execute(
                "SELECT t.session_date,t.start_time,t.end_time,c.name AS class_name,c.code AS class_code,co.name AS course_name "
                "FROM timetable_sessions t JOIN classes c ON c.id=t.class_id "
                "JOIN courses co ON co.id=c.course_id "
                "WHERE t.class_id=? AND t.session_date BETWEEN ? AND ? AND t.status<>'CANCELLED' "
                "ORDER BY t.session_date,t.start_time,t.id",
                (class_id, start, end),
            ).fetchall()
            weekdays = ("Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật")
            for session in scheduled:
                session_date = str(session["session_date"] or "")
                try:
                    parsed_date = dt.date.fromisoformat(session_date)
                    date_text = parsed_date.strftime("%d/%m/%Y")
                    weekday = weekdays[parsed_date.weekday()]
                except ValueError:
                    date_text, weekday = session_date, ""
                class_label = session["class_name"] or session["class_code"] or ""
                course_label = session["course_name"] or ""
                title = " · ".join(item for item in (course_label, class_label) if item)
                hours = " - ".join(item for item in (session["start_time"], session["end_time"]) if item)
                date_label = ", ".join(item for item in (weekday, date_text) if item)
                sessions.append(" | ".join(item for item in (title, hours, date_label) if item))
        result["session_name"] = "\n".join(sessions) or data.get("session_name") or data.get("buoi_nghi") or "\n".join(
            item for item in (result.get("class_name") or result.get("class_code") or "", period) if item
        )
        result["status"] = data.get("status") or data.get("trang_thai") or "Chưa phê duyệt"
        result["comment"] = data.get("comment") or data.get("binh_luan") or ""
        result["reason"] = data.get("reason") or data.get("ly_do") or ""
        if record is not None:
            creator_name = str(record["created_by_name"] or "")
            result["created_by_name"] = creator_name
            result["created_at"] = str(record["created_at"] or "")
            record_id = self._generated_record_id(record["id"])
            if record_id is not None:
                status_event = self.db.execute(
                    "SELECT u.full_name AS actor_name,a.created_at FROM audit_events a "
                    "LEFT JOIN users u ON u.id=a.actor_id "
                    "WHERE a.entity='generated_screen_record' AND a.entity_id=? AND a.action='ABSENCE_STATUS_CHANGED' "
                    "ORDER BY a.id DESC LIMIT 1",
                    (str(record_id),),
                ).fetchone()
                if status_event is not None:
                    result["status_updated_by_name"] = status_event["actor_name"] or "Tài khoản đã xóa"
                    result["status_updated_at"] = status_event["created_at"] or ""
                else:
                    result["status_updated_by_name"] = creator_name or "Tài khoản đã xóa"
                    result["status_updated_at"] = str(record["created_at"] or "")
                comment_event = self.db.execute(
                    "SELECT a.id,a.created_at,u.full_name AS actor_name,x.id AS attachment_id,x.file_name AS attachment_name "
                    "FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id "
                    "LEFT JOIN training_absence_comment_attachments x ON x.audit_event_id=a.id "
                    "WHERE a.entity='generated_screen_record' AND a.entity_id=? AND a.action='ABSENCE_COMMENT_ADDED' "
                    "ORDER BY a.id DESC LIMIT 1",
                    (str(record_id),),
                ).fetchone()
                if comment_event is not None:
                    result["comment_updated_by_name"] = comment_event["actor_name"] or "Tài khoản đã xóa"
                    result["comment_updated_at"] = comment_event["created_at"] or ""
                    if comment_event["attachment_id"] is not None:
                        result["comment_attachment_id"] = comment_event["attachment_id"]
                        result["comment_attachment_name"] = comment_event["attachment_name"] or "Tệp đính kèm"
        return result

    def _teacher_can_read_generated_absence(self, actor: sqlite3.Row, data: Mapping[str, Any]) -> bool:
        student_id = self._generated_record_id(data.get("student_id"))
        class_id = self._generated_record_id(data.get("class_id"))
        if student_id is None or class_id is None:
            return False
        if self.db.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND class_id=? LIMIT 1",
            (student_id, class_id),
        ).fetchone() is None:
            return False
        params = self._teacher_filter_params(int(actor["id"]), include_class_teacher=True)
        sql = "SELECT 1 FROM classes c WHERE c.id=? AND " + self._teacher_class_filter_sql("c") + " LIMIT 1"
        return self.db.execute(sql, (class_id, *params)).fetchone() is not None

    def generated_screen(self, actor: sqlite3.Row, route: str, query: str = "", filters: Mapping[str, Any] | None = None) -> Dict[str, Any]:
        if route in self.w6_routes:
            try:
                rows = self._w6_rows(route, query, role=actor["role"], filters=filters)
            except PermissionError as exc:
                raise AppError(403, "FORBIDDEN", str(exc)) from exc
            return {"spec": self._w6_spec(route), "records": rows, "total": len(rows),
                    "contract_status": "LOCAL_CONTRACT"}
        spec = self._screen_spec(actor, route)
        query_text = clean_text(query, 160).lower()
        rows = self.db.execute(
            "SELECT g.id,g.route,g.data_json,g.created_by,g.created_at,g.updated_at,g.version,u.full_name AS created_by_name "
            "FROM generated_screen_records g LEFT JOIN users u ON u.id=g.created_by "
            "WHERE g.route=? AND g.deleted_at IS NULL ORDER BY g.id",
            (route,),
        ).fetchall()
        output: List[Dict[str, Any]] = []
        for row in rows:
            try:
                data = json.loads(row["data_json"])
            except (TypeError, ValueError, json.JSONDecodeError):
                data = {}
            if not isinstance(data, dict):
                data = {}
            if route == "/training/absent-v2" and self._teacher_scoped_generated_absence(actor):
                if not self._teacher_can_read_generated_absence(actor, data):
                    continue
            if route == "/training/absent-v2" and actor["role"] == "STUDENT":
                student_id = self._generated_record_id(data.get("student_id"))
                owns_student = student_id is not None and self.db.execute(
                    "SELECT 1 FROM students WHERE id=? AND user_id=? LIMIT 1",
                    (student_id, actor["id"]),
                ).fetchone() is not None
                if not owns_student:
                    continue
            display_data = self._generated_display_data(spec, data)
            if route == "/training/absent-v2":
                display_data.update(self._generated_absence_display_data(data, row))
            if route == "/crm/event2/index":
                count = self.db.execute(
                    "SELECT COUNT(*) FROM registration_form_submissions WHERE form_id=?", (row["id"],)
                ).fetchone()[0]
                display_data.update({
                    "luot_ang_ky": count,
                    "noi_dung": data.get("fullname") or data.get("title") or "",
                    "trang_thai": "Đang kích hoạt" if self._registration_form_active(data) else "Đã dừng",
                    "ang_ky_toi_a": data.get("number_of_people") or "",
                    "link_ang_ky": f"/get_form_register/{row['id']}",
                })
            if query_text and query_text not in json.dumps(display_data, ensure_ascii=False).lower():
                continue
            # Keep the persisted form payload in ``data`` for CRUD/edit
            # compatibility. Consumers that render observed table columns use
            # the additive ``display_data`` projection.
            output.append({"id": row["id"], "route": route, "data": data,
                           "display_data": display_data,
                           "created_at": row["created_at"], "updated_at": row["updated_at"],
                           "version": row["version"] if "version" in row.keys() else 1})
        return {"spec": spec, "records": output, "total": len(output),
                "contract_status": spec.get("api_status", "INFERRED_LOCAL_CONTRACT")}

    @staticmethod
    def _registration_form_active(data: Mapping[str, Any]) -> bool:
        return str(data.get("status", "")).strip().lower() in {"1", "on", "true", "đang kích hoạt", "active"}

    def public_registration_form(self, form_id: Any) -> Dict[str, Any]:
        try:
            parsed_id = int(form_id)
        except (TypeError, ValueError) as exc:
            raise AppError(404, "NOT_FOUND", "Không tìm thấy form đăng ký") from exc
        row = self.db.execute(
            "SELECT data_json FROM generated_screen_records WHERE id=? AND route='/crm/event2/index' AND deleted_at IS NULL",
            (parsed_id,),
        ).fetchone()
        if row is None:
            raise AppError(404, "NOT_FOUND", "Không tìm thấy form đăng ký")
        try:
            data = json.loads(row["data_json"])
        except (ValueError, TypeError):
            data = {}
        if not isinstance(data, dict):
            data = {}
        count = self.db.execute(
            "SELECT COUNT(*) FROM registration_form_submissions WHERE form_id=?", (parsed_id,)
        ).fetchone()[0]
        try:
            limit = int(data.get("number_of_people") or 0)
        except (TypeError, ValueError):
            limit = 0
        closed_reason = ""
        today = dt.date.today()
        for key, before, reason in (
            ("register_open_at", True, "Chưa đến thời gian đăng ký"),
            ("register_closed_at", False, "Đã hết thời gian đăng ký"),
        ):
            raw_date = str(data.get(key) or "").strip()
            if not raw_date:
                continue
            try:
                bound = dt.date.fromisoformat(raw_date[:10])
            except ValueError:
                try:
                    bound = dt.datetime.strptime(raw_date[:10], "%d/%m/%Y").date()
                except ValueError:
                    closed_reason = "Thời gian đăng ký chưa hợp lệ"
                    break
            if (before and today < bound) or (not before and today > bound):
                closed_reason = reason
                break
        courses = rows_dict(self.db.execute(
            "SELECT id,name FROM courses WHERE active=1 ORDER BY name"
        ).fetchall())
        branch = self.db.execute(
            "SELECT name FROM bm_branches WHERE id=? AND status='active'", (data.get("branch_id"),)
        ).fetchone()
        if branch is None and not closed_reason:
            closed_reason = "Form chưa có chi nhánh nhận đăng ký"
        return {
            "id": parsed_id,
            "title": str(data.get("fullname") or data.get("title") or "Form đăng ký"),
            "description": str(data.get("description") or ""),
            "content": str(data.get("content") or ""),
            "image": str(data.get("image") or ""),
            "active": self._registration_form_active(data),
            "full": bool(limit and count >= limit),
            "closed_reason": closed_reason,
            "center_name": str(branch["name"]) if branch else "",
            "courses": courses,
        }

    def submit_registration_form(self, form_id: Any, payload: Mapping[str, Any]) -> Dict[str, Any]:
        form = self.public_registration_form(form_id)
        if not form["active"]:
            raise AppError(409, "FORM_CLOSED", "Form đăng ký đã đóng")
        if form["full"]:
            raise AppError(409, "FORM_FULL", "Form đăng ký đã đủ số lượng")
        if form["closed_reason"]:
            raise AppError(409, "FORM_CLOSED", form["closed_reason"])
        name = clean_text(payload.get("fullname"), 160)
        phone = clean_text(payload.get("phone"), 30)
        email = clean_text(payload.get("email"), 254)
        address = clean_text(payload.get("address"), 300)
        schedule = clean_text(payload.get("schedule"), 40)
        digits = re.sub(r"\D", "", phone)
        if not name or not address or not re.fullmatch(r"\+?[0-9 .()-]{9,30}", phone) or not 9 <= len(digits) <= 15 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            raise AppError(400, "VALIDATION_ERROR", "Vui lòng nhập đủ họ tên, điện thoại, email và địa chỉ hợp lệ")
        if schedule not in {"", "Thứ 2 đến Thứ 6", "Thứ 7", "Chủ nhật"}:
            raise AppError(400, "VALIDATION_ERROR", "Lịch học quan tâm không hợp lệ")
        try:
            course_id = int(payload.get("course_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "Vui lòng chọn khóa học") from exc
        course = self.db.execute("SELECT id,name FROM courses WHERE id=? AND active=1", (course_id,)).fetchone()
        if course is None:
            raise AppError(400, "VALIDATION_ERROR", "Khóa học không còn nhận đăng ký")
        form_row = self.db.execute("SELECT data_json FROM generated_screen_records WHERE id=?", (form["id"],)).fetchone()
        form_data = json.loads(form_row["data_json"])
        branch_id = form_data.get("branch_id")
        branch = self.db.execute("SELECT id,tenant_id,name FROM bm_branches WHERE id=? AND status='active'", (branch_id,)).fetchone()
        if branch is None:
            raise AppError(409, "BRANCH_REQUIRED", "Form chưa có chi nhánh nhận đăng ký")
        try:
            customer = self.db.execute(
                "INSERT INTO potential_customers(customer_code,full_name,phone,email,source,status,interest,interested_course,note,branch,branch_id) "
                "VALUES(?,?,?,?,?,'NEW',?,?,?,?,?)",
                ("WEB-" + secrets.token_hex(8).upper(), name, phone, email, "Form đăng ký", course["name"], course["name"], address, branch["name"], branch["id"]),
            )
            self.branch_store.map_entity(entity="potential_customer", entity_id=int(customer.lastrowid), tenant_id=int(branch["tenant_id"]), branch_id=int(branch["id"]), commit=False)
            submission = self.db.execute(
                "INSERT INTO registration_form_submissions(form_id,full_name,phone,email,course_id,schedule,address,potential_customer_id) "
                "VALUES(?,?,?,?,?,?,?,?)",
                (form["id"], name, phone, email, course_id, schedule, address, customer.lastrowid),
            )
            self.audit(None, "CREATE", "registration_form_submission", submission.lastrowid, {"form_id": form["id"]}, commit=False)
            self.db.commit()
        except sqlite3.Error:
            self.db.rollback()
            raise
        return {"id": submission.lastrowid, "message": "Đăng ký thành công"}

    @staticmethod
    def _generated_display_data(spec: Mapping[str, Any], data: Mapping[str, Any]) -> Dict[str, Any]:
        """Project persisted form keys into observed table-column keys.

        Older generated rows were seeded from form fields (for example
        ``title``/``status``), while the observed table contract uses
        transliterated presentation keys (``thong_bao``/``trang_thai``).
        Keep the raw payload intact for edit/CRUD semantics and expose this
        additive projection only to list/export consumers.
        """
        raw = dict(data)
        projected = dict(raw)
        aliases = {
            "thong_bao": ("title", "subject", "name", "content", "description"),
            "noi_dung": ("content", "description", "title", "name", "body"),
            "trang_thai": ("status", "state", "approval_status"),
            "tao_boi": ("created_by", "author", "creator", "created_name"),
            "nguoi_tao": ("created_by", "author", "creator", "created_name"),
            "lop_hoc": ("class_name", "class_code", "class", "course_name"),
            "ngay_tao": ("created_at", "posted_at", "date", "created_date"),
            "chi_nhanh": ("branch", "branch_id", "center", "center_name"),
            "cau_hinh_binh_luan": ("can_comment", "comment_config", "view_comment_type"),
            "a_xem_a_gui": ("viewed_sent", "read_sent", "sent_count", "view_count", "status"),
            "luot_xem": ("view_count", "views", "viewed"),
            "binh_luan": ("comments", "comment_count", "comment"),
            "hanh_ong": ("action", "actions"),
            "cong_cu": ("tools", "action", "actions"),
        }
        fields = []
        form = spec.get("form") if isinstance(spec, Mapping) else None
        if isinstance(form, Mapping):
            fields = [item for item in form.get("fields", []) if isinstance(item, Mapping)]
        for column in spec.get("columns", []) if isinstance(spec, Mapping) else []:
            if not isinstance(column, Mapping):
                continue
            key = str(column.get("key") or "").strip()
            if not key or key.lower() == "no" or projected.get(key) not in (None, ""):
                continue
            candidates = list(aliases.get(key, ()))
            label = str(column.get("label") or "").strip()
            label_key = re.sub(r"[^a-z0-9]+", "_", label.lower()).strip("_")
            if label_key and label_key != key:
                candidates.append(label_key)
            for field in fields:
                for candidate in (field.get("name"), field.get("observed_name"), field.get("label"), field.get("placeholder")):
                    candidate_key = re.sub(r"[^a-z0-9]+", "_", str(candidate or "").lower()).strip("_")
                    if candidate_key and candidate_key == key:
                        candidates.append(str(field.get("name") or ""))
            for candidate in candidates:
                if candidate in raw and raw[candidate] not in (None, ""):
                    projected[key] = raw[candidate]
                    break
        if str(spec.get("route") or "") == "/crm/discount":
            start_date = str(raw.get("start_date") or "").strip()
            end_date = str(raw.get("end_date") or "").strip()
            if start_date or end_date:
                def date_label(value: str) -> str:
                    try:
                        return dt.date.fromisoformat(value[:10]).strftime("%d/%m/%Y")
                    except ValueError:
                        return value
                projected["bat_au_ket_thuc"] = " ".join(
                    part for part in (
                        f"Từ {date_label(start_date)}" if start_date else "",
                        f"Đến {date_label(end_date)}" if end_date else "",
                    ) if part
                )
            discount_type = str(raw.get("discount_type") or "VND")
            try:
                discount_value = float(raw.get("discount_value") or 0)
            except (TypeError, ValueError):
                discount_value = 0
            discount_amount = f"{discount_value:,.2f}" if discount_type == "%" else f"{discount_value:,.0f}"
            gifts = raw.get("item_detail")
            gift_count = len(gifts) if isinstance(gifts, list) else 0
            try:
                gift_value = float(raw.get("total_price_item") or 0)
            except (TypeError, ValueError):
                gift_value = 0
            projected["noi_dung_uu_ai"] = str(raw.get("content") or (
                f"Giảm {discount_amount} {discount_type} Tặng {gift_count} 🎁 (~{gift_value:,.0f} VND)"
            ))
            projected["ma_uu_ai"] = raw.get("code") or raw.get("ma_uu_ai") or ""
            projected["ten_uu_ai"] = raw.get("name") or raw.get("discount_name") or raw.get("ten_uu_ai") or ""
            projected["ap_dung"] = raw.get("apply_type") or raw.get("ap_dung") or ""
            status = str(raw.get("status") or raw.get("status_2") or raw.get("trang_thai") or "Hoạt động")
            projected["trang_thai"] = {
                "ACTIVE": "Đang hoạt động", "1": "Đang hoạt động", "Hoạt động": "Đang hoạt động",
                "INACTIVE": "Tạm khóa", "0": "Tạm khóa", "Đã dừng": "Tạm khóa",
                "PENDING": "Chờ phê duyệt", "2": "Chờ phê duyệt",
            }.get(status, status)
        return projected

    def _care_reference_options(self, actor: sqlite3.Row, route: str) -> Optional[Dict[str, tuple[str, ...]]]:
        if route not in {"/cso/customer-care", "/callcenter/extension", "/callcenter/staff"}:
            return None
        staff = self.staff_options(actor)
        options = {
            "staff_name": tuple(str(row.get("full_name") or row.get("username") or "").strip() for row in staff),
        }
        if route == "/cso/customer-care":
            options["class_name"] = tuple(str(row.get("name") or row.get("code") or "").strip() for row in self.classes(actor))
        return options

    @staticmethod
    def _validate_registration_form_data(data: Dict[str, Any]) -> None:
        for key in ("number_of_people", "cost"):
            raw = str(data.get(key) if data.get(key) is not None else "").strip()
            if raw:
                try:
                    amount = int(raw)
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", f"{key} phải là số nguyên") from exc
                if amount < 0 or (key == "number_of_people" and amount == 0):
                    raise AppError(400, "VALIDATION_ERROR", f"{key} phải lớn hơn 0")
                data[key] = amount
        for key in ("start_at", "end_at", "register_open_at", "register_closed_at"):
            raw = str(data.get(key) or "").strip()
            if not raw:
                continue
            try:
                parsed = dt.date.fromisoformat(raw[:10])
            except ValueError:
                try:
                    parsed = dt.datetime.strptime(raw[:10], "%d/%m/%Y").date()
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", f"{key} không đúng định dạng ngày") from exc
            data[key] = parsed.isoformat()
        for first, second in (("start_at", "end_at"), ("register_open_at", "register_closed_at")):
            if data.get(first) and data.get(second) and data[first] > data[second]:
                raise AppError(400, "VALIDATION_ERROR", "Ngày kết thúc phải sau ngày bắt đầu")
        if data.get("image"):
            data["image"] = validated_avatar_data(data["image"])
        data["status"] = "1" if CenterEduService._registration_form_active(data) else "0"

    def add_generated_record(self, actor: sqlite3.Row, route: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        self._require_generated_training_write(actor, route)
        if route in GENERIC_SCREEN_WRITE_BLOCKED_ROUTES:
            raise AppError(409, "AUTHORITY_BOUNDARY", "use /api/finance/contracts for /sale/contract writes")
        if route in self.w6_routes:
            require_role(actor, "ADMIN", "STAFF")
            if create_w6_record is None:
                raise AppError(503, "MODULE_UNAVAILABLE", "Center lane module is unavailable")
            raw = payload.get("data", payload)
            if not isinstance(raw, dict):
                raise AppError(400, "VALIDATION_ERROR", "data must be an object")
            try:
                return create_w6_record(self.db, route, raw, created_by=actor["id"], role=actor["role"], option_overrides=self._care_reference_options(actor, route))
            except (KeyError, ValueError, PermissionError) as exc:
                raise AppError(400 if not isinstance(exc, PermissionError) else 403, "VALIDATION_ERROR", str(exc)) from exc
        require_role(actor, "ADMIN", "STAFF")
        spec = self._screen_spec(actor, route)
        raw = payload.get("data", payload)
        if not isinstance(raw, dict):
            raise AppError(400, "VALIDATION_ERROR", "data must be an object")
        raw = dict(raw)
        if route == "/crm/discount":
            raw = self._canonicalize_crm_discount_field_aliases(raw)
        if route in {"/training/announcement", "/training/event"}:
            branch_id = self.resolve_branch_id(actor, raw.get("branch_id"))
            if branch_id is not None:
                raw["branch_id"] = branch_id
        allowed = self._screen_allowed_fields(spec)
        unknown = sorted(set(raw) - allowed)
        if unknown:
            raise AppError(400, "VALIDATION_ERROR", "unknown fields: " + ", ".join(unknown))
        data = {key: value for key, value in raw.items() if key in allowed}
        if not data:
            raise AppError(400, "VALIDATION_ERROR", "at least one observed field is required")
        if route == "/training/absent-v2":
            self._validate_generated_absence(data, require_active_enrollment=True)
            data.setdefault("status", "Chưa phê duyệt")
        if route == "/crm/discount":
            data = self._normalize_crm_discount_data(data)
        missing = self._screen_missing_required(spec, data)
        if missing:
            raise AppError(400, "VALIDATION_ERROR", "required fields missing: " + ", ".join(missing))
        self._validate_material_data(route, data)
        if route == "/crm/event2/index":
            branch_id = self.resolve_branch_id(actor, raw.get("branch_id"))
            if branch_id is None:
                raise AppError(409, "BRANCH_REQUIRED", "Chọn chi nhánh trước khi tạo form đăng ký")
            data["branch_id"] = branch_id
            self._validate_registration_form_data(data)
        cur = self.db.execute(
            "INSERT INTO generated_screen_records(route,data_json,created_by) VALUES(?,?,?)",
            (route, json.dumps(data, ensure_ascii=False, sort_keys=True), actor["id"]),
        )
        self.audit(actor["id"], "CREATE", "generated_screen_record", cur.lastrowid, {"route": route})
        row = self.db.execute("SELECT id,route,data_json,created_at,updated_at,version FROM generated_screen_records WHERE id=?", (cur.lastrowid,)).fetchone()
        return self._generated_row(row)

    def update_generated_record(self, actor: sqlite3.Row, route: str, record_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        self._require_generated_training_write(actor, route)
        if route in GENERIC_SCREEN_WRITE_BLOCKED_ROUTES:
            raise AppError(409, "AUTHORITY_BOUNDARY", "use /api/finance/contracts for /sale/contract writes")
        if route in self.w6_routes:
            require_role(actor, "ADMIN", "STAFF")
            if update_w6_record is None:
                raise AppError(503, "MODULE_UNAVAILABLE", "Center lane module is unavailable")
            raw = payload.get("data", payload)
            if not isinstance(raw, dict):
                raise AppError(400, "VALIDATION_ERROR", "data must be an object")
            current = self.db.execute(
                "SELECT * FROM w6_route_records WHERE id=? AND route=? AND deleted_at IS NULL",
                (int(record_id), route),
            ).fetchone()
            if current is None:
                raise AppError(404, "RECORD_NOT_FOUND", "screen record not found")
            token_payload = dict(payload); token_payload.update(raw)
            required_fields = tuple(str(field.get("name")) for field in W6_CONTRACTS[route].fields if field.get("required"))
            version_token, updated_token = check_optimistic_conflict(current, token_payload, required_fields=required_fields)
            try:
                return update_w6_record(
                    self.db, route, int(record_id), raw, role=actor["role"],
                    expected_version=version_token, expected_updated_at=updated_token,
                    full_body=_full_body_without_token(token_payload, required_fields),
                    option_overrides=self._care_reference_options(actor, route),
                )
            except KeyError as exc:
                raise AppError(404, "RECORD_NOT_FOUND", str(exc)) from exc
            except RuntimeError as exc:
                if str(exc) == "CONFLICT":
                    fresh = self.db.execute("SELECT * FROM w6_route_records WHERE id=? AND route=? AND deleted_at IS NULL", (int(record_id), route)).fetchone()
                    raise concurrency_conflict(dict(fresh) if fresh else {"id": int(record_id), "route": route}) from exc
                raise
            except (ValueError, PermissionError) as exc:
                raise AppError(400 if not isinstance(exc, PermissionError) else 403, "VALIDATION_ERROR", str(exc)) from exc
        require_role(actor, "ADMIN", "STAFF")
        spec = self._screen_spec(actor, route)
        try:
            parsed_id = int(record_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
        current = self.db.execute("SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL", (parsed_id, route)).fetchone()
        if current is None:
            raise AppError(404, "RECORD_NOT_FOUND", "screen record not found")
        raw = payload.get("data", payload)
        if not isinstance(raw, dict):
            raise AppError(400, "VALIDATION_ERROR", "data must be an object")
        raw = dict(raw)
        if route == "/crm/discount":
            raw = self._canonicalize_crm_discount_field_aliases(raw)
        token_payload = dict(payload)
        token_payload.update(raw)
        version_token, updated_token = check_optimistic_conflict(
            current, token_payload,
            required_fields=tuple(
                str(field.get("name")) for field in (spec.get("form", {}).get("fields", []) if isinstance(spec.get("form"), dict) else [])
                if isinstance(field, dict) and field.get("required")
            ),
        )
        try:
            previous = json.loads(current["data_json"])
        except (TypeError, ValueError, json.JSONDecodeError):
            previous = {}
        if not isinstance(previous, dict):
            previous = {}
        existing = dict(previous)
        allowed = self._screen_allowed_fields(spec)
        unknown = sorted(set(raw) - allowed)
        if unknown:
            raise AppError(400, "VALIDATION_ERROR", "unknown fields: " + ", ".join(unknown))
        existing.update({key: value for key, value in raw.items() if key in allowed})
        if route == "/training/absent-v2":
            self._validate_generated_absence(
                existing,
                require_active_enrollment=(
                    self._generated_record_id(existing.get("student_id")) != self._generated_record_id(
                        previous.get("student_id")
                    ) or self._generated_record_id(existing.get("class_id")) != self._generated_record_id(
                        previous.get("class_id")
                    )
                ),
            )
        if route == "/crm/discount":
            existing = self._normalize_crm_discount_data(existing)
        if route in {"/training/announcement", "/training/event"}:
            branch_id = self.resolve_branch_id(actor, existing.get("branch_id"))
            if branch_id is not None:
                existing["branch_id"] = branch_id
        missing = self._screen_missing_required(spec, existing)
        if missing:
            raise AppError(400, "VALIDATION_ERROR", "required fields missing: " + ", ".join(missing))
        self._validate_material_data(route, existing)
        if route == "/crm/event2/index":
            branch_id = self.resolve_branch_id(actor, existing.get("branch_id"))
            if branch_id is None:
                raise AppError(409, "BRANCH_REQUIRED", "Form đăng ký chưa có chi nhánh")
            existing["branch_id"] = branch_id
            self._validate_registration_form_data(existing)
        params: List[Any] = [json.dumps(existing, ensure_ascii=False, sort_keys=True), parsed_id, route]
        predicate = "id=? AND route=?"
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        cursor = self.db.execute(
            "UPDATE generated_screen_records SET data_json=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate,
            params,
        )
        if version_token is not None or updated_token is not None:
            if cursor.rowcount != 1:
                fresh = self.db.execute("SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL", (parsed_id, route)).fetchone()
                raise concurrency_conflict(dict(fresh) if fresh else {"id": parsed_id, "route": route})
        self.audit(actor["id"], "UPDATE", "generated_screen_record", parsed_id, {"route": route})
        self.db.commit()
        row = self.db.execute("SELECT id,route,data_json,created_at,updated_at,version FROM generated_screen_records WHERE id=?", (parsed_id,)).fetchone()
        return self._generated_row(row)

    def update_training_absence_status(self, actor: sqlite3.Row, record_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        return self._save_training_absence_action(actor, record_id, payload, field="status")

    def add_training_absence_comment(self, actor: sqlite3.Row, record_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        return self._save_training_absence_action(actor, record_id, payload, field="comment")

    def _save_training_absence_action(
        self, actor: sqlite3.Row, record_id: Any, payload: Dict[str, Any], *, field: str,
    ) -> Dict[str, Any]:
        route = "/training/absent-v2"
        self._require_generated_training_write(actor, route)
        try:
            parsed_id = int(record_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
        current = self.db.execute(
            "SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL",
            (parsed_id, route),
        ).fetchone()
        if current is None:
            raise AppError(404, "RECORD_NOT_FOUND", "absence request not found")
        if field == "status":
            value = clean_text(payload.get("status"), 48)
            if value not in TRAINING_ABSENCE_STATUSES:
                raise AppError(400, "VALIDATION_ERROR", "Trạng thái xin nghỉ không hợp lệ")
            audit_action = "ABSENCE_STATUS_CHANGED"
        elif field == "comment":
            value = clean_text(payload.get("comment"), 2000)
            has_attachment = payload.get("attachment_name") not in (None, "") or payload.get("attachment_base64") not in (None, "")
            attachment: Optional[Tuple[str, str, bytes]] = None
            if has_attachment:
                attachment = self._course_lecture_file_values(
                    payload.get("attachment_name"), payload.get("attachment_base64"),
                    file_label="Tệp đính kèm",
                )
            if not value and attachment is None:
                raise AppError(400, "VALIDATION_ERROR", "Nhập nội dung bình luận hoặc chọn tệp đính kèm")
            audit_action = "ABSENCE_COMMENT_ADDED"
        else:
            raise AppError(500, "INTERNAL_ERROR", "Unsupported absence action")
        if payload.get("version") in (None, "") and payload.get("updated_at") in (None, ""):
            raise AppError(428, "CONCURRENCY_TOKEN_REQUIRED", "Tải lại hồ sơ xin nghỉ trước khi cập nhật")
        token_payload = {
            "version": payload.get("version"), "updated_at": payload.get("updated_at"),
            "full_body": True,
        }
        version_token, updated_token = check_optimistic_conflict(
            current, token_payload, required_fields=(field,),
        )
        try:
            data = json.loads(current["data_json"] or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            data = {}
        if not isinstance(data, dict):
            data = {}
        if field == "status":
            previous_value = str(data.get("status") or data.get("trang_thai") or "Chưa phê duyệt")
            data["status"] = value
            if "trang_thai" in data:
                data["trang_thai"] = value
            details = {"route": route, "from_status": previous_value, "to_status": value}
        else:
            data["comment"] = value
            if "binh_luan" in data:
                data["binh_luan"] = value
            details = {"route": route, "comment": value}
            if attachment is not None:
                details["attachment_name"] = attachment[0]
        params: List[Any] = [json.dumps(data, ensure_ascii=False, sort_keys=True), parsed_id, route]
        predicate = "id=? AND route=? AND deleted_at IS NULL"
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        try:
            cursor = self.db.execute(
                "UPDATE generated_screen_records SET data_json=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate,
                params,
            )
            if cursor.rowcount != 1:
                fresh = self.db.execute(
                    "SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL",
                    (parsed_id, route),
                ).fetchone()
                raise concurrency_conflict(dict(fresh) if fresh else {"id": parsed_id, "route": route})
            self.audit(actor["id"], audit_action, "generated_screen_record", parsed_id, details, commit=False)
            if field == "comment" and attachment is not None:
                event_id = int(self.db.execute("SELECT last_insert_rowid()").fetchone()[0])
                self.db.execute(
                    "INSERT INTO training_absence_comment_attachments(record_id,audit_event_id,file_name,mime_type,file_size,file_data,uploaded_by) "
                    "VALUES(?,?,?,?,?,?,?)",
                    (parsed_id, event_id, attachment[0], attachment[1], len(attachment[2]), attachment[2], actor["id"]),
                )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        row = self.db.execute(
            "SELECT id,route,data_json,created_at,updated_at,version FROM generated_screen_records WHERE id=?",
            (parsed_id,),
        ).fetchone()
        return self._generated_row(row)

    def training_absence_history(self, actor: sqlite3.Row, record_id: Any) -> List[Dict[str, Any]]:
        self._require_generated_training_write(actor, "/training/absent-v2")
        try:
            parsed_id = int(record_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
        if self.db.execute(
            "SELECT 1 FROM generated_screen_records WHERE id=? AND route='/training/absent-v2' AND deleted_at IS NULL",
            (parsed_id,),
        ).fetchone() is None:
            raise AppError(404, "RECORD_NOT_FOUND", "absence request not found")
        rows = self.db.execute(
            "SELECT a.id,a.action,a.metadata_json,a.created_at,u.full_name AS actor_name,"
            "x.id AS attachment_id,x.file_name AS attachment_name,x.mime_type AS attachment_type,x.file_size AS attachment_size "
            "FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id "
            "LEFT JOIN training_absence_comment_attachments x ON x.audit_event_id=a.id "
            "WHERE a.entity='generated_screen_record' AND a.entity_id=? "
            "AND a.action IN ('ABSENCE_STATUS_CHANGED','ABSENCE_COMMENT_ADDED') "
            "ORDER BY a.id DESC LIMIT 100",
            (str(parsed_id),),
        ).fetchall()
        history: List[Dict[str, Any]] = []
        for row in reversed(rows):
            try:
                details = json.loads(row["metadata_json"] or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                details = {}
            event = {
                "id": row["id"], "action": row["action"], "created_at": row["created_at"],
                "actor_name": row["actor_name"] or "Tài khoản đã xóa", "details": details,
            }
            if row["attachment_id"] is not None:
                event["attachment"] = {
                    "id": row["attachment_id"], "file_name": row["attachment_name"],
                    "mime_type": row["attachment_type"], "file_size": row["attachment_size"],
                }
            history.append(event)
        return history

    def training_absence_attachment(self, actor: sqlite3.Row, record_id: Any, attachment_id: Any) -> Dict[str, Any]:
        try:
            parsed_record_id = int(record_id)
            parsed_attachment_id = int(attachment_id)
        except (TypeError, ValueError) as exc:
            raise AppError(404, "RECORD_NOT_FOUND", "Tệp đính kèm không tồn tại") from exc
        record = self.db.execute(
            "SELECT id,data_json FROM generated_screen_records "
            "WHERE id=? AND route='/training/absent-v2' AND deleted_at IS NULL",
            (parsed_record_id,),
        ).fetchone()
        if record is None:
            raise AppError(404, "RECORD_NOT_FOUND", "Tệp đính kèm không tồn tại")
        try:
            data = json.loads(record["data_json"] or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            data = {}
        if not isinstance(data, dict):
            data = {}
        visible = True
        if self._teacher_scoped_generated_absence(actor):
            visible = self._teacher_can_read_generated_absence(actor, data)
        elif actor["role"] == "STUDENT":
            student_id = self._generated_record_id(data.get("student_id"))
            visible = student_id is not None and self.db.execute(
                "SELECT 1 FROM students WHERE id=? AND user_id=? LIMIT 1", (student_id, actor["id"]),
            ).fetchone() is not None
        if not visible:
            raise AppError(404, "RECORD_NOT_FOUND", "Tệp đính kèm không tồn tại")
        file_row = self.db.execute(
            "SELECT file_name,mime_type,file_data FROM training_absence_comment_attachments WHERE id=? AND record_id=?",
            (parsed_attachment_id, parsed_record_id),
        ).fetchone()
        if file_row is None:
            raise AppError(404, "RECORD_NOT_FOUND", "Tệp đính kèm không tồn tại")
        return {
            "file_name": str(file_row["file_name"]), "file_type": str(file_row["mime_type"]),
            "file_base64": base64.b64encode(bytes(file_row["file_data"])).decode("ascii"),
        }

    @staticmethod
    def _screen_allowed_fields(spec: Dict[str, Any]) -> set[str]:
        if str(spec.get("route")) == "/training/absent-v2":
            form = spec.get("form") if isinstance(spec.get("form"), dict) else {}
            # Status and comments are workflow actions. Keep them out of the
            # generic CRUD contract so clients cannot forge an approval by
            # posting directly to /api/generated/screens.
            return {str(field.get("name")) for field in form.get("fields", [])
                    if isinstance(field, dict) and field.get("name")
                    and str(field.get("name")) not in {"status", "trang_thai", "comment", "binh_luan"}}
        allowed = {str(col.get("key")) for col in spec.get("columns", [])
                   if isinstance(col, dict) and col.get("key")}
        form = spec.get("form") if isinstance(spec.get("form"), dict) else {}
        allowed.update(str(field.get("name")) for field in form.get("fields", [])
                       if isinstance(field, dict) and field.get("name"))
        # Training announcement/event writes carry the selected branch as an
        # additive transport field; the observed form does not render it.
        if str(spec.get("route")) in {"/training/announcement", "/training/event"}:
            allowed.add("branch_id")
            allowed.add("branch")
        if str(spec.get("route")) == "/crm/event2/index":
            allowed.add("branch_id")
        if str(spec.get("route")) in {"/training/elearn/topic", "/training/elearn/exam_first_test"}:
            allowed.update({"category", "material_url"})
        return {item for item in allowed if item and item != "field"}

    @staticmethod
    def _validate_material_data(route: str, data: Dict[str, Any]) -> None:
        if route not in {"/training/elearn/topic", "/training/elearn/exam_first_test"}:
            return
        if "category" in data:
            category = clean_text(data["category"], 16).upper()
            if category not in {"ENTRANCE", "STARTER", "MOVERS", "FLYERS", "KET", "PET", "IELTS", "OTHER"}:
                raise AppError(400, "VALIDATION_ERROR", "material category is invalid")
            data["category"] = category
        if "material_url" in data:
            url = str(data["material_url"] or "").strip()
            if len(url) > 2048:
                raise AppError(400, "VALIDATION_ERROR", "material URL is too long")
            parsed = urlparse(url)
            if url and (parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc):
                raise AppError(400, "VALIDATION_ERROR", "material URL must use HTTP or HTTPS")
            data["material_url"] = url

    @staticmethod
    def _screen_missing_required(spec: Dict[str, Any], data: Dict[str, Any]) -> List[str]:
        form = spec.get("form") if isinstance(spec.get("form"), dict) else {}
        missing: List[str] = []
        for field in form.get("fields", []) if isinstance(form.get("fields"), list) else []:
            if not isinstance(field, dict) or not field.get("required"):
                continue
            name = str(field.get("name") or "").strip()
            if name and not str(data.get(name, "")).strip():
                missing.append(name)
        return sorted(set(missing))

    @staticmethod
    def _canonicalize_crm_discount_field_aliases(source: Mapping[str, Any]) -> Dict[str, Any]:
        """Accept observed promotion field names at the same API boundary as local names."""
        aliases = {
            "ma_uu_ai": "code",
            "discount_name": "name",
            "ten_uu_ai": "name",
            "sale": "discount_value",
            "status_2": "status",
            "trang_thai": "status",
        }
        data = dict(source)
        for alias, canonical in aliases.items():
            if alias not in data:
                continue
            value = data.pop(alias)
            if canonical in data and str(data[canonical] or "").strip() != str(value or "").strip():
                raise AppError(400, "VALIDATION_ERROR", f"Giá trị ưu đãi {canonical} bị gửi trùng không khớp")
            data.setdefault(canonical, value)
        return data

    def _normalize_crm_discount_data(self, source: Mapping[str, Any]) -> Dict[str, Any]:
        """Validate and canonicalize promotion data at the API boundary."""
        def date_value(value: Any, field: str, *, required: bool = False) -> Optional[str]:
            text = clean_text(value, 80)
            if not text:
                if required:
                    raise AppError(400, "VALIDATION_ERROR", f"{field} là bắt buộc")
                return None
            if re.fullmatch(r"\d{2}[-/]\d{2}[-/]\d{4}", text):
                separator = "/" if "/" in text else "-"
                try:
                    text = dt.datetime.strptime(text, f"%d{separator}%m{separator}%Y").date().isoformat()
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", f"{field} phải là ngày hợp lệ") from exc
            return self._date(text, field)

        code = clean_text(source.get("code", source.get("ma_uu_ai", "")), 40)
        if not code:
            raise AppError(400, "VALIDATION_ERROR", "Mã ưu đãi là bắt buộc")
        name = clean_text(source.get("name", source.get("discount_name", source.get("ten_uu_ai", ""))), 160)
        if not name:
            raise AppError(400, "VALIDATION_ERROR", "Tên ưu đãi là bắt buộc")
        start_date = date_value(source.get("start_date"), "Ngày bắt đầu", required=True)
        end_date = date_value(source.get("end_date"), "Ngày kết thúc")
        if start_date and end_date and end_date < start_date:
            raise AppError(400, "VALIDATION_ERROR", "Ngày kết thúc phải từ ngày bắt đầu trở đi")

        discount_type = clean_text(source.get("discount_type", "VND"), 8)
        if discount_type in {"0", "FIXED"}:
            discount_type = "VND"
        elif discount_type in {"1", "PERCENT"}:
            discount_type = "%"
        if discount_type not in {"VND", "%"}:
            raise AppError(400, "VALIDATION_ERROR", "Đơn vị giảm không hợp lệ")
        discount_value = self._number(
            source.get("discount_value", source.get("sale", 0)) or 0,
            "Giảm", minimum=0, maximum=100 if discount_type == "%" else None,
        ) or 0

        raw_gifts = source.get("item_detail", [])
        if raw_gifts in (None, ""):
            raw_gifts = []
        if not isinstance(raw_gifts, list) or len(raw_gifts) > 100:
            raise AppError(400, "VALIDATION_ERROR", "Danh sách quà tặng không hợp lệ")
        gift_ids: List[int] = []
        for raw_id in raw_gifts:
            try:
                item_id = int(raw_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "Vui lòng chọn quà tặng trong danh mục") from exc
            if item_id in gift_ids:
                continue
            item = self.db.execute("SELECT id,status FROM finance_items WHERE id=?", (item_id,)).fetchone()
            if item is None:
                raise AppError(400, "VALIDATION_ERROR", "Một quà tặng không còn trong danh mục")
            if str(item["status"]) not in {"Hoạt động", "ACTIVE"}:
                raise AppError(400, "VALIDATION_ERROR", "Chỉ chọn quà tặng đang hoạt động")
            gift_ids.append(item_id)

        total_price_item = self._integer(source.get("total_price_item", 0) or 0, "Giá trị quà", minimum=0) or 0
        apply_type = clean_text(source.get("apply_type", "Tất cả gói và khóa"), 80)
        if apply_type in {"0", "1", "2"}:
            apply_type = ("Tất cả gói và khóa", "Tất cả gói và khóa học ngoại trừ", "Chỉ gói và khóa cụ thể")[int(apply_type)]
        if apply_type not in {"Tất cả gói và khóa", "Tất cả gói và khóa học ngoại trừ", "Chỉ gói và khóa cụ thể"}:
            raise AppError(400, "VALIDATION_ERROR", "Phạm vi áp dụng không hợp lệ")

        status = clean_text(source.get("status", source.get("status_2", "Hoạt động")), 24)
        status = {
            "ACTIVE": "Hoạt động", "INACTIVE": "Tạm khóa", "PENDING": "Chờ phê duyệt",
            "Đang hoạt động": "Hoạt động", "Đã dừng": "Tạm khóa",
            "1": "Hoạt động", "0": "Tạm khóa", "2": "Chờ phê duyệt",
        }.get(status, status)
        if status not in {"Hoạt động", "Tạm khóa", "Chờ phê duyệt"}:
            raise AppError(400, "VALIDATION_ERROR", "Trạng thái ưu đãi không hợp lệ")

        return {
            "code": code, "name": name, "start_date": start_date, "end_date": end_date or "",
            "discount_value": discount_value, "discount_type": discount_type,
            "item_detail": gift_ids, "total_price_item": total_price_item,
            "note": clean_text(source.get("note", ""), 1000),
            "apply_type": apply_type,
            "field_8": clean_text(source.get("field_8", ""), 500),
            "center_name": clean_text(source.get("center_name", ""), 160),
            "status": status,
        }

    @staticmethod
    def _screen_export_allowed(spec: Dict[str, Any]) -> bool:
        return any(token in str(button).lower() for button in spec.get("buttons", [])
                   for token in ("excel", "export", "xuất"))

    def delete_generated_record(
        self,
        actor: sqlite3.Row,
        route: str,
        record_id: Any,
        *,
        expected_version: Any = None,
        expected_updated_at: Any = None,
    ) -> Dict[str, Any]:
        self._require_generated_training_write(actor, route)
        if route in GENERIC_SCREEN_WRITE_BLOCKED_ROUTES:
            raise AppError(409, "AUTHORITY_BOUNDARY", "use /api/finance/contracts for /sale/contract writes")
        if route in self.w6_routes:
            require_role(actor, "ADMIN")
            if archive_w6_record is None:
                raise AppError(503, "MODULE_UNAVAILABLE", "Center lane module is unavailable")
            try:
                return archive_w6_record(
                    self.db, route, int(record_id), role=actor["role"],
                    expected_version=expected_version, expected_updated_at=expected_updated_at,
                )
            except KeyError as exc:
                raise AppError(404, "NOT_FOUND", "screen record not found") from exc
            except RuntimeError as exc:
                if str(exc) == "CONFLICT":
                    fresh = self.db.execute(
                        "SELECT * FROM w6_route_records WHERE id=? AND route=? AND deleted_at IS NULL",
                        (int(record_id), route),
                    ).fetchone()
                    raise concurrency_conflict(dict(fresh) if fresh else {"id": int(record_id), "route": route}) from exc
                if str(exc) == "CONCURRENCY_TOKEN_REQUIRED":
                    raise AppError(
                        428,
                        "CONCURRENCY_TOKEN_REQUIRED",
                        "Xóa bản ghi phải gửi version hoặc updated_at. Hãy tải lại rồi thử lại.",
                        {"retry": "reload"},
                    ) from exc
                raise
            except PermissionError as exc:
                raise AppError(403, "FORBIDDEN", str(exc)) from exc
        require_role(actor, "ADMIN", "STAFF")
        self._screen_spec(actor, route)
        try:
            parsed_id = int(record_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
        row = self.db.execute("SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL", (parsed_id, route)).fetchone()
        if row is None:
            raise AppError(404, "RECORD_NOT_FOUND", "screen record not found")
        if expected_version is None and expected_updated_at is None:
            raise AppError(
                428,
                "CONCURRENCY_TOKEN_REQUIRED",
                "Xóa bản ghi phải gửi version hoặc updated_at. Hãy tải lại rồi thử lại.",
                {"retry": "reload"},
            )
        token_payload = {"version": expected_version, "updated_at": expected_updated_at}
        version_token, updated_token = check_optimistic_conflict(row, token_payload)
        params: List[Any] = [parsed_id, route]
        predicate = "id=? AND route=? AND deleted_at IS NULL"
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        cursor = self.db.execute("UPDATE generated_screen_records SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
        if (version_token is not None or updated_token is not None) and cursor.rowcount != 1:
            fresh = self.db.execute("SELECT * FROM generated_screen_records WHERE id=? AND route=? AND deleted_at IS NULL", (parsed_id, route)).fetchone()
            raise concurrency_conflict(dict(fresh) if fresh else {"id": parsed_id, "route": route})
        self.audit(actor["id"], "DELETE", "generated_screen_record", parsed_id, {"route": route, "soft": True})
        self.db.commit()
        return {"id": parsed_id, "route": route, "deleted": True}

    def export_generated_screen(self, actor: sqlite3.Row, route: str, query: str = "", filters: Mapping[str, Any] | None = None) -> List[Dict[str, Any]]:
        if route in self.w6_routes:
            if export_w6_csv is None:
                raise AppError(503, "MODULE_UNAVAILABLE", "Center lane module is unavailable")
            try:
                selected_filters = dict(filters or {})
                if query:
                    selected_filters["q"] = query
                rows = list_w6_records(self.db, route, selected_filters, role=actor["role"])
            except PermissionError as exc:
                raise AppError(403, "FORBIDDEN", str(exc)) from exc
            contract = W6_CONTRACTS[route]
            aliases = W6_EXPORT_KEY_ALIASES.get(route, {})
            return [{label: (index if key == "no" else record["data"].get(aliases.get(key, key), ""))
                     for key, label in contract.columns}
                    for index, record in enumerate(rows, 1)]
        result = self.generated_screen(actor, route, query)
        spec = result["spec"]
        if not self._screen_export_allowed(spec):
            raise AppError(403, "EXPORT_NOT_AVAILABLE", "export is not part of the observed screen contract")
        columns = [col for col in spec.get("columns", []) if isinstance(col, dict) and col.get("key")]
        rows = []
        for record in result["records"]:
            data = record.get("display_data") or self._generated_display_data(spec, record.get("data", {}))
            rows.append({col.get("label") or col["key"]: data.get(col["key"], "") for col in columns})
        return rows

    @staticmethod
    def _generated_row(row: Optional[sqlite3.Row]) -> Dict[str, Any]:
        if row is None:
            return {}
        try:
            data = json.loads(row["data_json"])
        except (TypeError, ValueError, json.JSONDecodeError):
            data = {}
        return {"id": row["id"], "route": row["route"], "data": data if isinstance(data, dict) else {},
                "created_at": row["created_at"], "updated_at": row["updated_at"],
                "version": row["version"] if "version" in row.keys() else 1}

    def close(self) -> None:
        self.db.close()

    def user_by_login(self, login: str) -> Optional[sqlite3.Row]:
        return self.db.execute(
            "SELECT * FROM users WHERE active=1 AND (username=? OR email=?)", (login, login)
        ).fetchone()

    def parent_by_login(self, login: str) -> Optional[sqlite3.Row]:
        """Return one active parent account by username, or an unambiguous phone alias."""
        username_matches = self.db.execute(
            "SELECT * FROM parents WHERE status='ACTIVE' AND username<>'' AND username=? ORDER BY id LIMIT 2",
            (login,),
        ).fetchall()
        if len(username_matches) == 1:
            return username_matches[0]
        if username_matches:
            return None
        rows = self.db.execute(
            "SELECT * FROM parents WHERE status='ACTIVE' AND username<>'' AND phone=? ORDER BY id LIMIT 2",
            (login,),
        ).fetchall()
        return rows[0] if len(rows) == 1 else None

    def parent_user(self, parent_id: Any) -> Optional[sqlite3.Row]:
        try:
            parsed = int(parent_id)
        except (TypeError, ValueError):
            return None
        return self.db.execute(
            "SELECT p.id,p.id AS parent_id,p.username,p.email,p.full_name,'PARENT' AS role,p.phone,"
            "p.date_of_birth,p.gender,'' AS nationality,'' AS english_name,p.address,'' AS skype,"
            "p.facebook,p.zalo,'' AS note,p.image_data AS avatar_data,'[]' AS permissions_json,"
            "p.branch_id,p.student_id,p.student_ids_json,p.status "
            "FROM parents p WHERE p.id=? AND p.status='ACTIVE' AND p.username<>''",
            (parsed,),
        ).fetchone()

    def create_parent_session(self, parent_id: int) -> Tuple[str, str, int]:
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(24)
        expiry = now() + SESSION_TTL
        token_digest = hashlib.sha256(token.encode()).hexdigest()
        self.db.execute("DELETE FROM parent_sessions WHERE expires_at < ?", (now(),))
        self.db.execute(
            "INSERT INTO parent_sessions(parent_id,token_hash,csrf_token,expires_at,last_seen_at) VALUES(?,?,?,?,?)",
            (parent_id, token_digest, csrf, expiry, now()),
        )
        self.db.commit()
        return token, csrf, expiry

    def authenticated_user(self, session: sqlite3.Row) -> Optional[sqlite3.Row]:
        if session["principal_type"] == "PARENT":
            return self.parent_user(session["parent_id"])
        return self.user(session["user_id"])

    def assert_student_app_access(self, actor: sqlite3.Row) -> None:
        if actor["role"] != "STUDENT":
            return
        registration = self.db.execute(
            "SELECT r.status,r.start_date,r.end_date,r.deleted_at FROM students s "
            "JOIN app_registrations r ON r.student_id=s.id "
            "WHERE s.user_id=? ORDER BY r.id DESC LIMIT 1",
            (actor["id"],),
        ).fetchone()
        # Accounts without an app registration retain the existing login
        # behavior; the app-management record becomes the access contract once
        # the center creates one.
        if registration is None:
            return
        if registration["deleted_at"] is not None:
            raise AppError(403, "APP_ACCESS_LOCKED", "Đăng ký app đã được gỡ; vui lòng liên hệ trung tâm")
        today = dt.date.today()
        try:
            start_date = dt.date.fromisoformat(str(registration["start_date"]))
            end_date = dt.date.fromisoformat(str(registration["end_date"]))
        except (TypeError, ValueError):
            raise AppError(403, "APP_ACCESS_INVALID", "Đăng ký app chưa có thời hạn hợp lệ; vui lòng liên hệ trung tâm")
        if registration["status"] != "ACTIVE":
            raise AppError(403, "APP_ACCESS_LOCKED", "Tài khoản app đang tạm khóa; vui lòng liên hệ trung tâm")
        if today < start_date:
            raise AppError(403, "APP_ACCESS_NOT_STARTED", "Thời hạn sử dụng app chưa bắt đầu")
        if today > end_date:
            raise AppError(403, "APP_ACCESS_EXPIRED", "Thời hạn sử dụng app đã hết")

    def user(self, user_id: int) -> Optional[sqlite3.Row]:
        return self.db.execute("SELECT * FROM users WHERE id=? AND active=1", (user_id,)).fetchone()

    def create_session(self, user_id: int) -> Tuple[str, str, int]:
        token = secrets.token_urlsafe(32)
        csrf = secrets.token_urlsafe(24)
        expiry = now() + SESSION_TTL
        token_digest = hashlib.sha256(token.encode()).hexdigest()
        self.db.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
        self.db.execute(
            "INSERT INTO sessions(user_id,token_hash,csrf_token,expires_at,last_seen_at) VALUES(?,?,?,?,?)",
            (user_id, token_digest, csrf, expiry, now()),
        )
        self.db.commit()
        return token, csrf, expiry

    def change_password(self, user_id: int, new_password: str) -> None:
        self.db.execute("UPDATE users SET password_hash=? WHERE id=?", (password_hash(new_password), user_id))
        self.db.commit()

    def session(self, token: str) -> Optional[sqlite3.Row]:
        if not token:
            return None
        digest = hashlib.sha256(token.encode()).hexdigest()
        row = self.db.execute(
            "SELECT s.*, 'USER' AS principal_type, u.id AS user_id,u.username,u.email,u.full_name,u.role,u.active FROM sessions s "
            "JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
            (digest, now()),
        ).fetchone()
        if row:
            if row["role"] == "STUDENT" and self.student_app_access_error(row["user_id"]):
                self.db.execute("DELETE FROM sessions WHERE id=?", (row["id"],))
                self.db.commit()
                return None
            self.db.execute("UPDATE sessions SET last_seen_at=? WHERE id=?", (now(), row["id"]))
            self.db.commit()
            return row
        parent_session = self.db.execute(
            "SELECT ps.*, 'PARENT' AS principal_type, p.id AS parent_id,p.username,p.email,p.full_name,"
            "'PARENT' AS role,p.phone,p.status FROM parent_sessions ps JOIN parents p ON p.id=ps.parent_id "
            "WHERE ps.token_hash=? AND ps.expires_at>? AND p.status='ACTIVE' AND p.username<>''",
            (digest, now()),
        ).fetchone()
        if parent_session:
            self.db.execute("UPDATE parent_sessions SET last_seen_at=? WHERE id=?", (now(), parent_session["id"]))
            self.db.commit()
        return parent_session

    def student_app_access_error(self, user_id: Any) -> Optional[str]:
        """Enforce an explicit app registration while preserving legacy accounts.

        Accounts with no registration keep their existing access. Once a center
        creates a registration, its activation and inclusive date range become
        the access switch checked both at login and on every session request.
        Fee debt remains visible in management; it does not silently lock an
        account because staff control activation separately.
        """
        registration = self.db.execute(
            "SELECT r.status,r.start_date,r.end_date,r.deleted_at FROM students s "
            "JOIN app_registrations r ON r.student_id=s.id "
            "WHERE s.user_id=? ORDER BY r.id DESC LIMIT 1",
            (int(user_id),),
        ).fetchone()
        if registration is None:
            return None
        if registration["deleted_at"] is not None:
            return "Đăng ký app của học viên đã bị hủy. Vui lòng liên hệ trung tâm."
        today = dt.date.today().isoformat()
        if registration["status"] != "ACTIVE":
            return "Tài khoản app của học viên chưa được kích hoạt. Vui lòng liên hệ trung tâm."
        if registration["start_date"] > today:
            return "Thời hạn sử dụng app chưa bắt đầu. Vui lòng liên hệ trung tâm."
        if registration["end_date"] < today:
            return "Thời hạn sử dụng app đã hết. Vui lòng liên hệ trung tâm."
        return None

    def destroy_session(self, token: str) -> None:
        digest = hashlib.sha256(token.encode()).hexdigest()
        self.db.execute("DELETE FROM sessions WHERE token_hash=?", (digest,))
        self.db.execute("DELETE FROM parent_sessions WHERE token_hash=?", (digest,))
        self.db.commit()

    def audit(
        self,
        actor_id: Optional[int],
        action: str,
        entity: str,
        entity_id: Any = None,
        metadata: Optional[Dict[str, Any]] = None,
        *,
        commit: bool = True,
    ) -> None:
        self.db.execute(
            "INSERT INTO audit_events(actor_id,action,entity,entity_id,metadata_json) VALUES(?,?,?,?,?)",
            (actor_id, action, entity, None if entity_id is None else str(entity_id), json.dumps(metadata or {}, sort_keys=True)),
        )
        if commit:
            self.db.commit()

    def dashboard(self, user: sqlite3.Row, date_filter: Any = "", query: Any = "") -> Dict[str, Any]:
        date_filter = self._optional_date(date_filter, "date")
        query = clean_text(query, 160)
        counts = self._dashboard_counts(user)
        attendance_sql = "SELECT a.status, COUNT(*) AS count FROM attendance a"
        attendance_params: Tuple[Any, ...] = ()
        if user["role"] == "TEACHER":
            attendance_sql += " JOIN classes c ON c.id=a.class_id WHERE " + self._teacher_class_filter_sql("c")
            attendance_params = self._teacher_filter_params(int(user["id"]), include_class_teacher=True)
        elif user["role"] == "STUDENT":
            attendance_sql += " JOIN students s ON s.id=a.student_id JOIN enrollments e ON e.class_id=a.class_id AND e.student_id=a.student_id AND e.status='ENROLLED' WHERE s.user_id=?"
            attendance_params = (user["id"],)
        attendance_sql += " GROUP BY a.status ORDER BY a.status"
        attendance = self.db.execute(attendance_sql, attendance_params).fetchall()
        recent_sql = (
            "SELECT a.id,a.action,a.entity,a.entity_id,a.created_at,u.full_name AS actor "
            "FROM audit_events a LEFT JOIN users u ON u.id=a.actor_id"
        )
        recent_params: Tuple[Any, ...] = ()
        if user["role"] == "TEACHER":
            recent_sql += " WHERE a.actor_id=?"
            recent_params = (user["id"],)
        elif user["role"] == "STUDENT":
            recent_sql += " WHERE 1=0"
        recent_sql += " ORDER BY a.id DESC LIMIT 8"
        recent = self.db.execute(recent_sql, recent_params).fetchall()
        return {
            "user": public_user(user),
            "counts": counts,
            "attendance": rows_dict(attendance),
            "recent_activity": rows_dict(recent),
            "training_dashboard": self.training_dashboard(user, date_filter, query),
        }

    def finance_dashboard(self, user: sqlite3.Row) -> Dict[str, Any]:
        """Return a persisted finance projection for the finance dashboard."""
        require_role(user, "ADMIN", "STAFF")
        from modules.finance_dashboard import FinanceDashboard

        return FinanceDashboard(self.db).summary(role=user["role"])

    def _dashboard_counts(self, user: sqlite3.Row) -> Dict[str, int]:
        """Return dashboard totals within the current user's data scope."""
        all_tables = (
            "students", "courses", "classes", "enrollments", "timetable_sessions",
            "evaluations", "tests", "homework", "trial_registrations",
            "enrollment_confirmations", "customer_tests", "pending_enrollments",
        )
        if user["role"] in {"ADMIN", "STAFF"}:
            return {
                table: self.db.execute("SELECT COUNT(*) FROM " + table).fetchone()[0]
                for table in all_tables
            }

        role = user["role"]
        if role == "TEACHER":
            class_filter = self._teacher_class_filter_sql("c")
            class_filter_params = self._teacher_filter_params(int(user["id"]), include_class_teacher=True)
            session_filter = self._teacher_session_filter_sql("t")
            session_filter_params = self._teacher_filter_params(int(user["id"]))
            scoped = {
                "students": (f"SELECT COUNT(DISTINCT e.student_id) FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE {class_filter} AND e.status='ENROLLED'", class_filter_params),
                "courses": (f"SELECT COUNT(DISTINCT co.id) FROM courses co JOIN classes c ON c.course_id=co.id WHERE {class_filter}", class_filter_params),
                "classes": (f"SELECT COUNT(*) FROM classes c WHERE {class_filter}", class_filter_params),
                "enrollments": (f"SELECT COUNT(*) FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE {class_filter} AND e.status='ENROLLED'", class_filter_params),
                "timetable_sessions": (f"SELECT COUNT(*) FROM timetable_sessions t WHERE {session_filter}", session_filter_params),
                "evaluations": (f"SELECT COUNT(*) FROM evaluations e JOIN classes c ON c.id=e.class_id WHERE {class_filter}", class_filter_params),
                "tests": (f"SELECT COUNT(*) FROM tests t JOIN classes c ON c.id=t.class_id WHERE {class_filter}", class_filter_params),
                "homework": (f"SELECT COUNT(*) FROM homework h JOIN classes c ON c.id=h.class_id WHERE {class_filter}", class_filter_params),
            }
        elif role == "STUDENT":
            scoped = {
                "students": ("SELECT COUNT(*) FROM students WHERE user_id=?", (user["id"],)),
                "courses": ("SELECT COUNT(DISTINCT co.id) FROM courses co JOIN classes c ON c.course_id=co.id JOIN enrollments e ON e.class_id=c.id JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
                "classes": ("SELECT COUNT(DISTINCT c.id) FROM classes c JOIN enrollments e ON e.class_id=c.id JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
                "enrollments": ("SELECT COUNT(*) FROM enrollments e JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
                "timetable_sessions": ("SELECT COUNT(*) FROM timetable_sessions t JOIN enrollments e ON e.class_id=t.class_id JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
                "evaluations": ("SELECT COUNT(*) FROM evaluations e JOIN students s ON s.id=e.student_id JOIN enrollments en ON en.class_id=e.class_id AND en.student_id=e.student_id AND en.status='ENROLLED' WHERE s.user_id=?", (user["id"],)),
                "tests": ("SELECT COUNT(DISTINCT t.id) FROM tests t JOIN enrollments e ON e.class_id=t.class_id JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
                "homework": ("SELECT COUNT(DISTINCT h.id) FROM homework h JOIN enrollments e ON e.class_id=h.class_id JOIN students s ON s.id=e.student_id WHERE s.user_id=? AND e.status='ENROLLED'", (user["id"],)),
            }
        else:
            scoped = {}

        counts = {
            table: self.db.execute(*scoped[table]).fetchone()[0] if table in scoped else 0
            for table in all_tables
        }
        return counts

    def training_dashboard(
        self,
        user: sqlite3.Row,
        date_filter: Optional[str] = None,
        query: str = "",
    ) -> List[Dict[str, Any]]:
        """Return persisted training rows for the dashboard.

        Branch and lesson-content are explicit UNKNOWN values until the
        authenticated reference contract exposes them. No local field is
        silently substituted for either value.
        """
        if user["role"] == "STUDENT":
            sql = """
                SELECT t.id,t.class_id,t.session_date,t.start_time,t.end_time,
                       c.code AS class_code,c.room,c.status AS class_status,
                       u.full_name AS teacher,
                       (SELECT COUNT(*) FROM attendance a
                          JOIN students s2 ON s2.id=a.student_id
                          JOIN enrollments e2 ON e2.class_id=a.class_id AND e2.student_id=a.student_id AND e2.status='ENROLLED'
                          WHERE a.class_id=t.class_id AND a.session_date=t.session_date
                            AND s2.user_id=?) AS attendance_total,
                       (SELECT COALESCE(SUM(CASE WHEN a.status='PRESENT' THEN 1 ELSE 0 END), 0)
                          FROM attendance a JOIN students s2 ON s2.id=a.student_id
                          JOIN enrollments e2 ON e2.class_id=a.class_id AND e2.student_id=a.student_id AND e2.status='ENROLLED'
                          WHERE a.class_id=t.class_id AND a.session_date=t.session_date
                            AND s2.user_id=?) AS attendance_present,
                       (SELECT COUNT(*) FROM evaluations e
                          JOIN students s2 ON s2.id=e.student_id
                          JOIN enrollments e2 ON e2.class_id=e.class_id AND e2.student_id=e.student_id AND e2.status='ENROLLED'
                          WHERE e.class_id=t.class_id AND e.session_date=t.session_date
                            AND s2.user_id=?) AS evaluation_count,
                       (SELECT COUNT(*) FROM tests x
                          WHERE x.class_id=t.class_id AND x.test_date=t.session_date) AS test_count,
                       (SELECT COUNT(*) FROM homework h
                          WHERE h.class_id=t.class_id AND h.due_date=t.session_date) AS homework_count
                  FROM timetable_sessions t
                  JOIN classes c ON c.id=t.class_id
                  LEFT JOIN users u ON u.id=t.teacher_id
                 WHERE EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id
                               WHERE e.class_id=t.class_id AND e.status='ENROLLED' AND s.user_id=?)
            """
            params: List[Any] = [user["id"], user["id"], user["id"], user["id"]]
            sql += " ORDER BY t.session_date DESC,t.start_time DESC,t.id DESC LIMIT 200"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
            for row in rows:
                row["branch"] = None
                row["lesson_content"] = None
            return self._filter_training_dashboard(rows, date_filter, query)

        sql = """
            SELECT t.id,t.class_id,t.session_date,t.start_time,t.end_time,
                   c.code AS class_code,c.room,c.status AS class_status,
                   u.full_name AS teacher,
                   (SELECT COUNT(*) FROM attendance a
                      WHERE a.class_id=t.class_id AND a.session_date=t.session_date) AS attendance_total,
                   (SELECT COALESCE(SUM(CASE WHEN a.status='PRESENT' THEN 1 ELSE 0 END), 0)
                      FROM attendance a
                      WHERE a.class_id=t.class_id AND a.session_date=t.session_date) AS attendance_present,
                   (SELECT COUNT(*) FROM evaluations e
                      WHERE e.class_id=t.class_id AND e.session_date=t.session_date) AS evaluation_count,
                   (SELECT COUNT(*) FROM tests x
                      WHERE x.class_id=t.class_id AND x.test_date=t.session_date) AS test_count,
                   (SELECT COUNT(*) FROM homework h
                      WHERE h.class_id=t.class_id AND h.due_date=t.session_date) AS homework_count
              FROM timetable_sessions t
              JOIN classes c ON c.id=t.class_id
              LEFT JOIN users u ON u.id=t.teacher_id
        """
        params: List[Any] = []
        filters: List[str] = []
        if user["role"] == "TEACHER":
            filters.append(self._teacher_session_filter_sql("t"))
            params.extend(self._teacher_filter_params(int(user["id"])))
        elif user["role"] == "STUDENT":
            filters.append(
                "EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=t.class_id AND e.status='ENROLLED' AND s.user_id=?)"
            )
            params.append(user["id"])
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY t.session_date DESC,t.start_time DESC,t.id DESC LIMIT 200"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        for row in rows:
            row["branch"] = None
            row["lesson_content"] = None
        return self._filter_training_dashboard(rows, date_filter, query)

    @staticmethod
    def _filter_training_dashboard(
        rows: List[Dict[str, Any]],
        date_filter: Optional[str],
        query: str,
    ) -> List[Dict[str, Any]]:
        """Filter only persisted dashboard fields; UNKNOWN fields stay uninterpreted."""
        if date_filter:
            rows = [row for row in rows if row.get("session_date") == date_filter]
        if query:
            needle = query.casefold()
            fields = ("class_code", "teacher", "session_date", "start_time", "end_time")
            rows = [
                row for row in rows
                if any(needle in str(row.get(field) or "").casefold() for field in fields)
            ]
        return rows

    def students(self, user: sqlite3.Row, query: str = "", parent: str = "", status: str = "", class_code: str = "", referral_source: str = "", year: str = "", school: str = "", branch_id: Any = None) -> List[Dict[str, Any]]:
        params: List[Any] = []
        sql = "SELECT s.id,s.user_id,s.student_code,s.identifier,s.full_name,s.english_name,s.email,s.phone,s.username,s.sales_rep,s.date_of_birth,s.gender,s.class_codes,s.parent1_code,s.parent1_name,s.parent1_phone,s.parent1_email,s.parent1_username,s.parent2_code,s.parent2_name,s.parent2_phone,s.parent2_email,s.parent2_username,s.expected_start_date,s.expected_sessions,s.province,s.ward,s.address,s.school,s.class_name,s.birth_place,s.referral_source,s.enrollment_year,s.note,s.status,s.created_at,s.updated_at,s.version, u.username AS account_username FROM students s LEFT JOIN users u ON u.id=s.user_id"
        filters: List[str] = []
        if user["role"] == "STUDENT":
            filters.append("s.user_id=?")
            params.append(user["id"])
        elif user["role"] == "TEACHER":
            filters.append("EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=s.id AND e.status='ENROLLED' AND " + self._teacher_class_filter_sql("c") + ")")
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        if query:
            filters.append("(s.student_code LIKE ? OR s.identifier LIKE ? OR s.full_name LIKE ? OR s.english_name LIKE ? OR s.email LIKE ? OR s.phone LIKE ? OR s.username LIKE ?)")
            needle = "%" + query + "%"
            params.extend([needle] * 7)
        if parent:
            filters.append("(s.parent1_name LIKE ? OR s.parent2_name LIKE ? OR s.parent1_phone LIKE ? OR s.parent2_phone LIKE ?)")
            needle = "%" + parent + "%"
            params.extend([needle] * 4)
        if status:
            # The observed student screen exposes a native multi-select. Its
            # transport is a comma-separated query value; validate each
            # member before building the parameterized IN predicate.
            requested_statuses = [clean_text(item, 16).upper() for item in str(status).split(",") if str(item).strip()]
            allowed_statuses = {"ACTIVE", "PAUSED", "GRADUATED", "INACTIVE"}
            if not requested_statuses or any(item not in allowed_statuses for item in requested_statuses):
                raise AppError(400, "VALIDATION_ERROR", "student status is invalid")
            requested_statuses = list(dict.fromkeys(requested_statuses))
            if len(requested_statuses) == 1:
                filters.append("s.status=?")
                params.append(requested_statuses[0])
            else:
                marks = ",".join("?" for _ in requested_statuses)
                filters.append(f"s.status IN ({marks})")
                params.extend(requested_statuses)
        if class_code:
            filters.append("(s.class_codes LIKE ? OR s.class_name LIKE ? OR EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.student_id=s.id AND c.code LIKE ?))")
            needle = "%" + class_code + "%"
            params.extend([needle, needle, needle])
        if referral_source:
            filters.append("s.referral_source LIKE ?")
            params.append("%" + referral_source + "%")
        if year:
            try:
                year_value = int(year)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "year must be numeric") from exc
            filters.append("s.enrollment_year=?")
            params.append(year_value)
        if school:
            filters.append("s.school LIKE ?")
            params.append("%" + school + "%")
        scope_ids = self.scoped_entity_ids(user, "student", branch_id)
        if scope_ids is not None:
            if not scope_ids:
                return []
            marks = ",".join("?" for _ in scope_ids)
            filters.append(f"s.id IN ({marks})")
            params.extend(sorted(scope_ids))
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY s.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def student_detail(self, actor: sqlite3.Row, student_id: Any) -> Dict[str, Any]:
        """Return one student only when the actor's normal read scope permits it."""
        try:
            parsed_id = int(student_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "student id must be numeric") from exc
        row = self.db.execute(
            "SELECT s.*,u.username AS account_username "
            "FROM students s LEFT JOIN users u ON u.id=s.user_id WHERE s.id=?",
            (parsed_id,),
        ).fetchone()
        if row is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        if actor["role"] == "STUDENT" and row["user_id"] != actor["id"]:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        if actor["role"] == "TEACHER" and self.db.execute(
            "SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id "
            "WHERE e.student_id=? AND e.status='ENROLLED' AND " + self._teacher_class_filter_sql("c"),
            (parsed_id, *self._teacher_filter_params(int(actor["id"]), include_class_teacher=True)),
        ).fetchone() is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        self.require_entity_scope(actor, "student", parsed_id)
        return row_dict(row) or {}

    def student_enrolled_classes(self, actor: sqlite3.Row, student_id: Any) -> List[Dict[str, Any]]:
        """Classes a student currently holds an ENROLLED seat in, used to link
        (not create) a contract's class without inventing new enrollments."""
        self.student_detail(actor, student_id)
        rows = self.db.execute(
            "SELECT c.id,c.code,c.name,c.course_id,co.code AS course_code,co.name AS course_name "
            "FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN courses co ON co.id=c.course_id "
            "WHERE e.student_id=? AND e.status='ENROLLED' ORDER BY c.id DESC",
            (int(student_id),),
        ).fetchall()
        return rows_dict(rows)

    def app_registrations(self, actor: sqlite3.Row, branch_id: Any = None) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý trung tâm", "Quản lý đào tạo")
        student_ids = self.scoped_entity_ids(actor, "student", branch_id)
        if student_ids is not None and not student_ids:
            return []
        scope_sql = " AND r.student_id IN (" + ",".join("?" for _ in student_ids) + ")" if student_ids is not None else ""
        rows = rows_dict(self.db.execute(
            "SELECT r.*,s.student_code,s.full_name,s.phone,s.parent1_name,s.parent1_phone, "
            "f.invoice_code,f.confirmation_status AS invoice_confirmation_status, "
            "f.total_amount AS invoice_total_amount,f.payment_amount AS invoice_paid_amount "
            "FROM app_registrations r JOIN students s ON s.id=r.student_id "
            "LEFT JOIN finance_bills f ON f.id=r.invoice_id "
            "WHERE r.deleted_at IS NULL" + scope_sql + " ORDER BY r.id DESC",
            tuple(sorted(student_ids)) if student_ids is not None else (),
        ).fetchall())
        return [self._project_app_registration(row) for row in rows]

    @staticmethod
    def _project_app_registration(row: Dict[str, Any]) -> Dict[str, Any]:
        if row.get("invoice_id"):
            total = int(row.get("invoice_total_amount") or 0)
            confirmed = row.get("invoice_confirmation_status") == "CONFIRMED"
            paid = int(row.get("invoice_paid_amount") or 0) if confirmed else 0
            row["fee_status"] = "PAID" if confirmed and total > 0 and paid >= total else (
                "PARTIAL" if confirmed and paid > 0 else "PENDING"
            )
            row["fee_remaining"] = max(total - paid, 0)
            row["fee_tracking_status"] = "INVOICE"
        else:
            row["fee_remaining"] = None
            row["fee_tracking_status"] = "LEGACY" if row.get("fee_status") not in (None, "", "PENDING") else "UNLINKED"
        return row

    def app_registration_detail(self, actor: sqlite3.Row, registration_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý trung tâm", "Quản lý đào tạo")
        try:
            registration_id = int(registration_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "registration id must be numeric") from exc
        row = self.db.execute(
            "SELECT r.*,s.student_code,s.full_name,s.phone,s.parent1_name,s.parent1_phone, "
            "f.invoice_code,f.confirmation_status AS invoice_confirmation_status, "
            "f.total_amount AS invoice_total_amount,f.payment_amount AS invoice_paid_amount "
            "FROM app_registrations r JOIN students s ON s.id=r.student_id "
            "LEFT JOIN finance_bills f ON f.id=r.invoice_id "
            "WHERE r.id=? AND r.deleted_at IS NULL", (registration_id,)
        ).fetchone()
        if row is None:
            raise AppError(404, "NOT_FOUND", "app registration not found")
        self.require_entity_scope(actor, "student", row["student_id"])
        return self._project_app_registration(row_dict(row) or {})

    def save_app_registration(self, actor: sqlite3.Row, payload: Dict[str, Any], registration_id: Any = None) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý trung tâm", "Quản lý đào tạo")
        current = self.app_registration_detail(actor, registration_id) if registration_id is not None else None
        try:
            student_id = int(payload.get("student_id", current["student_id"] if current else ""))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "student_id must be numeric") from exc
        self.student_detail(actor, student_id)
        if payload.get("branch_id") not in (None, "") and student_id not in self.scoped_entity_ids(actor, "student", payload["branch_id"]):
            raise AppError(403, "SCOPE_DENIED", "Học viên không thuộc chi nhánh đã chọn")
        start_date = self._date(payload.get("start_date", current["start_date"] if current else None), "start_date")
        end_date = self._date(payload.get("end_date", current["end_date"] if current else None), "end_date")
        if end_date < start_date:
            raise AppError(400, "VALIDATION_ERROR", "Ngày hết hạn phải sau ngày bắt đầu")
        status = str(payload.get("status", current["status"] if current else "INACTIVE")).strip().upper()
        linked_invoice = bool(current and current.get("invoice_id"))
        if linked_invoice and student_id != int(current["student_id"]):
            raise AppError(409, "APP_INVOICE_LINKED", "Học viên đã liên kết hóa đơn phí app nên không thể đổi hồ sơ")
        fee_status = current["fee_status"] if current else "PENDING"
        if "fee_status" in payload and str(payload.get("fee_status") or "").strip().upper() != fee_status:
            raise AppError(400, "APP_FEE_STATUS_SYNCED", "Tình trạng thu phí được đồng bộ từ hóa đơn phí app")
        if status not in {"ACTIVE", "INACTIVE"} or fee_status not in {"PENDING", "PARTIAL", "PAID"}:
            raise AppError(400, "VALIDATION_ERROR", "Trạng thái đăng ký hoặc thu phí không hợp lệ")
        try:
            requested_fee_amount = int(payload.get("fee_amount", current["fee_amount"] if current else 0))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "Số tiền phải là số nguyên") from exc
        if requested_fee_amount < 0:
            raise AppError(400, "VALIDATION_ERROR", "Số tiền không được âm")
        fee_amount = int(current["fee_amount"]) if linked_invoice else requested_fee_amount
        fee_due_date = self._optional_date(payload.get("fee_due_date", current["fee_due_date"] if current else None), "fee_due_date")
        if linked_invoice and (
            ("fee_amount" in payload and requested_fee_amount != int(current.get("invoice_total_amount") or 0))
            or fee_amount != int(current.get("invoice_total_amount") or 0)
            or fee_due_date != current.get("fee_due_date")
        ):
            raise AppError(409, "APP_INVOICE_LINKED", "Đăng ký đã có hóa đơn phí app; hãy chỉnh hóa đơn trong mục Tài chính")
        note = clean_text(payload.get("note", current["note"] if current else ""), 1000)
        try:
            if current:
                token = payload.get("version")
                if token is None or str(token) != str(current["version"]):
                    raise concurrency_conflict(current)
                cursor = self.db.execute(
                    "UPDATE app_registrations SET student_id=?,start_date=?,end_date=?,status=?,fee_status=?,fee_amount=?,fee_due_date=?,note=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=? AND deleted_at IS NULL",
                    (student_id, start_date, end_date, status, fee_status, fee_amount, fee_due_date, note, current["id"], int(token))
                )
                if cursor.rowcount != 1:
                    raise concurrency_conflict(self.app_registration_detail(actor, current["id"]))
                saved_id = current["id"]
            else:
                cursor = self.db.execute(
                    "INSERT INTO app_registrations(student_id,start_date,end_date,status,fee_status,fee_amount,fee_due_date,note) VALUES(?,?,?,?,?,?,?,?)",
                    (student_id, start_date, end_date, status, fee_status, fee_amount, fee_due_date, note)
                )
                saved_id = cursor.lastrowid
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_REGISTRATION", "Học viên đã có đăng ký app") from exc
        self.audit(actor["id"], "UPDATE" if current else "CREATE", "app_registration", saved_id, {"student_id": student_id})
        return self.app_registration_detail(actor, saved_id)

    def create_app_fee_invoice(self, actor: sqlite3.Row, registration_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý trung tâm", "Quản lý đào tạo")
        require_staff_group(actor, "Quản lý tài chính")
        current = self.app_registration_detail(actor, registration_id)
        if current.get("invoice_id"):
            raise AppError(409, "APP_INVOICE_EXISTS", "Đăng ký này đã có hóa đơn phí app")
        token = payload.get("version")
        if token is None or str(token) != str(current["version"]):
            raise concurrency_conflict(current)
        fee_amount = int(current["fee_amount"] or 0)
        if fee_amount <= 0:
            raise AppError(400, "APP_FEE_REQUIRED", "Nhập phí app lớn hơn 0 trước khi tạo hóa đơn")
        if current.get("fee_status") != "PENDING":
            raise AppError(409, "APP_FEE_RECONCILIATION_REQUIRED", "Đăng ký có trạng thái thu phí cũ chưa liên kết hóa đơn; cần đối soát trước khi lập hóa đơn mới")
        invoice_date = self._optional_date(payload.get("invoice_date") or dt.date.today().isoformat(), "invoice_date")
        due_dates = []
        if current.get("fee_due_date"):
            due_dates.append({"due_date": current["fee_due_date"], "amount": fee_amount, "note": "Phí đăng ký app"})
        sections = self._finance_bill_sections(actor, {
            "customer_type": "STUDENT",
            "customer_id": current["student_id"],
            "lines": [{"description": "Phí đăng ký sử dụng app", "quantity": 1, "unit_price": fee_amount, "discount": 0}],
            "payments": [],
            "due_dates": due_dates,
        })
        invoice_code = "APP-{}-{}".format(
            int(current["id"]), dt.datetime.now().strftime("%Y%m%d%H%M%S%f")
        ).upper()
        try:
            self.db.execute("BEGIN IMMEDIATE")
            bill = self.db.execute(
                "INSERT INTO finance_bills(invoice_code,subject,customer_name, payment_amount,created_by, "
                "confirmation_status,customer_type,customer_id,total_amount,note,invoice_date) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (invoice_code, "Phí sử dụng app", sections["customer_name"], 0, actor["id"], "PENDING",
                 "STUDENT", current["student_id"], sections["total_amount"],
                 "Hóa đơn phí app cho đăng ký #{}".format(current["id"]), invoice_date),
            )
            bill_id = int(bill.lastrowid)
            self._replace_finance_bill_sections(bill_id, sections)
            linked = self.db.execute(
                "UPDATE app_registrations SET invoice_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP "
                "WHERE id=? AND version=? AND invoice_id IS NULL AND deleted_at IS NULL",
                (bill_id, current["id"], int(token)),
            )
            if linked.rowcount != 1:
                raise concurrency_conflict(self.app_registration_detail(actor, current["id"]))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "APP_INVOICE_CONFLICT", "Không thể liên kết hóa đơn; hãy tải lại đăng ký app") from exc
        except Exception:
            self.db.rollback()
            raise
        self.audit(actor["id"], "CREATE", "finance_bill", bill_id, {"invoice_code": invoice_code, "purpose": "APP_FEE"})
        self.audit(actor["id"], "LINK", "app_registration", current["id"], {"invoice_id": bill_id})
        return {"registration": self.app_registration_detail(actor, current["id"]), "invoice": self.finance_bill_detail(actor, bill_id)}

    def delete_app_registration(self, actor: sqlite3.Row, registration_id: Any, version: Any) -> Dict[str, Any]:
        current = self.app_registration_detail(actor, registration_id)
        if current.get("invoice_id"):
            raise AppError(409, "APP_INVOICE_LINKED", "Đăng ký có hóa đơn phí app; hãy khóa app thay vì xóa đăng ký")
        if current.get("fee_status") != "PENDING":
            raise AppError(409, "APP_FEE_RECONCILIATION_REQUIRED", "Đăng ký có trạng thái thu phí cũ; cần đối soát trước khi xóa")
        if version is None or str(version) != str(current["version"]):
            raise concurrency_conflict(current)
        cursor = self.db.execute(
            "UPDATE app_registrations SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL",
            (current["id"], int(version))
        )
        if cursor.rowcount != 1:
            raise concurrency_conflict(self.app_registration_detail(actor, current["id"]))
        self.db.commit()
        self.audit(actor["id"], "DELETE", "app_registration", current["id"], {"student_id": current["student_id"]})
        return {"id": current["id"], "deleted": True}

    def update_student(self, actor: sqlite3.Row, student_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        current = self.student_detail(actor, student_id)
        version_token, updated_token = check_optimistic_conflict(
            current, payload, required_fields=("student_code", "full_name", "email")
        )
        full_name = clean_text(payload.get("full_name", current["full_name"]), 120)
        email = clean_text(payload.get("email", current["email"]), 254).lower()
        code = clean_text(payload.get("student_code", current["student_code"]), 32).upper()
        phone = clean_text(payload.get("phone", current["phone"]), 40)
        status = clean_text(payload.get("status", current["status"]), 16).upper()
        if not full_name or not email or not code or "@" not in email:
            raise AppError(400, "VALIDATION_ERROR", "full_name, student_code and valid email are required")
        if status not in {"ACTIVE", "PAUSED", "GRADUATED", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "student status is invalid")
        try:
            params = (*self._student_values({**dict(current), **payload}, code, full_name, email, phone), status, current["id"])
            predicate = "id=?"
            if version_token is not None:
                predicate += " AND version=?"
                params += (version_token,)
            elif updated_token is not None:
                predicate += " AND updated_at=?"
                params += (updated_token,)
            cursor = self.db.execute(
                """UPDATE students SET student_code=?,identifier=?,full_name=?,english_name=?,email=?,phone=?,username=?,sales_rep=?,date_of_birth=?,gender=?,class_codes=?,
                    parent1_code=?,parent1_name=?,parent1_phone=?,parent1_email=?,parent1_username=?,parent2_code=?,parent2_name=?,parent2_phone=?,parent2_email=?,parent2_username=?,
                    expected_start_date=?,expected_sessions=?,province=?,ward=?,address=?,school=?,class_name=?,birth_place=?,referral_source=?,enrollment_year=?,note=?,status=?,version=version+1,updated_at=CURRENT_TIMESTAMP
                    WHERE """ + predicate,
                params,
            )
            if version_token is not None or updated_token is not None:
                if cursor.rowcount != 1:
                    fresh = self.student_detail(actor, current["id"])
                    raise concurrency_conflict(fresh)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_STUDENT", "student code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "student", current["id"], {"student_code": code, "status": status})
        return self.student_detail(actor, current["id"])

    def teachers(
        self,
        actor: sqlite3.Row,
        query: str = "",
        nationality: str = "",
        status: str = "",
        branch_id: Any = None,
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        teacher_staff_ids = [
            int(row["id"]) for row in self.db.execute("SELECT * FROM users WHERE role='STAFF'").fetchall()
            if "Giáo viên" in staff_permission_groups(row)
        ]
        role_filter = "role='TEACHER'"
        if teacher_staff_ids:
            role_filter += " OR (role='STAFF' AND id IN (" + ",".join("?" for _ in teacher_staff_ids) + "))"
        filters = ["(" + role_filter + ")"]
        params: List[Any] = list(teacher_staff_ids)
        if query:
            needle = f"%{clean_text(query, 120)}%"
            filters.append("(full_name LIKE ? OR email LIKE ? OR phone LIKE ? OR account_code LIKE ?)")
            params.extend([needle] * 4)
        if nationality:
            filters.append("nationality=?")
            params.append(clean_text(nationality, 80))
        if status:
            normalized = clean_text(status, 16).upper()
            if normalized not in {"ACTIVE", "INACTIVE"}:
                raise AppError(400, "VALIDATION_ERROR", "teacher status is invalid")
            filters.append("active=?")
            params.append(1 if normalized == "ACTIVE" else 0)
        scope_actor = self.branch_actor(actor)
        if scope_actor is None:
            return []
        if actor["role"] in {"ADMIN", "STAFF"}:
            filters.append("(EXISTS (SELECT 1 FROM bm_entity_scopes scoped_t WHERE scoped_t.entity='teacher' AND scoped_t.entity_id=users.id AND scoped_t.tenant_id=?) OR (?=1 AND NOT EXISTS (SELECT 1 FROM bm_entity_scopes unmapped_t WHERE unmapped_t.entity='teacher' AND unmapped_t.entity_id=users.id)))")
            params.extend((scope_actor.tenant_id, scope_actor.tenant_id))
        if branch_id not in (None, ""):
            selected_branch = self.resolve_branch_id(actor, branch_id)
            scoped_teacher_ids = self.scoped_entity_ids(actor, "teacher", selected_branch)
            if not scoped_teacher_ids:
                return []
            marks = ",".join("?" for _ in scoped_teacher_ids)
            filters.append(f"users.id IN ({marks})")
            params.extend(sorted(scoped_teacher_ids))
        if actor["role"] == "BRANCH_MANAGER":
            actor_scope = self.branch_actor(actor)
            if actor_scope is None:
                return []
            scoped_class_ids = self.branch_store.entity_scope_ids(actor_scope, "class")
            if not scoped_class_ids:
                return []
            marks = ",".join("?" for _ in scoped_class_ids)
            filters.append(
                f"EXISTS (SELECT 1 FROM classes scoped_c WHERE scoped_c.id IN ({marks}) AND "
                "(scoped_c.teacher_id=users.id OR EXISTS (SELECT 1 FROM timetable_sessions assigned "
                "WHERE assigned.class_id=scoped_c.id AND assigned.status<>'CANCELLED' AND "
                "(assigned.teacher_id=users.id OR assigned.assistant_teacher_id=users.id OR EXISTS ("
                "SELECT 1 FROM timetable_session_teachers added_teacher "
                "WHERE added_teacher.session_id=assigned.id AND added_teacher.teacher_id=users.id)))))"
            )
            params.extend(sorted(scoped_class_ids))
        sql = "SELECT id,username,full_name,email,phone,date_of_birth,gender,nationality,account_code,permissions_json,department,position,active,version,updated_at,(SELECT branch_id FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=users.id) AS branch_id FROM users WHERE " + " AND ".join(filters) + " ORDER BY full_name,id"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        for row in rows:
            try:
                row["permissions"] = json.loads(row.pop("permissions_json") or "[]")
            except (TypeError, ValueError):
                row["permissions"] = []
            row["status"] = "ACTIVE" if row["active"] else "INACTIVE"
        return rows

    def add_teacher(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        username = clean_text(payload.get("username"), 80)
        email = clean_text(payload.get("email"), 254).lower()
        full_name = clean_text(payload.get("full_name"), 120)
        if not username or not email or not full_name or "@" not in email:
            raise AppError(400, "VALIDATION_ERROR", "username, full_name and valid email are required")
        dob = self._optional_date(payload.get("date_of_birth"), "date_of_birth")
        permissions = payload.get("permissions", [])
        if not isinstance(permissions, list):
            raise AppError(400, "VALIDATION_ERROR", "permissions must be a list")
        active_raw = str(payload.get("active", "1")).strip().upper()
        if active_raw not in {"1", "0", "TRUE", "FALSE", "ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "teacher status is invalid")
        active = 1 if active_raw in {"1", "TRUE", "ACTIVE"} else 0
        avatar_data = validated_avatar_data(payload.get("avatar_data", ""))
        selected_branch = self.resolve_branch_id(actor, payload.get("branch_id"))
        if selected_branch is None:
            raise AppError(409, "BRANCH_REQUIRED", "create a branch before creating a teacher")
        try:
            cur = self.db.execute(
                "INSERT INTO users(username,email,full_name,password_hash,role,phone,date_of_birth,gender,nationality,account_code,permissions_json,avatar_data,department,position,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (username, email, full_name, password_hash(payload.get("password") or secrets.token_urlsafe(18)), "TEACHER", clean_text(payload.get("phone"), 40), dob, clean_text(payload.get("gender"), 32), clean_text(payload.get("nationality"), 80), clean_text(payload.get("account_code"), 64), json.dumps(permissions, ensure_ascii=False), avatar_data, clean_text(payload.get("department"), 120), clean_text(payload.get("position"), 120), active),
            )
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_TEACHER", "username or email must be unique") from exc
        if selected_branch is not None:
            branch_actor = self.branch_actor(actor)
            self.branch_store.map_entity(
                entity="teacher", entity_id=int(cur.lastrowid),
                tenant_id=branch_actor.tenant_id, branch_id=selected_branch, commit=False,
            )
        self.db.commit()
        self.audit(actor["id"], "CREATE", "teacher", cur.lastrowid, {"username": username})
        return next(row for row in self.teachers(actor) if row["id"] == cur.lastrowid)

    def teacher_detail(self, actor: sqlite3.Row, teacher_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(teacher_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "teacher id must be numeric") from exc
        if not self.branch_store.scope_entity(self.branch_actor(actor), "teacher", parsed_id):
            raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        row = self.db.execute(
            "SELECT id,username,full_name,email,phone,date_of_birth,gender,nationality,account_code,permissions_json,"
            "department,position,avatar_data,active,version,updated_at,"
            "(SELECT branch_id FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=users.id) AS branch_id "
            "FROM users WHERE id=? AND role='TEACHER'", (parsed_id,),
        ).fetchone()
        if row is None:
            raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        data = dict(row)
        data["permissions"] = json.loads(data.pop("permissions_json") or "[]")
        data["status"] = "ACTIVE" if data["active"] else "INACTIVE"
        return data

    def update_teacher(self, actor: sqlite3.Row, teacher_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try: parsed_id = int(teacher_id)
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", "teacher id must be numeric") from exc
        current = self.db.execute("SELECT * FROM users WHERE id=? AND role='TEACHER'", (parsed_id,)).fetchone()
        if current is None: raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        if not self.branch_store.scope_entity(self.branch_actor(actor), "teacher", parsed_id):
            raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        version_token, updated_token = check_optimistic_conflict(current, {**payload, "full_body": True}, required_fields=("full_name", "email"))
        dob = self._optional_date(payload.get("date_of_birth", current["date_of_birth"]), "date_of_birth")
        permissions = payload.get("permissions", json.loads(current["permissions_json"] or "[]"))
        if not isinstance(permissions, list): raise AppError(400, "VALIDATION_ERROR", "permissions must be a list")
        active = payload.get("active", current["active"])
        active = int(bool(active)) if isinstance(active, bool) else (1 if str(active).upper() in {"1", "TRUE", "ACTIVE"} else 0)
        if not active and current["active"]:
            linked_class = self.db.execute(
                "SELECT 1 FROM classes c WHERE c.teacher_id=? UNION ALL "
                "SELECT 1 FROM timetable_sessions t WHERE t.status<>'CANCELLED' AND "
                + self._teacher_session_filter_sql("t") + " LIMIT 1",
                (parsed_id, *self._teacher_filter_params(parsed_id)),
            ).fetchone()
            if linked_class:
                raise AppError(409, "TEACHER_HAS_CLASSES", "Hãy bỏ giáo viên khỏi các lớp liên quan trước khi khóa tài khoản")
        branch_id = None
        if "branch_id" in payload:
            require_role(actor, "ADMIN")
            branch_id = self.resolve_branch_id(actor, payload["branch_id"])
            if branch_id is None:
                raise AppError(409, "BRANCH_REQUIRED", "select a branch before moving a teacher")
        params = [clean_text(payload.get("full_name", current["full_name"]), 120), clean_text(payload.get("email", current["email"]), 254).lower(), clean_text(payload.get("phone", current["phone"]), 40), dob, clean_text(payload.get("gender", current["gender"]), 32), clean_text(payload.get("nationality", current["nationality"]), 80), clean_text(payload.get("account_code", current["account_code"]), 64), json.dumps(permissions, ensure_ascii=False), clean_text(payload.get("department", current["department"]), 120), clean_text(payload.get("position", current["position"]), 120), validated_avatar_data(payload.get("avatar_data", current["avatar_data"])), active, parsed_id]
        predicate = "id=?"
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        cur = self.db.execute("UPDATE users SET full_name=?,email=?,phone=?,date_of_birth=?,gender=?,nationality=?,account_code=?,permissions_json=?,department=?,position=?,avatar_data=?,active=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
        if (version_token is not None or updated_token is not None) and cur.rowcount != 1:
            self.db.rollback()
            raise concurrency_conflict(self.db.execute("SELECT * FROM users WHERE id=?", (parsed_id,)).fetchone())
        if branch_id is not None:
            branch_actor = self.branch_actor(actor)
            self.branch_store.map_entity(entity="teacher", entity_id=parsed_id, tenant_id=branch_actor.tenant_id, branch_id=branch_id, commit=False)
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "teacher", parsed_id, {"active": active, "branch_id": branch_id})
        return next(row for row in self.teachers(actor, status="ACTIVE" if active else "INACTIVE") if row["id"] == parsed_id)

    def reset_teacher_password(self, actor: sqlite3.Row, teacher_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN")
        try:
            parsed_id = int(teacher_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "teacher id must be numeric") from exc
        current = self.db.execute("SELECT * FROM users WHERE id=? AND role='TEACHER'", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        if not self.branch_store.scope_entity(self.branch_actor(actor), "teacher", parsed_id):
            raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
        new_password = payload.get("new_password")
        if not isinstance(new_password, str) or not new_password.strip() or not 6 <= len(new_password) <= 512:
            raise AppError(400, "VALIDATION_ERROR", "Mật khẩu mới phải từ 6 ký tự")
        version_token, updated_token = check_optimistic_conflict(current, payload)
        predicate = "id=? AND role='TEACHER'"
        params: List[Any] = [password_hash(new_password), parsed_id]
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        cur = self.db.execute("UPDATE users SET password_hash=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
        if cur.rowcount != 1:
            self.db.rollback()
            raise concurrency_conflict(self.db.execute("SELECT * FROM users WHERE id=?", (parsed_id,)).fetchone())
        self.db.execute("DELETE FROM sessions WHERE user_id=?", (parsed_id,))
        self.db.commit()
        self.audit(actor["id"], "CHANGE_PASSWORD", "teacher", parsed_id, {})
        return {"id": parsed_id, "updated": True}

    def _parent_row(self, row: sqlite3.Row) -> Dict[str, Any]:
        result = row_dict(row) or {}
        try:
            student_ids = json.loads(result.get("student_ids_json") or "[]")
        except (TypeError, ValueError, json.JSONDecodeError):
            student_ids = []
        if not isinstance(student_ids, list):
            student_ids = []
        result["student_ids"] = [int(value) for value in student_ids if str(value).isdigit()]
        student_ids = result["student_ids"]
        if student_ids:
            marks = ",".join("?" for _ in student_ids)
            names = self.db.execute(f"SELECT full_name FROM students WHERE id IN ({marks}) ORDER BY id", tuple(student_ids)).fetchall()
            result["student_name"] = ", ".join(str(item["full_name"]) for item in names)
        else:
            result["student_name"] = ""
        result["fullname"] = result.get("full_name", "")
        result["dob"] = result.get("date_of_birth")
        result["code"] = result.get("parent_code", "")
        result["status"] = "Hoạt động" if str(result.get("status", "ACTIVE")).upper() == "ACTIVE" else "Đang khóa"
        result["center"] = result.get("center") or "Trung tâm"
        result["source"] = result.get("source_type") or ""
        result["password"] = ""
        result.pop("password_hash", None)
        return result

    def parents(
        self,
        actor: sqlite3.Row,
        query: str = "",
        status: str = "",
        branch_id: Any = None,
        source_type: str = "",
        source: str = "",
        student_count: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        sql = "SELECT p.* FROM parents p"
        clauses: List[str] = []
        params: List[Any] = []
        if query:
            needle = f"%{clean_text(query, 160)}%"
            clauses.append("(p.full_name LIKE ? OR p.username LIKE ? OR p.phone LIKE ? OR p.email LIKE ? OR p.parent_code LIKE ?)")
            params.extend([needle] * 5)
        if status:
            normalized = clean_text(status, 30)
            status_value = "ACTIVE" if normalized in {"ACTIVE", "Hoạt động"} else "INACTIVE" if normalized in {"INACTIVE", "Đang khóa"} else None
            if status_value is None and normalized.casefold() not in {"tất cả", "tất cả trạng thái", "chọn trạng thái"}:
                raise AppError(400, "VALIDATION_ERROR", "parent status is invalid")
            if status_value:
                clauses.append("p.status=?")
                params.append(status_value)
        normalized_source_type = clean_text(source_type, 80)
        if normalized_source_type and normalized_source_type.casefold() not in {"tất cả", "tất cả nguồn", "chọn nguồn"}:
            clauses.append("p.source_type=?")
            params.append(normalized_source_type)
        if source:
            needle = f"%{clean_text(source, 160)}%"
            clauses.append("(p.source_type LIKE ? OR p.source_id LIKE ?)")
            params.extend([needle, needle])
        scope_ids = self.scoped_entity_ids(actor, "parent", branch_id)
        if scope_ids is not None:
            if not scope_ids:
                return []
            marks = ",".join("?" for _ in scope_ids)
            clauses.append(f"p.id IN ({marks})")
            params.extend(sorted(scope_ids))
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY p.id DESC"
        rows = [self._parent_row(row) for row in self.db.execute(sql, params).fetchall()]
        normalized_student_count = clean_text(student_count, 80).casefold()
        if normalized_student_count not in {"", "tất cả", "tất cả phụ huynh"}:
            if normalized_student_count in {"phụ huynh có 1 học viên", "1 học viên"}:
                rows = [row for row in rows if len(row["student_ids"]) == 1]
            elif normalized_student_count in {"phụ huynh có nhiều học viên", "nhiều học viên"}:
                rows = [row for row in rows if len(row["student_ids"]) > 1]
            else:
                raise AppError(400, "VALIDATION_ERROR", "parent student count filter is invalid")
        return rows

    def parent_detail(self, actor: sqlite3.Row, parent_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        try:
            parsed = int(parent_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "parent id must be numeric") from exc
        row = self.db.execute("SELECT * FROM parents WHERE id=?", (parsed,)).fetchone()
        if row is None:
            raise AppError(404, "PARENT_NOT_FOUND", "parent not found")
        self.require_entity_scope(actor, "parent", parsed)
        return self._parent_row(row)

    def parent_accessible_student_ids(self, parent_id: int) -> List[int]:
        parent = self.db.execute(
            "SELECT student_id,student_ids_json FROM parents WHERE id=? AND status='ACTIVE'",
            (parent_id,),
        ).fetchone()
        if parent is None:
            return []
        try:
            raw_ids = json.loads(parent["student_ids_json"] or "[]")
        except (TypeError, ValueError, json.JSONDecodeError):
            raw_ids = []
        ids: List[int] = []
        if isinstance(raw_ids, list):
            for value in raw_ids:
                try:
                    parsed = int(value)
                except (TypeError, ValueError):
                    continue
                if parsed > 0 and parsed not in ids:
                    ids.append(parsed)
        # Older parent rows only had the required student_id foreign key.
        if not ids:
            try:
                legacy_id = int(parent["student_id"])
            except (TypeError, ValueError):
                legacy_id = 0
            if legacy_id > 0:
                ids.append(legacy_id)
        if not ids:
            return []
        marks = ",".join("?" for _ in ids)
        existing = self.db.execute(
            f"SELECT id FROM students WHERE id IN ({marks}) ORDER BY id", tuple(ids)
        ).fetchall()
        available = {int(row["id"]) for row in existing}
        return [student_id for student_id in ids if student_id in available]

    def _parent_student(self, actor: sqlite3.Row, student_id: Any) -> sqlite3.Row:
        if actor["role"] != "PARENT":
            raise AppError(403, "FORBIDDEN", "parent access is required")
        try:
            parsed = int(student_id)
            parent_id = int(actor["parent_id"])
        except (TypeError, ValueError, IndexError) as exc:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found") from exc
        if parsed not in self.parent_accessible_student_ids(parent_id):
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        row = self.db.execute(
            "SELECT id,student_code,full_name,status FROM students WHERE id=?", (parsed,)
        ).fetchone()
        if row is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        return row

    def parent_children(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        if actor["role"] != "PARENT":
            raise AppError(403, "FORBIDDEN", "parent access is required")
        try:
            parent_id = int(actor["parent_id"])
        except (TypeError, ValueError, IndexError) as exc:
            raise AppError(403, "FORBIDDEN", "parent access is unavailable") from exc
        student_ids = self.parent_accessible_student_ids(parent_id)
        if not student_ids:
            return []
        marks = ",".join("?" for _ in student_ids)
        students = self.db.execute(
            f"SELECT id,student_code,full_name,status FROM students WHERE id IN ({marks}) ORDER BY full_name COLLATE NOCASE,id",
            tuple(student_ids),
        ).fetchall()
        result: List[Dict[str, Any]] = []
        for student in students:
            classes = self.db.execute(
                "SELECT c.id,c.code,c.name,co.name AS course_name,c.status FROM enrollments e "
                "JOIN classes c ON c.id=e.class_id JOIN courses co ON co.id=c.course_id "
                "WHERE e.student_id=? AND e.status IN ('ENROLLED','COMPLETED') ORDER BY c.name,c.code",
                (student["id"],),
            ).fetchall()
            result.append({
                "id": int(student["id"]), "student_code": student["student_code"],
                "full_name": student["full_name"], "status": student["status"],
                "classes": rows_dict(classes),
            })
        return result

    def parent_child_dashboard(self, actor: sqlite3.Row, student_id: Any) -> Dict[str, Any]:
        student = self._parent_student(actor, student_id)
        parsed_id = int(student["id"])
        classes = self.db.execute(
            "SELECT c.id,c.code,c.name,c.status,c.start_date,c.end_date,co.name AS course_name "
            "FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN courses co ON co.id=c.course_id "
            "WHERE e.student_id=? AND e.status IN ('ENROLLED','COMPLETED') ORDER BY c.name,c.code",
            (parsed_id,),
        ).fetchall()
        sessions = self.db.execute(
            "SELECT ts.id,ts.session_date,ts.start_time,ts.end_time,ts.room,ts.status,"
            "c.code AS class_code,c.name AS class_name,co.name AS course_name,u.full_name AS teacher_name "
            "FROM timetable_sessions ts JOIN enrollments e ON e.class_id=ts.class_id "
            "JOIN classes c ON c.id=ts.class_id JOIN courses co ON co.id=c.course_id "
            "LEFT JOIN users u ON u.id=ts.teacher_id "
            "WHERE e.student_id=? AND e.status IN ('ENROLLED','COMPLETED') AND ts.status<>'CANCELLED' "
            "ORDER BY ts.session_date DESC,ts.start_time DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        attendance = self.db.execute(
            "SELECT a.session_date,a.status,a.homework_status,c.code AS class_code,c.name AS class_name "
            "FROM attendance a JOIN classes c ON c.id=a.class_id "
            "WHERE a.student_id=? ORDER BY a.session_date DESC,a.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        evaluation_rows = self.db.execute(
            "SELECT ev.session_date,ev.score,ev.criteria_scores_json,ev.note,c.code AS class_code,c.name AS class_name "
            "FROM evaluations ev JOIN classes c ON c.id=ev.class_id "
            "WHERE ev.student_id=? AND ev.status='PUBLISHED' ORDER BY ev.session_date DESC,ev.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        evaluations: List[Dict[str, Any]] = []
        for row in evaluation_rows:
            item = row_dict(row) or {}
            try:
                criteria = json.loads(item.pop("criteria_scores_json", "{}") or "{}")
            except (TypeError, ValueError, json.JSONDecodeError):
                criteria = {}
            item["criteria_scores"] = criteria if isinstance(criteria, (dict, list)) else {}
            evaluations.append(item)
        tests = self.db.execute(
            "SELECT t.name,t.test_date,t.max_score,tr.score,tr.note,c.code AS class_code,c.name AS class_name "
            "FROM test_results tr JOIN tests t ON t.id=tr.test_id JOIN classes c ON c.id=t.class_id "
            "WHERE tr.student_id=? AND t.status<>'DRAFT' ORDER BY t.test_date DESC,tr.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        homework = self.db.execute(
            "SELECT h.title,h.description,h.due_date,h.status,c.code AS class_code,c.name AS class_name "
            "FROM homework h JOIN classes c ON c.id=h.class_id "
            "JOIN enrollments e ON e.class_id=h.class_id AND e.student_id=? AND e.status IN ('ENROLLED','COMPLETED') "
            "WHERE h.status<>'DRAFT' ORDER BY h.due_date DESC,h.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        submissions = self.db.execute(
            "SELECT ts.session_date,ts.session_number,hs.submitted_at,hs.score,"
            "c.code AS class_code,c.name AS class_name FROM homework_submissions hs "
            "JOIN timetable_sessions ts ON ts.id=hs.session_id JOIN classes c ON c.id=ts.class_id "
            "JOIN enrollments e ON e.class_id=ts.class_id AND e.student_id=hs.student_id "
            "WHERE hs.student_id=? AND e.status IN ('ENROLLED','COMPLETED') "
            "ORDER BY ts.session_date DESC,ts.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        posts = self.db.execute(
            "SELECT p.content,p.posted_at,c.code AS class_code,c.name AS class_name "
            "FROM class_post_events p JOIN classes c ON c.id=p.class_id "
            "JOIN enrollments e ON e.class_id=p.class_id AND e.student_id=? AND e.status IN ('ENROLLED','COMPLETED') "
            "WHERE p.status='PUBLISHED' ORDER BY p.posted_at DESC,p.id DESC LIMIT 40",
            (parsed_id,),
        ).fetchall()
        return {
            "student": row_dict(student) or {}, "classes": rows_dict(classes),
            "sessions": rows_dict(sessions), "attendance": rows_dict(attendance),
            "evaluations": evaluations, "tests": rows_dict(tests),
            "homework": rows_dict(homework), "submissions": rows_dict(submissions),
            "class_posts": rows_dict(posts),
        }

    @staticmethod
    def _parent_student_ids(payload: Mapping[str, Any]) -> List[int]:
        raw = payload.get("student_ids", payload.get("student_id", []))
        if not isinstance(raw, list):
            raw = [raw] if raw not in (None, "") else []
        ids: List[int] = []
        for value in raw:
            try:
                parsed = int(value)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "student_ids must be numeric") from exc
            if parsed not in ids:
                ids.append(parsed)
        return ids

    def _validate_parent_student_branches(self, branch_id: int | None, student_ids: List[int]) -> None:
        """Keep a parent and every linked student in the same branch."""
        if branch_id is None or not student_ids:
            return
        marks = ",".join("?" for _ in student_ids)
        rows = self.db.execute(
            f"SELECT entity_id,branch_id FROM bm_entity_scopes "
            f"WHERE entity='student' AND entity_id IN ({marks})",
            tuple(student_ids),
        ).fetchall()
        if len(rows) != len(student_ids) or any(int(row["branch_id"]) != int(branch_id) for row in rows):
            raise AppError(409, "BRANCH_MISMATCH", "Học viên phải cùng chi nhánh với phụ huynh")

    def add_parent(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        full_name = clean_text(payload.get("fullname", payload.get("full_name")), 120)
        username = clean_text(payload.get("username"), 80)
        parent_code = clean_text(payload.get("code", payload.get("parent_code")), 64).upper()
        email = clean_text(payload.get("email"), 254).lower()
        password = payload.get("password")
        student_ids = self._parent_student_ids(payload)
        if not full_name or not username or not parent_code or not isinstance(password, str) or not password.strip() or not 6 <= len(password) <= 512 or not student_ids:
            raise AppError(400, "VALIDATION_ERROR", "fullname, username, a 6-to-512-character password, code and at least one student are required")
        if self.db.execute("SELECT 1 FROM parents WHERE username=? OR parent_code=? OR (email<>'' AND email=?)", (username, parent_code, email)).fetchone():
            raise AppError(409, "DUPLICATE_PARENT", "username, email or code already exists")
        marks = ",".join("?" for _ in student_ids)
        students = self.db.execute(f"SELECT id FROM students WHERE id IN ({marks})", tuple(student_ids)).fetchall()
        if len(students) != len(student_ids):
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        for student_id in student_ids:
            self.require_entity_scope(actor, "student", student_id)
        # Parents may remain tenant-wide for ADMIN/STAFF when no branch was
        # selected; managers and explicit branch writes are still validated.
        # CRM writes follow the same branch contract as the visible V7 form:
        # one active branch is selected automatically; an empty or ambiguous
        # production scope fails closed instead of inventing branches[0].
        branch_id = self.resolve_branch_id(actor, payload.get("branch_id"))
        if branch_id is None:
            raise AppError(409, "BRANCH_REQUIRED", "select a branch before creating a potential customer")
        self._validate_parent_student_branches(branch_id, student_ids)
        branch_row = self.db.execute(
            "SELECT name FROM bm_branches WHERE id=? AND status='active'", (branch_id,)
        ).fetchone()
        branch_label = clean_text(payload.get("branch"), 120) or (str(branch_row["name"]) if branch_row else "")
        status = "ACTIVE" if clean_text(payload.get("status", "Hoạt động"), 30) in {"ACTIVE", "Hoạt động"} else "INACTIVE"
        cur = self.db.execute(
            "INSERT INTO parents(parent_code,full_name,phone,email,username,password_hash,date_of_birth,gender,image_data,job,organization,position,zalo,facebook,address,student_ids_json,source_type,source_id,branch_id,relationship,student_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (parent_code, full_name, clean_text(payload.get("phone"), 40), email, username, password_hash(password), self._optional_date(payload.get("dob"), "dob"), clean_text(payload.get("gender"), 16), clean_text(payload.get("image_data"), 800000), clean_text(payload.get("job"), 120), clean_text(payload.get("organization"), 160), clean_text(payload.get("position"), 120), clean_text(payload.get("zalo"), 120), clean_text(payload.get("facebook"), 240), clean_text(payload.get("address"), 500), json.dumps(student_ids), clean_text(payload.get("source_type"), 80), clean_text(payload.get("source_id"), 80), branch_id, clean_text(payload.get("relationship", "Phụ huynh"), 40), student_ids[0], status),
        )
        if branch_id is not None:
            branch_actor = self.branch_actor(actor)
            self.branch_store.map_entity(entity="parent", entity_id=int(cur.lastrowid), tenant_id=branch_actor.tenant_id, branch_id=branch_id, commit=False)
        self.audit(actor["id"], "CREATE", "parent", cur.lastrowid, {"username": username})
        self.db.commit()
        return self.parent_detail(actor, cur.lastrowid)

    def update_parent(self, actor: sqlite3.Row, parent_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        current = self.parent_detail(actor, parent_id)
        try:
            parsed = int(parent_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "parent id must be numeric") from exc
        if payload.get("version") in (None, ""):
            raise AppError(428, "PRECONDITION_REQUIRED", "Dữ liệu cần phiên bản. Hãy tải lại rồi lưu lại.")
        try:
            version = int(payload.get("version"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "version must be numeric") from exc
        student_ids = self._parent_student_ids(payload) if any(key in payload for key in ("student_ids", "student_id")) else current.get("student_ids", [])
        if not student_ids:
            raise AppError(400, "VALIDATION_ERROR", "at least one student is required")
        marks = ",".join("?" for _ in student_ids)
        if self.db.execute(f"SELECT COUNT(*) FROM students WHERE id IN ({marks})", tuple(student_ids)).fetchone()[0] != len(student_ids):
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        for student_id in student_ids:
            self.require_entity_scope(actor, "student", student_id)
        username = clean_text(payload.get("username", current.get("username")), 80)
        email = clean_text(payload.get("email", current.get("email")), 254).lower()
        duplicate = self.db.execute("SELECT 1 FROM parents WHERE id<>? AND (username=? OR parent_code=? OR (email<>'' AND email=?))", (parsed, username, clean_text(payload.get("code", current.get("code")), 64).upper(), email)).fetchone()
        if duplicate:
            raise AppError(409, "DUPLICATE_PARENT", "username, email or code already exists")
        next_branch_id = self.resolve_branch_id(actor, payload.get("branch_id", current.get("branch_id")))
        if next_branch_id is None:
            raise AppError(409, "BRANCH_REQUIRED", "select a branch before saving")
        self._validate_parent_student_branches(next_branch_id, student_ids)
        raw_password = payload.get("password")
        password_changed = raw_password not in (None, "")
        if password_changed and (not isinstance(raw_password, str) or not raw_password.strip() or not 6 <= len(raw_password) <= 512):
            raise AppError(400, "VALIDATION_ERROR", "parent password must be 6 to 512 characters")
        password_hash_value = password_hash(raw_password) if password_changed else None
        status = "ACTIVE" if clean_text(payload.get("status", current.get("status")), 30) in {"ACTIVE", "Hoạt động"} else "INACTIVE"
        parent_code = clean_text(payload.get("code", current.get("code")), 64).upper()
        values = (parent_code, clean_text(payload.get("fullname", current.get("fullname")), 120), clean_text(payload.get("phone", current.get("phone")), 40), email, username, self._optional_date(payload.get("dob", current.get("dob")), "dob"), clean_text(payload.get("gender", current.get("gender")), 16), clean_text(payload.get("image_data", current.get("image_data")), 800000), clean_text(payload.get("job", current.get("job")), 120), clean_text(payload.get("organization", current.get("organization")), 160), clean_text(payload.get("position", current.get("position")), 120), clean_text(payload.get("zalo", current.get("zalo")), 120), clean_text(payload.get("facebook", current.get("facebook")), 240), clean_text(payload.get("address", current.get("address")), 500), json.dumps(student_ids), clean_text(payload.get("source_type", current.get("source_type")), 80), clean_text(payload.get("source_id", current.get("source_id")), 80), next_branch_id, student_ids[0], password_hash_value, status)
        try:
            cur = self.db.execute("UPDATE parents SET parent_code=?,full_name=?,phone=?,email=?,username=?,date_of_birth=?,gender=?,image_data=?,job=?,organization=?,position=?,zalo=?,facebook=?,address=?,student_ids_json=?,source_type=?,source_id=?,branch_id=?,student_id=?,password_hash=COALESCE(?,password_hash),status=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version= ?", (*values, parsed, version))
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_PARENT", "username, email or code already exists") from exc
        if cur.rowcount != 1:
            self.db.rollback()
            raise AppError(409, "CONFLICT", "Dữ liệu đã thay đổi. Hãy tải lại rồi lưu lại.")
        branch_actor = self.branch_actor(actor)
        if branch_actor is not None:
            self.branch_store.map_entity(entity="parent", entity_id=parsed, tenant_id=branch_actor.tenant_id, branch_id=next_branch_id, commit=False)
        if password_changed or status == "INACTIVE":
            self.db.execute("DELETE FROM parent_sessions WHERE parent_id=?", (parsed,))
        self.audit(actor["id"], "UPDATE", "parent", parsed, {"status": status, "password_changed": password_changed}, commit=False)
        self.db.commit()
        return self.parent_detail(actor, parsed)

    def _staff_row(self, row: sqlite3.Row) -> Dict[str, Any]:
        result = row_dict(row) or {}
        try:
            permissions = json.loads(result.get("permissions_json") or "[]")
        except (TypeError, ValueError, json.JSONDecodeError):
            permissions = []
        result["fullname"] = result.get("full_name", "")
        result["dob"] = result.get("date_of_birth")
        result["code"] = result.get("account_code", "")
        result["roles"] = permissions if isinstance(permissions, list) else []
        result["department"] = result.get("department", "")
        result["position"] = result.get("position", "")
        result["status"] = "Hoạt động" if result.get("active") else "Đang khóa"
        result["password"] = ""
        result.pop("password_hash", None)
        branch_rows = self.db.execute(
            "SELECT branch_id FROM bm_entity_scopes WHERE entity='staff' AND entity_id=? ORDER BY branch_id", (int(row["id"]),)
        ).fetchall()
        result["branch_ids"] = [int(item["branch_id"]) for item in branch_rows]
        result["branch_id"] = result["branch_ids"][0] if result["branch_ids"] else None
        return result

    def staff(self, actor: sqlite3.Row, query: str = "", status: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý trung tâm")
        clauses = ["role IN ('STAFF','BRANCH_MANAGER')"]
        params: List[Any] = []
        if query:
            needle = f"%{clean_text(query, 160)}%"
            clauses.append("(full_name LIKE ? OR username LIKE ? OR phone LIKE ? OR email LIKE ? OR account_code LIKE ?)")
            params.extend([needle] * 5)
        if status:
            normalized = clean_text(status, 30)
            if normalized in {"Hoạt động", "ACTIVE"}:
                clauses.append("active=1")
            elif normalized in {"Đang khóa", "INACTIVE"}:
                clauses.append("active=0")
        rows = self.db.execute("SELECT * FROM users WHERE " + " AND ".join(clauses) + " ORDER BY full_name,id", params).fetchall()
        return [self._staff_row(row) for row in rows]

    def staff_options(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, *STAFF_PERMISSION_GROUPS)
        rows = self.db.execute(
            "SELECT id,full_name FROM users WHERE role IN ('STAFF','BRANCH_MANAGER') AND active=1 ORDER BY full_name,id"
        ).fetchall()
        return rows_dict(rows)

    def add_staff(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        is_admin = actor["role"] == "ADMIN"
        if not is_admin:
            require_staff_group(actor, "Quản lý trung tâm")
        username = clean_text(payload.get("username"), 80)
        email = clean_text(payload.get("email"), 254).lower()
        full_name = clean_text(payload.get("fullname", payload.get("full_name")), 120)
        password = payload.get("password")
        if not username or not full_name or not isinstance(password, str) or len(password) < 6 or "@" not in email:
            raise AppError(400, "VALIDATION_ERROR", "fullname, username, valid email and password are required")
        if self.db.execute("SELECT 1 FROM users WHERE username=? OR email=?", (username, email)).fetchone():
            raise AppError(409, "DUPLICATE_STAFF", "username or email already exists")
        raw_roles = payload.get("roles", [])
        if not isinstance(raw_roles, list) or any(not isinstance(item, str) for item in raw_roles):
            raise AppError(400, "VALIDATION_ERROR", "roles must be a list of permission groups")
        permissions = list(dict.fromkeys(item.strip() for item in raw_roles if item.strip()))
        if any(item not in STAFF_PERMISSION_GROUPS for item in permissions):
            raise AppError(400, "VALIDATION_ERROR", "unknown staff permission group")
        if not is_admin:
            if "Giám đốc trung tâm" in permissions:
                raise AppError(403, "FORBIDDEN", "only ADMIN can grant the center director permission group")
            actor_groups = set(staff_permission_groups(actor))
            if any(item not in actor_groups for item in permissions):
                raise AppError(403, "FORBIDDEN", "cannot grant a permission group the actor does not have")
        explicit_role = clean_text(payload.get("role"), 40).upper().replace("-", "_")
        if explicit_role not in {"", "STAFF", "BRANCH_MANAGER"}:
            raise AppError(400, "VALIDATION_ERROR", "staff role is invalid")
        if not is_admin and explicit_role == "BRANCH_MANAGER":
            raise AppError(403, "FORBIDDEN", "only ADMIN can create a branch manager account")
        role = "BRANCH_MANAGER" if explicit_role == "BRANCH_MANAGER" else "STAFF"
        # Resolve and validate every manager branch before inserting the user.
        # Invalid assignments must leave no orphan account behind.
        branch_ids = self._write_branch_ids(actor, payload) if role == "BRANCH_MANAGER" else self._write_branch_ids(actor, payload)
        if not branch_ids:
            raise AppError(409, "BRANCH_REQUIRED", "create a branch before creating staff")
        if role == "BRANCH_MANAGER" and not branch_ids:
            raise AppError(400, "BRANCH_REQUIRED", "branch_id is required for a branch manager")
        cur = self.db.execute("INSERT INTO users(username,email,full_name,password_hash,role,phone,date_of_birth,gender,account_code,permissions_json,department,position,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)", (username, email, full_name, password_hash(password), role, clean_text(payload.get("phone"), 40), self._optional_date(payload.get("dob"), "dob"), clean_text(payload.get("gender"), 16), clean_text(payload.get("code"), 64), json.dumps(permissions, ensure_ascii=False), clean_text(payload.get("department"), 120), clean_text(payload.get("position"), 120)))
        staff_id = int(cur.lastrowid)
        if role == "BRANCH_MANAGER":
            branch_actor = self.branch_actor(actor)
            self.db.execute("INSERT OR REPLACE INTO bm_user_roles(user_id,tenant_id,role,active) VALUES(?,?,?,1)", (staff_id, branch_actor.tenant_id, role))
            for branch_id in branch_ids:
                self.branch_store.assign_manager(branch_actor, user_id=staff_id, branch_id=branch_id)
        if branch_ids:
            branch_actor = self.branch_actor(actor)
            self.branch_store.map_entity(
                entity="staff", entity_id=staff_id, tenant_id=branch_actor.tenant_id,
                branch_id=branch_ids[0], commit=False,
            )
            if "Giáo viên" in permissions:
                self.branch_store.map_entity(
                    entity="teacher", entity_id=staff_id, tenant_id=branch_actor.tenant_id,
                    branch_id=branch_ids[0], commit=False,
                )
        self.audit(actor["id"], "CREATE", "staff", staff_id, {"username": username, "role": role}, commit=False)
        self.db.commit()
        return self._staff_row(self.db.execute("SELECT * FROM users WHERE id=?", (staff_id,)).fetchone())

    def reset_staff_password(self, actor: sqlite3.Row, staff_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN")
        try:
            parsed_id = int(staff_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "staff id must be numeric") from exc
        current = self.db.execute("SELECT * FROM users WHERE id=? AND role IN ('STAFF','BRANCH_MANAGER')", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "STAFF_NOT_FOUND", "staff not found")
        new_password = payload.get("new_password")
        if not isinstance(new_password, str) or not new_password.strip() or not 6 <= len(new_password) <= 512:
            raise AppError(400, "VALIDATION_ERROR", "Mật khẩu mới phải từ 6 ký tự")
        version_token, updated_token = check_optimistic_conflict(current, payload)
        predicate = "id=? AND role IN ('STAFF','BRANCH_MANAGER')"
        params: List[Any] = [password_hash(new_password), parsed_id]
        if version_token is not None:
            predicate += " AND version=?"; params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"; params.append(updated_token)
        cur = self.db.execute("UPDATE users SET password_hash=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
        if cur.rowcount != 1:
            self.db.rollback()
            raise concurrency_conflict(self.db.execute("SELECT * FROM users WHERE id=?", (parsed_id,)).fetchone())
        self.db.execute("DELETE FROM sessions WHERE user_id=?", (parsed_id,))
        self.db.commit()
        self.audit(actor["id"], "CHANGE_PASSWORD", "staff", parsed_id, {})
        return {"id": parsed_id, "updated": True}

    def update_staff(self, actor: sqlite3.Row, staff_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Quản lý trung tâm")
        try:
            parsed = int(staff_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "staff id must be numeric") from exc
        current = self.db.execute("SELECT * FROM users WHERE id=? AND role IN ('STAFF','BRANCH_MANAGER')", (parsed,)).fetchone()
        if current is None:
            raise AppError(404, "STAFF_NOT_FOUND", "staff not found")
        if actor["role"] == "STAFF":
            target_groups = set(staff_permission_groups(current))
            if (
                current["role"] != "STAFF"
                or not target_groups
                or "Giám đốc trung tâm" in target_groups
                or not target_groups.issubset(set(staff_permission_groups(actor)))
            ):
                raise AppError(403, "FORBIDDEN", "cannot edit staff outside the actor's permission groups")
        if "role" in payload and clean_text(payload["role"], 40).upper().replace("-", "_") != current["role"]:
            raise AppError(403, "FORBIDDEN", "staff role cannot be changed")
        if payload.get("version") in (None, ""):
            raise AppError(428, "PRECONDITION_REQUIRED", "Dữ liệu cần phiên bản. Hãy tải lại rồi lưu lại.")
        try:
            version = int(payload.get("version"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "version must be numeric") from exc
        status = clean_text(payload.get("status", "Hoạt động" if current["active"] else "Đang khóa"), 30)
        if status not in {"Hoạt động", "ACTIVE", "Đang khóa", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "staff status is invalid")
        active = 0 if status in {"Đang khóa", "INACTIVE"} else 1
        permissions_json = current["permissions_json"] or "[]"
        changed_permissions: Optional[List[str]] = None
        if "roles" in payload:
            if current["role"] != "STAFF":
                raise AppError(400, "PERMISSIONS_NOT_APPLICABLE", "Nhóm quyền chỉ áp dụng cho nhân viên")
            raw_roles = payload["roles"]
            if not isinstance(raw_roles, list) or any(not isinstance(item, str) for item in raw_roles):
                raise AppError(400, "VALIDATION_ERROR", "roles must be a list of permission groups")
            changed_permissions = list(dict.fromkeys(item.strip() for item in raw_roles if item.strip()))
            if any(item not in STAFF_PERMISSION_GROUPS for item in changed_permissions):
                raise AppError(400, "VALIDATION_ERROR", "unknown staff permission group")
            if actor["role"] != "ADMIN":
                if "Giám đốc trung tâm" in changed_permissions:
                    raise AppError(403, "FORBIDDEN", "only ADMIN can grant the center director permission group")
                actor_groups = set(staff_permission_groups(actor))
                if any(item not in actor_groups for item in changed_permissions):
                    raise AppError(403, "FORBIDDEN", "cannot grant a permission group the actor does not have")
            try:
                existing_permissions = json.loads(permissions_json)
            except (TypeError, ValueError, json.JSONDecodeError):
                existing_permissions = []
            if not isinstance(existing_permissions, list):
                existing_permissions = []
            if changed_permissions != existing_permissions:
                permissions_json = json.dumps(changed_permissions, ensure_ascii=False)
        if "branch_ids" in payload or "branch_id" in payload:
            branch_ids = self._write_branch_ids(actor, payload)
        else:
            existing_scope = self.db.execute(
                "SELECT branch_id FROM bm_entity_scopes WHERE entity='staff' AND entity_id=? ORDER BY branch_id", (parsed,)
            ).fetchall()
            branch_ids = [int(item["branch_id"]) for item in existing_scope]
            if not branch_ids:
                resolved = self.resolve_branch_id(actor)
                branch_ids = [] if resolved is None else [resolved]
        if not branch_ids:
            raise AppError(409, "BRANCH_REQUIRED", "select a branch before saving")
        cur = self.db.execute("UPDATE users SET full_name=?,email=?,phone=?,date_of_birth=?,gender=?,account_code=?,permissions_json=?,department=?,position=?,active=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?", (clean_text(payload.get("fullname", current["full_name"]), 120), clean_text(payload.get("email", current["email"]), 254).lower(), clean_text(payload.get("phone", current["phone"]), 40), self._optional_date(payload.get("dob", current["date_of_birth"]), "dob"), clean_text(payload.get("gender", current["gender"]), 16), clean_text(payload.get("code", current["account_code"]), 64), permissions_json, clean_text(payload.get("department", current["department"]), 120), clean_text(payload.get("position", current["position"]), 120), active, parsed, version))
        if cur.rowcount != 1:
            self.db.rollback()
            raise AppError(409, "CONFLICT", "Dữ liệu đã thay đổi. Hãy tải lại rồi lưu lại.")
        branch_actor = self.branch_actor(actor)
        if branch_actor is not None:
            self.db.execute("DELETE FROM bm_entity_scopes WHERE entity='staff' AND entity_id=?", (parsed,))
            self.branch_store.map_entity(entity="staff", entity_id=parsed, tenant_id=branch_actor.tenant_id, branch_id=branch_ids[0], commit=False)
            self.db.execute("DELETE FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=?", (parsed,))
            effective_permissions = changed_permissions if changed_permissions is not None else list(staff_permission_groups(current))
            if current["role"] == "STAFF" and "Giáo viên" in effective_permissions:
                self.branch_store.map_entity(
                    entity="teacher", entity_id=parsed, tenant_id=branch_actor.tenant_id,
                    branch_id=branch_ids[0], commit=False,
                )
            if str(current["role"]).upper() == "BRANCH_MANAGER":
                self.db.execute("DELETE FROM bm_manager_assignments WHERE user_id=? AND tenant_id=?", (parsed, branch_actor.tenant_id))
                for branch_id in branch_ids:
                    self.db.execute(
                        "INSERT INTO bm_manager_assignments(tenant_id,branch_id,user_id,role,active) VALUES(?,?,?,?,1) ON CONFLICT(tenant_id,branch_id,user_id,role) DO UPDATE SET active=1",
                        (branch_actor.tenant_id, branch_id, parsed, "BRANCH_MANAGER"),
                    )
        audit_metadata: Dict[str, Any] = {"active": active}
        if changed_permissions is not None and permissions_json != (current["permissions_json"] or "[]"):
            audit_metadata["roles"] = changed_permissions
        self.audit(actor["id"], "UPDATE", "staff", parsed, audit_metadata, commit=False)
        self.db.commit()
        return self._staff_row(self.db.execute("SELECT * FROM users WHERE id=?", (parsed,)).fetchone())


    def update_profile(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Persist the safe profile fields exposed by /change_profile.

        Email, password, role, and tenant/access fields stay outside this
        contract. Phone and avatar are ordinary profile fields and persist on
        the disposable local store.
        """
        fullname = clean_text(payload.get("fullname", actor["full_name"]), 120)
        if not fullname:
            raise AppError(400, "VALIDATION_ERROR", "Họ và tên là bắt buộc")
        gender = clean_text(payload.get("gender", actor["gender"]), 8).upper()
        if gender not in {"", "M", "F"}:
            raise AppError(400, "VALIDATION_ERROR", "Giới tính không hợp lệ")
        dob = self._optional_date(payload.get("dob", actor["date_of_birth"]), "dob")
        phone = clean_text(payload.get("phone", actor["phone"]), 40)
        if phone and not re.fullmatch(r"[0-9+() .-]{3,40}", phone):
            raise AppError(400, "VALIDATION_ERROR", "Số điện thoại không hợp lệ")
        avatar_data = validated_avatar_data(payload.get("avatar_data", actor["avatar_data"]))
        values = (
            fullname,
            clean_text(payload.get("nickname", actor["english_name"]), 120),
            dob,
            gender,
            clean_text(payload.get("address", actor["address"]), 240),
            phone,
            clean_text(payload.get("skype", actor["skype"]), 120),
            clean_text(payload.get("facebook", actor["facebook"]), 240),
            clean_text(payload.get("zalo", actor["zalo"]), 120),
            clean_text(payload.get("note", actor["note"]), 1000),
            avatar_data,
            actor["id"],
        )
        self.db.execute(
            "UPDATE users SET full_name=?,english_name=?,date_of_birth=?,gender=?,address=?,phone=?,skype=?,facebook=?,zalo=?,note=?,avatar_data=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
            values,
        )
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "profile", actor["id"], {"fields": ["full_name", "english_name", "date_of_birth", "gender", "address", "phone", "skype", "facebook", "zalo", "note", "avatar_data"]})
        row = self.db.execute("SELECT * FROM users WHERE id=?", (actor["id"],)).fetchone()
        return public_user(row or actor)

    # EVIDENCE_DERIVED_LOCAL_CONTRACT: the reference Ca học private schema was
    # not observable.  This bounded catalogue is deliberately independent,
    # durable, and only contains fields seen on the classroom/timetable
    # surface: code, name, start/end time, and status.
    def session_slots(
        self,
        actor: sqlite3.Row,
        query: str = "",
        status: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER")
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(code LIKE ? OR name LIKE ?)")
            params.extend([needle, needle])
        if status:
            normalized = clean_text(status, 16).upper()
            if normalized not in {"ACTIVE", "INACTIVE"}:
                raise AppError(400, "VALIDATION_ERROR", "session slot status is invalid")
            filters.append("status=?")
            params.append(normalized)
        sql = "SELECT * FROM session_slots"
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY start_time,end_time,id"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        for row in rows:
            try:
                row["day_of_weeks"] = json.loads(row.get("day_of_weeks") or "[]")
            except (TypeError, ValueError):
                row["day_of_weeks"] = []
        return rows

    @staticmethod
    def _session_slot_days(value: Any) -> List[int]:
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except ValueError as exc:
                raise AppError(400, "VALIDATION_ERROR", "day_of_weeks must be a list") from exc
        if not isinstance(value, (list, tuple)) or not value:
            raise AppError(400, "VALIDATION_ERROR", "select at least one weekday")
        days: List[int] = []
        for day in value:
            if isinstance(day, bool):
                raise AppError(400, "VALIDATION_ERROR", "weekday must be between 0 and 6")
            if isinstance(day, int):
                parsed = day
            elif isinstance(day, str) and re.fullmatch(r"[0-6]", day):
                parsed = int(day)
            else:
                raise AppError(400, "VALIDATION_ERROR", "weekday must be between 0 and 6")
            if parsed < 0 or parsed > 6:
                raise AppError(400, "VALIDATION_ERROR", "weekday must be between 0 and 6")
            if parsed not in days:
                days.append(parsed)
        return sorted(days)

    def session_slot_detail(self, actor: sqlite3.Row, slot_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER")
        try:
            parsed_id = int(slot_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "session slot id must be numeric") from exc
        row = self.db.execute("SELECT * FROM session_slots WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "SESSION_SLOT_NOT_FOUND", "session slot not found")
        result = row_dict(row) or {}
        try:
            result["day_of_weeks"] = json.loads(result.get("day_of_weeks") or "[]")
        except (TypeError, ValueError):
            result["day_of_weeks"] = []
        return result

    def add_session_slot(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        start_time = self._time(payload.get("start_time"), "start_time")
        end_time = self._time(payload.get("end_time"), "end_time")
        # Legacy timetable API callers may create an unassigned reusable time
        # slot; the observed /setup/session UI always validates weekdays.
        days = self._session_slot_days(payload["day_of_weeks"]) if "day_of_weeks" in payload else []
        code = clean_text(payload.get("code") or ("CA-" + secrets.token_hex(6)), 32).upper()
        name = clean_text(payload.get("name") or f"{start_time}–{end_time}", 160)
        status = clean_text(payload.get("status") or "ACTIVE", 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "times, weekdays and a valid status are required")
        if end_time <= start_time:
            raise AppError(400, "VALIDATION_ERROR", "end_time must be after start_time")
        try:
            cur = self.db.execute(
                "INSERT INTO session_slots(code,name,start_time,end_time,day_of_weeks,status) VALUES(?,?,?,?,?,?)",
                (code, name, start_time, end_time, json.dumps(days), status),
            )
            self.audit(actor["id"], "CREATE", "session_slot", cur.lastrowid, {"code": code, "status": status}, commit=False)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_SESSION_SLOT", "session slot code must be unique") from exc
        return self.session_slot_detail(actor, cur.lastrowid)

    def update_session_slot(self, actor: sqlite3.Row, slot_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        current = self.session_slot_detail(actor, slot_id)
        start_time = self._time(payload.get("start_time", current["start_time"]), "start_time")
        end_time = self._time(payload.get("end_time", current["end_time"]), "end_time")
        days = self._session_slot_days(payload["day_of_weeks"]) if "day_of_weeks" in payload else current.get("day_of_weeks") or []
        code = clean_text(payload.get("code", current["code"]), 32).upper()
        name = clean_text(payload.get("name") or f"{start_time}–{end_time}", 160)
        status = clean_text(payload.get("status", current["status"]), 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "code, name, times and a valid status are required")
        if end_time <= start_time:
            raise AppError(400, "VALIDATION_ERROR", "end_time must be after start_time")
        try:
            self.db.execute(
                "UPDATE session_slots SET code=?,name=?,start_time=?,end_time=?,day_of_weeks=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (code, name, start_time, end_time, json.dumps(days), status, current["id"]),
            )
            self.audit(actor["id"], "UPDATE", "session_slot", current["id"], {"code": code, "status": status}, commit=False)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_SESSION_SLOT", "session slot code must be unique") from exc
        return self.session_slot_detail(actor, current["id"])

    def delete_session_slot(self, actor: sqlite3.Row, slot_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        current = self.session_slot_detail(actor, slot_id)
        linked = self.db.execute("SELECT COUNT(*) FROM timetable_sessions WHERE session_slot_id=?", (current["id"],)).fetchone()[0]
        if linked:
            raise AppError(409, "SESSION_SLOT_IN_USE", "session slot is linked to timetable sessions")
        self.db.execute("DELETE FROM session_slots WHERE id=?", (current["id"],))
        self.audit(actor["id"], "DELETE", "session_slot", current["id"], {"unlinked": True}, commit=False)
        self.db.commit()
        return {"id": current["id"], "deleted": True}

    def _session_slot_for_timetable(self, slot_id: Any, *, allow_inactive: bool = False) -> Optional[sqlite3.Row]:
        if slot_id in (None, ""):
            return None
        try:
            parsed_id = int(slot_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "session_slot_id must be numeric") from exc
        row = self.db.execute("SELECT * FROM session_slots WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "SESSION_SLOT_NOT_FOUND", "session slot not found")
        if not allow_inactive and row["status"] != "ACTIVE":
            raise AppError(409, "SESSION_SLOT_INACTIVE", "inactive session slot cannot be scheduled")
        return row

    def classrooms(
        self,
        actor: sqlite3.Row,
        query: str = "",
        status: str = "",
    ) -> List[Dict[str, Any]]:
        """List the local room catalogue from the observed setup surface.

        The room catalogue is needed by class schedulers and timetable readers.
        Mutations remain limited to ADMIN/STAFF in the dedicated write methods.
        """
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER", "TEACHER")
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(code LIKE ? OR name LIKE ? OR description LIKE ?)")
            params.extend([needle, needle, needle])
        if status:
            normalized = clean_text(status, 32).upper()
            # Native and compact select renderers use the visible sentinel
            # label for an unfiltered state. Treat it exactly like an omitted
            # query so a no-match text search never becomes a 400.
            if normalized in {"", "TẤT CẢ", "ALL"}:
                normalized = ""
            if normalized and normalized not in {"ACTIVE", "INACTIVE"}:
                raise AppError(400, "VALIDATION_ERROR", "classroom status is invalid")
            if normalized:
                filters.append("status=?")
                params.append(normalized)
        sql = "SELECT * FROM classrooms"
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY name COLLATE NOCASE, id"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def classroom_detail(self, actor: sqlite3.Row, classroom_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(classroom_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "classroom id must be numeric") from exc
        row = self.db.execute("SELECT * FROM classrooms WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "CLASSROOM_NOT_FOUND", "classroom not found")
        return row_dict(row) or {}

    def add_classroom(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        code = clean_text(payload.get("code"), 32).upper()
        name = clean_text(payload.get("name"), 160)
        description = clean_text(payload.get("description", ""), 1000)
        capacity = self._integer(payload.get("capacity", 0), "capacity", minimum=0)
        status = clean_text(payload.get("status") or "ACTIVE", 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "code, name and a valid status are required")
        try:
            cur = self.db.execute(
                "INSERT INTO classrooms(code,name,capacity,description,status) VALUES(?,?,?,?,?)",
                (code, name, capacity, description, status),
            )
            self.audit(actor["id"], "CREATE", "classroom", cur.lastrowid, {"code": code, "status": status}, commit=False)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_CLASSROOM", "classroom code must be unique") from exc
        return self.classroom_detail(actor, cur.lastrowid)

    def update_classroom(self, actor: sqlite3.Row, classroom_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        current = self.classroom_detail(actor, classroom_id)
        code = clean_text(payload.get("code", current["code"]), 32).upper()
        name = clean_text(payload.get("name", current["name"]), 160)
        description = clean_text(payload.get("description", current["description"]), 1000)
        capacity = self._integer(payload.get("capacity", current["capacity"]), "capacity", minimum=0)
        status = clean_text(payload.get("status", current["status"]), 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "code, name and a valid status are required")
        try:
            self.db.execute(
                "UPDATE classrooms SET code=?,name=?,capacity=?,description=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (code, name, capacity, description, status, current["id"]),
            )
            self.audit(actor["id"], "UPDATE", "classroom", current["id"], {"code": code, "status": status}, commit=False)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_CLASSROOM", "classroom code must be unique") from exc
        return self.classroom_detail(actor, current["id"])

    def delete_classroom(self, actor: sqlite3.Row, classroom_id: Any) -> Dict[str, Any]:
        """Delete an unreferenced classroom; retain linked catalog rows."""
        require_role(actor, "ADMIN", "STAFF")
        current = self.classroom_detail(actor, classroom_id)
        references = self.db.execute(
            "SELECT 1 FROM classes WHERE lower(trim(room)) IN (lower(trim(?)), lower(trim(?))) LIMIT 1",
            (current["code"], current["name"]),
        ).fetchone()
        if references is None:
            references = self.db.execute(
                "SELECT 1 FROM timetable_sessions WHERE classroom_id=? "
                "OR (classroom_id IS NULL AND lower(trim(room)) IN (lower(trim(?)), lower(trim(?)))) LIMIT 1",
                (current["id"], current["code"], current["name"]),
            ).fetchone()
        if references is not None:
            raise AppError(409, "CLASSROOM_IN_USE", "Phòng học đang được lớp hoặc buổi học sử dụng")
        cursor = self.db.execute("DELETE FROM classrooms WHERE id=?", (current["id"],))
        if cursor.rowcount != 1:
            raise AppError(404, "CLASSROOM_NOT_FOUND", "classroom not found")
        self.audit(actor["id"], "DELETE", "classroom", current["id"], {"code": current["code"]}, commit=False)
        self.db.commit()
        return {"id": current["id"], "code": current["code"], "deleted": True}

    @staticmethod
    def _course_active(payload: Dict[str, Any], default: int = 1) -> int:
        raw = payload.get("status", payload.get("active"))
        if raw is None or raw == "":
            return default
        if raw in (True, 1, "1", "Hoạt động", "ACTIVE"):
            return 1
        if raw in (False, 0, "0", "Tạm khóa", "Ngừng hoạt động", "INACTIVE"):
            return 0
        raise AppError(400, "VALIDATION_ERROR", "invalid course status")

    def courses(self, query: str = "", user: Optional[sqlite3.Row] = None) -> List[Dict[str, Any]]:
        params: List[Any] = []
        sql = """
            SELECT courses.*,
                   (SELECT COUNT(*) FROM course_assignments a
                     WHERE a.course_id=courses.id) AS test_count
              FROM courses
             WHERE 1=1
        """
        if user is None or user["role"] not in {"ADMIN", "STAFF"}:
            sql += " AND courses.active=1"
        if user is not None and user["role"] == "TEACHER":
            sql += " AND EXISTS (SELECT 1 FROM classes c WHERE c.course_id=courses.id AND " + self._teacher_class_filter_sql("c") + ")"
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user is not None and user["role"] == "STUDENT":
            sql += " AND EXISTS (SELECT 1 FROM classes c JOIN enrollments e ON e.class_id=c.id JOIN students s ON s.id=e.student_id WHERE c.course_id=courses.id AND e.status='ENROLLED' AND s.user_id=?)"
            params.append(user["id"])
        if query:
            sql += " AND (code LIKE ? OR name LIKE ? OR level LIKE ? OR subject LIKE ?)"
            needle = "%" + query + "%"
            params.extend([needle, needle, needle, needle])
        sql += " ORDER BY name"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def course(self, course_id: Any, user: Optional[sqlite3.Row] = None) -> Dict[str, Any]:
        try:
            parsed_id = int(course_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "course id must be numeric") from exc
        sql = """
            SELECT courses.*,
                   (SELECT COUNT(*) FROM course_assignments a
                     WHERE a.course_id=courses.id) AS test_count
              FROM courses
             WHERE courses.id=?
        """
        params: List[Any] = [parsed_id]
        if user is not None and user["role"] not in {"ADMIN", "STAFF"}:
            sql += " AND courses.active=1"
        if user is not None and user["role"] == "TEACHER":
            sql += " AND EXISTS (SELECT 1 FROM classes c WHERE c.course_id=courses.id AND " + self._teacher_class_filter_sql("c") + ")"
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user is not None and user["role"] == "STUDENT":
            sql += " AND EXISTS (SELECT 1 FROM classes c JOIN enrollments e ON e.class_id=c.id JOIN students s ON s.id=e.student_id WHERE c.course_id=courses.id AND e.status='ENROLLED' AND s.user_id=?)"
            params.append(user["id"])
        row = self.db.execute(sql, params).fetchone()
        if row is None:
            raise AppError(404, "COURSE_NOT_FOUND", "course not found")
        return row_dict(row) or {}

    def course_classes(self, actor: sqlite3.Row, course_id: Any) -> List[Dict[str, Any]]:
        """Return persisted classes for a course within the actor's normal scope."""
        course = self.course(course_id, actor)
        return self.classes(actor, course_id=course["id"])

    def course_syllabus(self, actor: sqlite3.Row, course_id: Any) -> Dict[str, Any]:
        course = self.course(course_id, actor)
        rows = self.db.execute(
            "SELECT session_number,title,content,updated_at FROM course_syllabus_sessions WHERE course_id=? ORDER BY session_number",
            (course["id"],),
        ).fetchall()
        document = self.db.execute(
            "SELECT filename,mime_type,length(file_bytes) AS size,updated_at FROM course_syllabus_documents WHERE course_id=?",
            (course["id"],),
        ).fetchone()
        return {"course_id": course["id"], "sessions_count": course["sessions_count"],
                "sessions": rows_dict(rows), "document": row_dict(document)}

    def save_course_syllabus_session(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        number = self._integer(payload.get("session_number"), "session_number", minimum=1)
        if number is None:
            raise AppError(400, "VALIDATION_ERROR", "session_number is required")
        if course["sessions_count"] and number > course["sessions_count"]:
            raise AppError(400, "VALIDATION_ERROR", "session_number exceeds the course session count")
        title = clean_text(payload.get("title"), 160)
        content_value = payload.get("content", "")
        if not isinstance(content_value, str) or len(content_value) > 4000:
            raise AppError(400, "VALIDATION_ERROR", "lesson content must be text of at most 4000 characters")
        content = content_value.strip()
        if not title:
            raise AppError(400, "VALIDATION_ERROR", "lesson title is required")
        self.db.execute(
            "INSERT INTO course_syllabus_sessions(course_id,session_number,title,content) VALUES(?,?,?,?) "
            "ON CONFLICT(course_id,session_number) DO UPDATE SET title=excluded.title,content=excluded.content,updated_at=CURRENT_TIMESTAMP",
            (course["id"], number, title, content),
        )
        self.db.commit()
        self.audit(actor["id"], "UPSERT", "course_syllabus_session", course["id"], {"session_number": number})
        return self.course_syllabus(actor, course["id"])

    def delete_course_syllabus_session(self, actor: sqlite3.Row, course_id: Any, session_number: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        number = self._integer(session_number, "session_number", minimum=1)
        if number is None:
            raise AppError(400, "VALIDATION_ERROR", "session_number is required")
        linked_plans = int(self.db.execute(
            "SELECT COUNT(*) FROM course_lecture_plans WHERE course_id=? AND session_number=?",
            (course["id"], number),
        ).fetchone()[0])
        if linked_plans:
            raise AppError(
                409,
                "SYLLABUS_SESSION_HAS_LECTURE_PLAN",
                "Buổi học đang có giáo án. Hãy xóa giáo án trước khi xóa buổi học.",
            )
        deleted = self.db.execute(
            "DELETE FROM course_syllabus_sessions WHERE course_id=? AND session_number=?", (course["id"], number)
        ).rowcount
        self.db.commit()
        if not deleted:
            raise AppError(404, "SYLLABUS_SESSION_NOT_FOUND", "lesson not found")
        self.audit(actor["id"], "DELETE", "course_syllabus_session", course["id"], {"session_number": number})
        return {"session_number": number, "deleted": True}

    def save_course_syllabus_document(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        filename = Path(str(payload.get("filename", "")).replace("\\", "/")).name
        filename = clean_text(filename, 120)
        extension = Path(filename).suffix.lower()
        allowed = {".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                   ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".csv": "text/csv"}
        if not filename or extension not in allowed:
            raise AppError(400, "VALIDATION_ERROR", "syllabus file must be PDF, DOCX, XLSX or CSV")
        encoded = payload.get("content_base64")
        if not isinstance(encoded, str) or len(encoded) > 6_700_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", "syllabus file must be at most 5 MB")
        try:
            raw = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid syllabus file encoding") from exc
        if not raw or len(raw) > 5_000_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", "syllabus file must be at most 5 MB")
        if extension == ".pdf" and not raw.startswith(b"%PDF-"):
            raise AppError(400, "VALIDATION_ERROR", "invalid PDF file")
        if extension in {".docx", ".xlsx"} and not raw.startswith(b"PK\x03\x04"):
            raise AppError(400, "VALIDATION_ERROR", "invalid Office file")
        self.db.execute(
            "INSERT INTO course_syllabus_documents(course_id,filename,mime_type,file_bytes) VALUES(?,?,?,?) "
            "ON CONFLICT(course_id) DO UPDATE SET filename=excluded.filename,mime_type=excluded.mime_type,file_bytes=excluded.file_bytes,updated_at=CURRENT_TIMESTAMP",
            (course["id"], filename, allowed[extension], raw),
        )
        self.db.commit()
        self.audit(actor["id"], "UPSERT", "course_syllabus_document", course["id"], {"filename": filename, "size": len(raw)})
        return self.course_syllabus(actor, course["id"])["document"]

    def course_syllabus_document(self, actor: sqlite3.Row, course_id: Any) -> Dict[str, Any]:
        course = self.course(course_id, actor)
        row = self.db.execute("SELECT filename,mime_type,file_bytes FROM course_syllabus_documents WHERE course_id=?", (course["id"],)).fetchone()
        if row is None:
            raise AppError(404, "SYLLABUS_DOCUMENT_NOT_FOUND", "syllabus document not found")
        return {"filename": row["filename"], "mime_type": row["mime_type"],
                "content_base64": base64.b64encode(row["file_bytes"]).decode("ascii")}

    def delete_course_syllabus_document(self, actor: sqlite3.Row, course_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        deleted = self.db.execute("DELETE FROM course_syllabus_documents WHERE course_id=?", (course["id"],)).rowcount
        self.db.commit()
        if not deleted:
            raise AppError(404, "SYLLABUS_DOCUMENT_NOT_FOUND", "syllabus document not found")
        self.audit(actor["id"], "DELETE", "course_syllabus_document", course["id"], {})
        return {"deleted": True}

    @staticmethod
    def _course_lecture_text(value: Any, field: str) -> str:
        text = value if isinstance(value, str) else ("" if value is None else str(value))
        text = text.replace("\r\n", "\n").replace("\r", "\n").strip()
        if "\x00" in text or len(text) > 10000:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be plain text of at most 10000 characters")
        return text

    @staticmethod
    def _course_lecture_rich_text(value: Any, field: str) -> str:
        text = value if isinstance(value, str) else ("" if value is None else str(value))
        text = text.replace("\r\n", "\n").replace("\r", "\n").strip()
        if "\x00" in text:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be valid text")
        if len(text) > 400_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", f"{field} content exceeds the allowed size")
        non_image_text = re.sub(r"<img\b[^>]*>", "", text, flags=re.IGNORECASE)
        sanitized = sanitize_rich_text(text, allow_inline_images=True)
        if len(non_image_text) > 10_000 or len(sanitized) > 400_000:
            raise AppError(400, "VALIDATION_ERROR", f"{field} text must be at most 10000 characters and inline images must be within the size limit")
        return sanitized

    @staticmethod
    def _course_lecture_file_values(
        raw_name: Any, encoded_file: Any, *, file_label: str = "Tệp bài giảng",
    ) -> Tuple[str, str, bytes]:
        allowed_types = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
        }
        if not isinstance(raw_name, str):
            message = (
                "attachment_name is required" if file_label == "Tệp bài giảng"
                else "Tên tệp đính kèm là bắt buộc"
            )
            raise AppError(400, "VALIDATION_ERROR", message)
        file_name = re.split(r"[\\/]", raw_name)[-1]
        file_name = re.sub(r"[\x00-\x1f\x7f]", "", file_name).strip()[:200]
        suffix = Path(file_name).suffix.casefold()
        detected_type = allowed_types.get(suffix)
        if not file_name or detected_type is None:
            message = (
                "Tệp phải là PDF, DOCX, PPTX, XLSX, PNG, JPG hoặc WEBP" if file_label == "Tệp bài giảng"
                else "Tệp đính kèm phải là PDF, DOCX, PPTX, XLSX, PNG, JPG hoặc WEBP"
            )
            raise AppError(400, "VALIDATION_ERROR", message)
        if not isinstance(encoded_file, str):
            raise AppError(400, "VALIDATION_ERROR", "attachment_base64 is invalid")
        if len(encoded_file) > 7_100_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", f"{file_label} tối đa 5 MiB")
        try:
            decoded = base64.b64decode(encoded_file, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "Tệp tải lên không hợp lệ") from exc
        if not decoded or len(decoded) > 5 * 1024 * 1024:
            status = 400 if not decoded else 413
            code = "VALIDATION_ERROR" if not decoded else "PAYLOAD_TOO_LARGE"
            raise AppError(status, code, f"{file_label} phải lớn hơn 0 và tối đa 5 MiB")
        signatures = {
            ".pdf": decoded.startswith(b"%PDF-"),
            ".png": decoded.startswith(b"\x89PNG\r\n\x1a\n"),
            ".jpg": decoded.startswith(b"\xff\xd8\xff"),
            ".jpeg": decoded.startswith(b"\xff\xd8\xff"),
            ".webp": decoded.startswith(b"RIFF") and decoded[8:12] == b"WEBP",
            ".docx": decoded.startswith(b"PK\x03\x04"),
            ".pptx": decoded.startswith(b"PK\x03\x04"),
            ".xlsx": decoded.startswith(b"PK\x03\x04"),
        }
        if not signatures.get(suffix, False):
            raise AppError(400, "VALIDATION_ERROR", "Nội dung tệp không khớp với phần mở rộng")
        return file_name, detected_type, decoded

    @staticmethod
    def _course_lecture_attachment_values(
        payload: Dict[str, Any], current: Optional[sqlite3.Row],
    ) -> Tuple[str, str, Optional[bytes]]:
        name = str(current["attachment_name"] or "") if current else ""
        media_type = str(current["attachment_type"] or "") if current else ""
        data = bytes(current["attachment_data"]) if current and current["attachment_data"] is not None else None
        if payload.get("clear_attachment") in (True, 1, "true", "1"):
            name, media_type, data = "", "", None

        encoded_file = payload.get("attachment_base64")
        if encoded_file is None:
            return name, media_type, data
        return CenterEduService._course_lecture_file_values(payload.get("attachment_name"), encoded_file)

    def course_lecture_plans(self, actor: sqlite3.Row, course_id: Any) -> List[Dict[str, Any]]:
        self._require_course_lecture_route(actor)
        course = self.course(course_id, actor)
        rows = self.db.execute(
            "SELECT p.id,p.course_id,p.session_number,s.title AS lesson_title,p.title,p.content,p.homework,p.equipment,"
            "p.attachment_name,p.attachment_type,p.created_at,p.updated_at "
            "FROM course_lecture_plans p JOIN course_syllabus_sessions s "
            "ON s.course_id=p.course_id AND s.session_number=p.session_number "
            "WHERE p.course_id=? ORDER BY p.session_number,p.id",
            (course["id"],),
        ).fetchall()
        plans = rows_dict(rows)
        file_rows = self.db.execute(
            "SELECT f.id,f.lecture_id,f.file_name,f.mime_type,f.file_size,f.is_legacy "
            "FROM course_lecture_plan_files f JOIN course_lecture_plans p ON p.id=f.lecture_id "
            "WHERE p.course_id=? ORDER BY f.lecture_id,f.id",
            (course["id"],),
        ).fetchall()
        files_by_lecture: Dict[int, List[Dict[str, Any]]] = {}
        for file_row in file_rows:
            file_item = row_dict(file_row) or {}
            files_by_lecture.setdefault(int(file_item["lecture_id"]), []).append(file_item)
        for plan in plans:
            plan["content"] = sanitize_rich_text(plan["content"] or "", allow_inline_images=True)
            plan["homework"] = sanitize_rich_text(plan["homework"] or "", allow_inline_images=True)
            attachments = files_by_lecture.get(int(plan["id"]), [])
            plan["attachments"] = attachments
            if attachments:
                plan["attachment_name"] = attachments[0]["file_name"]
                plan["attachment_type"] = attachments[0]["mime_type"]
        return plans

    def _course_lecture_import_preview(self, actor: sqlite3.Row, course_id: Any, payload: Any) -> Dict[str, Any]:
        self._require_course_lecture_route(actor)
        require_role(actor, "ADMIN", "STAFF")
        if not isinstance(payload, dict):
            raise AppError(400, "VALIDATION_ERROR", "Dữ liệu nhập giáo án không hợp lệ")
        course = self.course(course_id, actor)
        try:
            filename, rows = parse_lesson_workbook(payload.get("filename"), payload.get("content_base64"))
        except LessonWorkbookError as exc:
            raise AppError(exc.status, exc.code, str(exc)) from exc
        sessions_count = int(course.get("sessions_count") or 0)
        for row in rows:
            number = int(row["session_number"])
            if sessions_count and number > sessions_count:
                raise AppError(
                    400, "VALIDATION_ERROR",
                    f"STT bài học {number} vượt quá số buổi của khóa học ({sessions_count}).",
                )
            self._course_lecture_rich_text(row.get("content", ""), "content")
            self._course_lecture_rich_text(row.get("homework", ""), "homework")
            self._course_lecture_text(row.get("equipment", ""), "equipment")
        numbers = {int(row["session_number"]) for row in rows}
        existing = self.db.execute(
            "SELECT session_number FROM course_lecture_plans WHERE course_id=?", (course["id"],),
        ).fetchall()
        conflicts = sorted(numbers.intersection(int(row["session_number"]) for row in existing))
        return {
            "course_id": int(course["id"]),
            "course_name": str(course["name"]),
            "filename": filename,
            "sessions_count": sessions_count,
            "rows": rows,
            "conflicts": conflicts,
            "can_import": not conflicts,
        }

    def preview_course_lecture_plan_import(self, actor: sqlite3.Row, course_id: Any, payload: Any) -> Dict[str, Any]:
        """Read-only validation and preview for the observed lesson-plan workbook flow."""
        return self._course_lecture_import_preview(actor, course_id, payload)

    def import_course_lecture_plans(self, actor: sqlite3.Row, course_id: Any, payload: Any) -> Dict[str, Any]:
        """Import validated lesson rows atomically without replacing existing plans."""
        self._require_course_lecture_route(actor)
        require_role(actor, "ADMIN", "STAFF")
        try:
            self.db.execute("BEGIN IMMEDIATE")
            preview = self._course_lecture_import_preview(actor, course_id, payload)
            if preview["conflicts"]:
                numbers = ", ".join(str(number) for number in preview["conflicts"])
                raise AppError(
                    409, "LECTURE_PLAN_IMPORT_CONFLICT",
                    f"Đã có giáo án cho buổi {numbers}. Hãy tải lại danh sách và gỡ các dòng bị trùng trước khi nhập.",
                )
            course_id_value = int(preview["course_id"])
            for row in preview["rows"]:
                number = int(row["session_number"])
                title = clean_text(row["title"], 160)
                content = self._course_lecture_rich_text(row.get("content", ""), "content")
                homework = self._course_lecture_rich_text(row.get("homework", ""), "homework")
                equipment = self._course_lecture_text(row.get("equipment", ""), "equipment")
                self.db.execute(
                    "INSERT INTO course_syllabus_sessions(course_id,session_number,title,content) VALUES(?,?,?,?) "
                    "ON CONFLICT(course_id,session_number) DO NOTHING",
                    (course_id_value, number, title, ""),
                )
                self.db.execute(
                    "INSERT INTO course_lecture_plans(course_id,session_number,title,content,homework,equipment,created_by,updated_by) "
                    "VALUES(?,?,?,?,?,?,?,?)",
                    (course_id_value, number, title, content, homework, equipment, actor["id"], actor["id"]),
                )
            self.audit(actor["id"], "IMPORT", "course_lecture_plan", course_id_value, {
                "filename": preview["filename"],
                "session_numbers": [int(row["session_number"]) for row in preview["rows"]],
                "count": len(preview["rows"]),
            }, commit=False)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        plans = self.course_lecture_plans(actor, course_id_value)
        imported_numbers = {int(row["session_number"]) for row in preview["rows"]}
        return {
            "course_id": course_id_value,
            "imported": len(imported_numbers),
            "rows": [plan for plan in plans if int(plan["session_number"]) in imported_numbers],
        }

    def course_lecture_file(
        self, actor: sqlite3.Row, course_id: Any, lecture_id: Any, attachment_id: Any = None,
    ) -> Dict[str, str]:
        self._require_course_lecture_route(actor)
        course = self.course(course_id, actor)
        parsed_id = self._integer(lecture_id, "lecture id", minimum=1)
        if attachment_id is not None:
            file_id = self._integer(attachment_id, "attachment id", minimum=1)
            row = self.db.execute(
                "SELECT f.file_name,f.mime_type,f.file_data FROM course_lecture_plan_files f "
                "JOIN course_lecture_plans p ON p.id=f.lecture_id "
                "WHERE f.id=? AND p.id=? AND p.course_id=?",
                (file_id, parsed_id, course["id"]),
            ).fetchone()
        else:
            row = self.db.execute(
                "SELECT p.attachment_name AS file_name,p.attachment_type AS mime_type,p.attachment_data AS file_data "
                "FROM course_lecture_plans p WHERE p.id=? AND p.course_id=?",
                (parsed_id, course["id"]),
            ).fetchone()
            if row is not None and row["file_data"] is None:
                row = self.db.execute(
                    "SELECT f.file_name,f.mime_type,f.file_data FROM course_lecture_plan_files f "
                    "WHERE f.lecture_id=? ORDER BY f.id LIMIT 1",
                    (parsed_id,),
                ).fetchone()
        if row is None or row["file_data"] is None:
            raise AppError(404, "LECTURE_PLAN_FILE_NOT_FOUND", "Không tìm thấy tệp giáo án")
        return {
            "file_name": str(row["file_name"]),
            "file_type": str(row["mime_type"]),
            "file_base64": base64.b64encode(bytes(row["file_data"])).decode("ascii"),
        }

    def _course_lecture_plan_attachment_values(
        self, lecture_id: Optional[int], payload: Any,
    ) -> List[Dict[str, Any]]:
        if not isinstance(payload, list):
            raise AppError(400, "VALIDATION_ERROR", "attachments must be a list")
        if len(payload) > 20:
            raise AppError(400, "VALIDATION_ERROR", "Tối đa 20 tệp bài giảng")
        existing_rows = self.db.execute(
            "SELECT id,file_name,mime_type,file_size,file_data,is_legacy FROM course_lecture_plan_files "
            "WHERE lecture_id=? ORDER BY id", (lecture_id,),
        ).fetchall() if lecture_id is not None else []
        existing_by_id = {int(row["id"]): row for row in existing_rows}
        seen_ids = set()
        values: List[Dict[str, Any]] = []
        total_size = 0
        for item in payload:
            if not isinstance(item, dict):
                raise AppError(400, "VALIDATION_ERROR", "Mỗi tệp bài giảng phải là một đối tượng")
            raw_id = item.get("id")
            if raw_id is not None:
                file_id = self._integer(raw_id, "attachment id", minimum=1)
                row = existing_by_id.get(file_id)
                if row is None or file_id in seen_ids:
                    raise AppError(404, "LECTURE_PLAN_FILE_NOT_FOUND", "Không tìm thấy tệp bài giảng")
                seen_ids.add(file_id)
                value = dict(row)
                value["file_data"] = bytes(row["file_data"])
            else:
                name = item.get("file_name")
                encoded = item.get("file_base64")
                if name in (None, "") and encoded in (None, ""):
                    continue
                file_name, mime_type, file_data = self._course_lecture_file_values(name, encoded)
                value = {
                    "id": None, "file_name": file_name, "mime_type": mime_type,
                    "file_size": len(file_data), "file_data": file_data, "is_legacy": 0,
                }
            total_size += int(value["file_size"])
            if total_size > 5 * 1024 * 1024:
                raise AppError(413, "PAYLOAD_TOO_LARGE", "Tổng dung lượng tệp bài giảng tối đa 5 MiB")
            values.append(value)
        return values

    def save_course_lecture_plan(
        self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any], lecture_id: Any = None,
    ) -> Dict[str, Any]:
        self._require_course_lecture_route(actor)
        require_role(actor, "ADMIN", "STAFF")
        try:
            self.db.execute("BEGIN IMMEDIATE")
            course = self.course(course_id)
            current = None
            if lecture_id is not None:
                parsed_id = self._integer(lecture_id, "lecture id", minimum=1)
                current = self.db.execute(
                    "SELECT * FROM course_lecture_plans WHERE id=? AND course_id=?",
                    (parsed_id, course["id"]),
                ).fetchone()
                if current is None:
                    raise AppError(404, "LECTURE_PLAN_NOT_FOUND", "Không tìm thấy giáo án")

            number = self._integer(
                payload.get("session_number", current["session_number"] if current else None),
                "session_number", minimum=1, maximum=1000,
            )
            if number is None:
                raise AppError(400, "VALIDATION_ERROR", "session_number is required")
            lesson = self.db.execute(
                "SELECT title FROM course_syllabus_sessions WHERE course_id=? AND session_number=?",
                (course["id"], number),
            ).fetchone()
            if lesson is None:
                raise AppError(404, "SYLLABUS_SESSION_NOT_FOUND", "Không tìm thấy buổi học của khóa học này")

            title = clean_text(payload.get("title", current["title"] if current else ""), 160)
            if not title:
                raise AppError(400, "VALIDATION_ERROR", "title is required")
            content = self._course_lecture_rich_text(payload.get("content", current["content"] if current else ""), "content")
            homework = self._course_lecture_rich_text(payload.get("homework", current["homework"] if current else ""), "homework")
            equipment = self._course_lecture_text(payload.get("equipment", current["equipment"] if current else ""), "equipment")
            managed_attachments = None
            if "attachments" in payload:
                managed_attachments = self._course_lecture_plan_attachment_values(
                    int(current["id"]) if current else None, payload.get("attachments"),
                )
                first_attachment = managed_attachments[0] if managed_attachments else None
                attachment_name = str(first_attachment["file_name"]) if first_attachment else ""
                attachment_type = str(first_attachment["mime_type"]) if first_attachment else ""
                attachment_data = None
            else:
                attachment_name, attachment_type, attachment_data = self._course_lecture_attachment_values(payload, current)

            if current is None:
                cursor = self.db.execute(
                    "INSERT INTO course_lecture_plans(course_id,session_number,title,content,homework,equipment,attachment_name,attachment_type,attachment_data,created_by,updated_by) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    (course["id"], number, title, content, homework, equipment, attachment_name, attachment_type,
                     attachment_data, actor["id"], actor["id"]),
                )
                saved_id, action = int(cursor.lastrowid), "CREATE"
            else:
                saved_id, action = int(current["id"]), "UPDATE"
                self.db.execute(
                    "UPDATE course_lecture_plans SET session_number=?,title=?,content=?,homework=?,equipment=?,"
                    "attachment_name=?,attachment_type=?,attachment_data=?,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                    (number, title, content, homework, equipment, attachment_name, attachment_type, attachment_data,
                     actor["id"], saved_id),
                )
            if managed_attachments is not None:
                keep_ids = [int(item["id"]) for item in managed_attachments if item["id"] is not None]
                if keep_ids:
                    placeholders = ",".join("?" for _ in keep_ids)
                    self.db.execute(
                        f"DELETE FROM course_lecture_plan_files WHERE lecture_id=? AND id NOT IN ({placeholders})",
                        (saved_id, *keep_ids),
                    )
                else:
                    self.db.execute("DELETE FROM course_lecture_plan_files WHERE lecture_id=?", (saved_id,))
                for item in managed_attachments:
                    if item["id"] is None:
                        cursor = self.db.execute(
                            "INSERT INTO course_lecture_plan_files(lecture_id,file_name,mime_type,file_size,file_data,is_legacy) "
                            "VALUES(?,?,?,?,?,0)",
                            (saved_id, item["file_name"], item["mime_type"], item["file_size"], item["file_data"]),
                        )
                        item["id"] = int(cursor.lastrowid)
            elif payload.get("attachment_base64") is not None:
                self.db.execute(
                    "INSERT INTO course_lecture_plan_files(lecture_id,file_name,mime_type,file_size,file_data,is_legacy) "
                    "VALUES(?,?,?,?,?,1) ON CONFLICT(lecture_id) WHERE is_legacy=1 DO UPDATE SET "
                    "file_name=excluded.file_name,mime_type=excluded.mime_type,file_size=excluded.file_size,"
                    "file_data=excluded.file_data",
                    (saved_id, attachment_name, attachment_type, len(attachment_data or b""), attachment_data),
                )
            elif payload.get("clear_attachment") in (True, 1, "true", "1"):
                self.db.execute("DELETE FROM course_lecture_plan_files WHERE lecture_id=? AND is_legacy=1", (saved_id,))
            self.audit(actor["id"], action, "course_lecture_plan", saved_id, {
                "course_id": course["id"], "session_number": number, "title": title,
                "attachment_name": attachment_name,
                "attachment_count": len(managed_attachments) if managed_attachments is not None else int(bool(attachment_name)),
            }, commit=False)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        row = self.db.execute(
            "SELECT p.id,p.course_id,p.session_number,s.title AS lesson_title,p.title,p.content,p.homework,p.equipment,"
            "p.attachment_name,p.attachment_type,p.created_at,p.updated_at "
            "FROM course_lecture_plans p JOIN course_syllabus_sessions s "
            "ON s.course_id=p.course_id AND s.session_number=p.session_number WHERE p.id=?",
            (saved_id,),
        ).fetchone()
        result = row_dict(row) or {}
        file_rows = self.db.execute(
            "SELECT id,file_name,mime_type,file_size,is_legacy FROM course_lecture_plan_files "
            "WHERE lecture_id=? ORDER BY id", (saved_id,),
        ).fetchall()
        result["attachments"] = rows_dict(file_rows)
        if result["attachments"]:
            result["attachment_name"] = result["attachments"][0]["file_name"]
            result["attachment_type"] = result["attachments"][0]["mime_type"]
        return result

    def delete_course_lecture_plan(self, actor: sqlite3.Row, course_id: Any, lecture_id: Any) -> Dict[str, Any]:
        self._require_course_lecture_route(actor)
        require_role(actor, "ADMIN", "STAFF")
        try:
            self.db.execute("BEGIN IMMEDIATE")
            course = self.course(course_id)
            parsed_id = self._integer(lecture_id, "lecture id", minimum=1)
            row = self.db.execute(
                "SELECT id,session_number,title FROM course_lecture_plans WHERE id=? AND course_id=?",
                (parsed_id, course["id"]),
            ).fetchone()
            if row is None:
                raise AppError(404, "LECTURE_PLAN_NOT_FOUND", "Không tìm thấy giáo án")
            self.db.execute("DELETE FROM course_lecture_plans WHERE id=? AND course_id=?", (parsed_id, course["id"]))
            self.audit(actor["id"], "DELETE", "course_lecture_plan", parsed_id, {
                "course_id": course["id"], "session_number": row["session_number"], "title": row["title"],
            }, commit=False)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        return {"id": parsed_id, "deleted": True}

    @staticmethod
    def _require_course_lecture_route(actor: sqlite3.Row) -> None:
        if not route_allowed(actor["role"], "/training/course", staff_permission_groups(actor)):
            raise AppError(403, "FORBIDDEN", "route is not available")

    def course_tests(self, actor: sqlite3.Row, course_id: Any) -> List[Dict[str, Any]]:
        """Return persisted tests for a course within the actor's normal scope."""
        course = self.course(course_id, actor)
        result_count = "(SELECT COUNT(*) FROM test_results r WHERE r.test_id=t.id"
        result_params: List[Any] = []
        if actor["role"] == "STUDENT":
            result_count = (
                "(SELECT COUNT(*) FROM test_results r "
                "JOIN students result_student ON result_student.id=r.student_id "
                "WHERE r.test_id=t.id AND result_student.user_id=?"
            )
            result_params.append(actor["id"])
        result_count += ") AS result_count"
        sql = f"SELECT t.id,t.name,t.test_date,t.max_score,t.status,c.code AS class_code,{result_count} FROM tests t JOIN classes c ON c.id=t.class_id"
        filters: List[str] = ["c.course_id=?"]
        params: List[Any] = result_params + [course["id"]]
        if actor["role"] == "TEACHER":
            filters.append(self._teacher_class_filter_sql("c"))
            params.extend(self._teacher_filter_params(int(actor["id"]), include_class_teacher=True))
        elif actor["role"] == "STUDENT":
            filters.append(
                "EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=t.class_id AND e.status='ENROLLED' AND s.user_id=?)"
            )
            params.append(actor["id"])
        sql += " WHERE " + " AND ".join(filters) + " ORDER BY t.test_date DESC,t.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def course_skills(self, actor: sqlite3.Row, course_id: Any) -> List[Dict[str, Any]]:
        course = self.course(course_id, actor)
        active_only = " AND active=1" if actor["role"] not in {"ADMIN", "STAFF"} else ""
        rows = rows_dict(self.db.execute(
            "SELECT * FROM course_skills WHERE course_id=?" + active_only + " ORDER BY id", (course["id"],)
        ).fetchall())
        for row in rows:
            row["symbols"] = json.loads(row.pop("symbols_json"))
        return rows

    def _course_skill_payload(self, payload: Dict[str, Any], current: Optional[sqlite3.Row] = None) -> Dict[str, Any]:
        name = clean_text(payload.get("name", current["name"] if current else ""), 160)
        assessment_type = clean_text(payload.get("assessment_type", current["assessment_type"] if current else "NUMBER"), 16).upper()
        max_grade = self._number(payload.get("max_grade", current["max_grade"] if current else None), "max_grade", minimum=0)
        symbols = payload.get("symbols", json.loads(current["symbols_json"]) if current and assessment_type == "CHAR" else [])
        if not isinstance(symbols, list) or len(symbols) > 20:
            raise AppError(400, "VALIDATION_ERROR", "symbols must be a list of at most 20 entries")
        normalized_symbols = []
        for item in symbols:
            if not isinstance(item, dict):
                raise AppError(400, "VALIDATION_ERROR", "invalid symbol entry")
            symbol = clean_text(item.get("symbol"), 30)
            grade = self._number(item.get("grade"), "grade", minimum=0)
            if not symbol or grade is None:
                raise AppError(400, "VALIDATION_ERROR", "symbol and grade are required")
            normalized_symbols.append({"symbol": symbol, "grade": grade})
        if not name or assessment_type not in {"NUMBER", "PERCENT", "CHAR", "TEXT"}:
            raise AppError(400, "VALIDATION_ERROR", "name and valid assessment type are required")
        if assessment_type != "CHAR" and normalized_symbols:
            raise AppError(400, "VALIDATION_ERROR", "symbols require character assessment")
        return {"name": name, "assessment_type": assessment_type, "max_grade": max_grade,
                "symbols_json": json.dumps(normalized_symbols, ensure_ascii=False),
                "active": self._course_active(payload, current["active"] if current else 1)}

    def add_course_skill(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        value = self._course_skill_payload(payload)
        try:
            cursor = self.db.execute(
                "INSERT INTO course_skills(course_id,name,assessment_type,max_grade,symbols_json,active) VALUES(?,?,?,?,?,?)",
                (course["id"], value["name"], value["assessment_type"], value["max_grade"], value["symbols_json"], value["active"]),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_SKILL", "skill name must be unique in this course") from exc
        self.audit(actor["id"], "CREATE", "course_skill", cursor.lastrowid, {"course_id": course["id"]})
        return next(row for row in self.course_skills(actor, course["id"]) if row["id"] == cursor.lastrowid)

    def update_course_skill(self, actor: sqlite3.Row, skill_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(skill_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid skill id") from exc
        current = self.db.execute("SELECT * FROM course_skills WHERE id=?", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "SKILL_NOT_FOUND", "skill not found")
        value = self._course_skill_payload(payload, current)
        try:
            self.db.execute("UPDATE course_skills SET name=?,assessment_type=?,max_grade=?,symbols_json=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                            (value["name"], value["assessment_type"], value["max_grade"], value["symbols_json"], value["active"], parsed_id))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_SKILL", "skill name must be unique in this course") from exc
        self.audit(actor["id"], "UPDATE", "course_skill", parsed_id, {})
        return next(row for row in self.course_skills(actor, current["course_id"]) if row["id"] == parsed_id)

    def delete_course_skill(self, actor: sqlite3.Row, skill_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(skill_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid skill id") from exc
        row = self.db.execute("SELECT course_id FROM course_skills WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "SKILL_NOT_FOUND", "skill not found")
        self.db.execute("DELETE FROM course_skills WHERE id=?", (parsed_id,))
        self.db.commit()
        self.audit(actor["id"], "DELETE", "course_skill", parsed_id, {"course_id": row["course_id"]})
        return {"id": parsed_id, "deleted": True}

    def course_assignments(self, actor: sqlite3.Row, course_id: Any) -> List[Dict[str, Any]]:
        course = self.course(course_id, actor)
        active_only = " AND active=1" if actor["role"] not in {"ADMIN", "STAFF"} else ""
        rows = rows_dict(self.db.execute(
            "SELECT * FROM course_assignments WHERE course_id=?" + active_only + " ORDER BY id", (course["id"],)
        ).fetchall())
        for row in rows:
            skills = rows_dict(self.db.execute(
                "SELECT s.id,s.name FROM course_assignment_skills link JOIN course_skills s ON s.id=link.skill_id WHERE link.assignment_id=? ORDER BY s.id",
                (row["id"],),
            ).fetchall())
            row["skill_ids"] = [skill["id"] for skill in skills]
            row["skill_names"] = [skill["name"] for skill in skills]
        return rows

    def _course_assignment_payload(self, course_id: int, payload: Dict[str, Any], current: Optional[sqlite3.Row] = None) -> Dict[str, Any]:
        name = clean_text(payload.get("name", current["name"] if current else ""), 160)
        schedule_type = clean_text(payload.get("schedule_type", current["schedule_type"] if current else "CURRICULUM"), 32).upper()
        session_number = self._integer(payload.get("session_number", current["session_number"] if current else None), "session_number", minimum=1)
        if not name or schedule_type not in {"CURRICULUM", "STUDENT_PROGRESS"} or session_number is None:
            raise AppError(400, "VALIDATION_ERROR", "name, schedule and session are required")
        raw_ids = payload.get("skill_ids", None)
        if raw_ids is None and current is not None:
            raw_ids = [row[0] for row in self.db.execute("SELECT skill_id FROM course_assignment_skills WHERE assignment_id=?", (current["id"],)).fetchall()]
        if raw_ids is None:
            raw_ids = []
        if not isinstance(raw_ids, list) or len(raw_ids) > 100:
            raise AppError(400, "VALIDATION_ERROR", "skill_ids must be a list")
        try:
            skill_ids = list(dict.fromkeys(int(item) for item in raw_ids))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid skill id") from exc
        if any(item < 1 for item in skill_ids):
            raise AppError(400, "VALIDATION_ERROR", "invalid skill id")
        if skill_ids:
            placeholders = ",".join("?" for _ in skill_ids)
            count = self.db.execute(
                f"SELECT COUNT(*) FROM course_skills WHERE course_id=? AND id IN ({placeholders})",
                [course_id, *skill_ids],
            ).fetchone()[0]
            if count != len(skill_ids):
                raise AppError(400, "VALIDATION_ERROR", "all skills must belong to the course")
        return {"name": name, "schedule_type": schedule_type, "session_number": session_number,
                "skill_ids": skill_ids, "active": self._course_active(payload, current["active"] if current else 1)}

    def add_course_assignment(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        value = self._course_assignment_payload(course["id"], payload)
        try:
            cursor = self.db.execute(
                "INSERT INTO course_assignments(course_id,name,schedule_type,session_number,active) VALUES(?,?,?,?,?)",
                (course["id"], value["name"], value["schedule_type"], value["session_number"], value["active"]),
            )
            self.db.executemany("INSERT INTO course_assignment_skills(assignment_id,skill_id) VALUES(?,?)",
                                [(cursor.lastrowid, skill_id) for skill_id in value["skill_ids"]])
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_ASSIGNMENT", "test name must be unique in this course") from exc
        self.audit(actor["id"], "CREATE", "course_assignment", cursor.lastrowid, {"course_id": course["id"]})
        return next(row for row in self.course_assignments(actor, course["id"]) if row["id"] == cursor.lastrowid)

    def update_course_assignment(self, actor: sqlite3.Row, assignment_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(assignment_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid test id") from exc
        current = self.db.execute("SELECT * FROM course_assignments WHERE id=?", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "ASSIGNMENT_NOT_FOUND", "test not found")
        value = self._course_assignment_payload(current["course_id"], payload, current)
        try:
            self.db.execute("UPDATE course_assignments SET name=?,schedule_type=?,session_number=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                            (value["name"], value["schedule_type"], value["session_number"], value["active"], parsed_id))
            self.db.execute("DELETE FROM course_assignment_skills WHERE assignment_id=?", (parsed_id,))
            self.db.executemany("INSERT INTO course_assignment_skills(assignment_id,skill_id) VALUES(?,?)",
                                [(parsed_id, skill_id) for skill_id in value["skill_ids"]])
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_ASSIGNMENT", "test name must be unique in this course") from exc
        self.audit(actor["id"], "UPDATE", "course_assignment", parsed_id, {})
        return next(row for row in self.course_assignments(actor, current["course_id"]) if row["id"] == parsed_id)

    def delete_course_assignment(self, actor: sqlite3.Row, assignment_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(assignment_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "invalid test id") from exc
        row = self.db.execute("SELECT course_id FROM course_assignments WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "ASSIGNMENT_NOT_FOUND", "test not found")
        self.db.execute("DELETE FROM course_assignments WHERE id=?", (parsed_id,))
        self.db.commit()
        self.audit(actor["id"], "DELETE", "course_assignment", parsed_id, {"course_id": row["course_id"]})
        return {"id": parsed_id, "deleted": True}

    def update_course(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        current = self.course(course_id)
        code = clean_text(payload.get("code", current["code"]), 32).upper()
        name = clean_text(payload.get("name", current["name"]), 160)
        level = clean_text(payload.get("level", current["level"]), 80)
        description = clean_text(payload.get("description", current["description"]), 1000)
        sessions_count = self._integer(payload.get("sessions_count", current["sessions_count"]), "sessions_count", minimum=0)
        if sessions_count and self.db.execute(
            "SELECT 1 FROM course_syllabus_sessions WHERE course_id=? AND session_number>? LIMIT 1",
            (current["id"], sessions_count),
        ).fetchone():
            raise AppError(400, "VALIDATION_ERROR", "course session count cannot be less than an existing lesson number")
        hours = self._number(payload.get("hours", current["hours"]), "hours", minimum=0)
        fee_method = clean_text(payload.get("fee_method", current["fee_method"]), 32)
        fee = self._number(payload.get("fee", current["fee"]), "fee", minimum=0)
        daily_evaluation = clean_text(payload.get("daily_evaluation", current["daily_evaluation"]), 160)
        unit = clean_text(payload.get("unit", current["unit"]), 80)
        subject = clean_text(payload.get("subject", current["subject"]), 120)
        active = self._course_active(payload, current["active"])
        if not code or not name:
            raise AppError(400, "VALIDATION_ERROR", "code and name are required")
        try:
            self.db.execute("UPDATE courses SET code=?,name=?,level=?,description=?,sessions_count=?,hours=?,fee_method=?,fee=?,daily_evaluation=?,unit=?,subject=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (code, name, level, description, sessions_count, hours, fee_method, fee, daily_evaluation, unit, subject, active, current["id"]))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_COURSE", "course code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "course", current["id"], {"code": code})
        return self.course(current["id"])

    def duplicate_course(self, actor: sqlite3.Row, course_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        source = self.course(course_id)
        requested = clean_text(payload.get("code", ""), 32).upper()
        code = requested or (source["code"] + "-COPY")[:32]
        suffix = 2
        while self.db.execute("SELECT 1 FROM courses WHERE code=?", (code,)).fetchone():
            tail = f"-{suffix}"
            code = (source["code"][:32 - len(tail)] + tail).upper()
            suffix += 1
        name = clean_text(payload.get("name", f"{source['name']} (Copy)"), 160)
        try:
            cur = self.db.execute("INSERT INTO courses(code,name,level,description,sessions_count,hours,fee_method,fee,daily_evaluation,unit,subject,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", (code, name, source["level"], source["description"], source["sessions_count"], source["hours"], source["fee_method"], source["fee"], source["daily_evaluation"], source["unit"], source["subject"], source["active"]))
            skill_ids: Dict[int, int] = {}
            for skill in self.db.execute("SELECT * FROM course_skills WHERE course_id=? ORDER BY id", (source["id"],)).fetchall():
                copy = self.db.execute(
                    "INSERT INTO course_skills(course_id,name,assessment_type,max_grade,symbols_json,active) VALUES(?,?,?,?,?,?)",
                    (cur.lastrowid, skill["name"], skill["assessment_type"], skill["max_grade"], skill["symbols_json"], skill["active"]),
                )
                skill_ids[skill["id"]] = copy.lastrowid
            for assignment in self.db.execute("SELECT * FROM course_assignments WHERE course_id=? ORDER BY id", (source["id"],)).fetchall():
                copy = self.db.execute(
                    "INSERT INTO course_assignments(course_id,name,schedule_type,session_number,active) VALUES(?,?,?,?,?)",
                    (cur.lastrowid, assignment["name"], assignment["schedule_type"], assignment["session_number"], assignment["active"]),
                )
                for link in self.db.execute("SELECT skill_id FROM course_assignment_skills WHERE assignment_id=?", (assignment["id"],)).fetchall():
                    self.db.execute("INSERT INTO course_assignment_skills(assignment_id,skill_id) VALUES(?,?)", (copy.lastrowid, skill_ids[link["skill_id"]]))
            self.db.execute(
                "INSERT INTO course_syllabus_sessions(course_id,session_number,title,content) "
                "SELECT ?,session_number,title,content FROM course_syllabus_sessions WHERE course_id=?",
                (cur.lastrowid, source["id"]),
            )
            self.db.execute(
                "INSERT INTO course_syllabus_documents(course_id,filename,mime_type,file_bytes) "
                "SELECT ?,filename,mime_type,file_bytes FROM course_syllabus_documents WHERE course_id=?",
                (cur.lastrowid, source["id"]),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_COURSE", "course could not be duplicated") from exc
        self.audit(actor["id"], "DUPLICATE", "course", cur.lastrowid, {"source_id": source["id"], "code": code})
        return self.course(cur.lastrowid)

    def delete_course(self, actor: sqlite3.Row, course_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        course = self.course(course_id)
        if self.db.execute("SELECT 1 FROM classes WHERE course_id=? LIMIT 1", (course["id"],)).fetchone():
            raise AppError(409, "COURSE_IN_USE", "course has classes and cannot be deleted")
        try:
            self.db.execute("DELETE FROM courses WHERE id=?", (course["id"],))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "COURSE_IN_USE", "course is in use and cannot be deleted") from exc
        self.audit(actor["id"], "DELETE", "course", course["id"], {"code": course["code"]})
        return {"id": course["id"], "deleted": True}

    @staticmethod
    def _teacher_branch_match_sql(class_id_expression: str) -> str:
        return (
            f"(NOT EXISTS (SELECT 1 FROM bm_entity_scopes mapped_teacher "
            f"WHERE mapped_teacher.entity='teacher' AND mapped_teacher.entity_id=?) "
            # Older classes may not have an entity-scope row. In that case
            # an explicit class/session assignment remains authoritative for
            # legacy teacher accounts; newly managed classes are still bound
            # to a branch and must match the teacher's mapped branch.
            f"OR NOT EXISTS (SELECT 1 FROM bm_entity_scopes legacy_class "
            f"WHERE legacy_class.entity='class' AND legacy_class.entity_id={class_id_expression}) OR EXISTS ("
            f"SELECT 1 FROM bm_entity_scopes mapped_teacher JOIN bm_entity_scopes mapped_class "
            f"ON mapped_class.entity='class' AND mapped_class.entity_id={class_id_expression} "
            f"AND mapped_class.tenant_id=mapped_teacher.tenant_id AND mapped_class.branch_id=mapped_teacher.branch_id "
            f"WHERE mapped_teacher.entity='teacher' AND mapped_teacher.entity_id=?))"
        )

    @staticmethod
    def _teacher_session_filter_sql(session_alias: str = "t") -> str:
        """Match an assigned teacher and, when mapped, the same tenant branch."""
        return (
            f"({session_alias}.teacher_id=? OR {session_alias}.assistant_teacher_id=? OR EXISTS ("
            f"SELECT 1 FROM timetable_session_teachers assigned_teacher "
            f"WHERE assigned_teacher.session_id={session_alias}.id AND assigned_teacher.teacher_id=?)) "
            f"AND {CenterEduService._teacher_branch_match_sql(f'{session_alias}.class_id')}"
        )

    @classmethod
    def _teacher_class_filter_sql(cls, class_alias: str = "c") -> str:
        """SQL predicate for a class/session teacher inside that teacher's branch."""
        return (
            f"(({class_alias}.teacher_id=? AND {cls._teacher_branch_match_sql(f'{class_alias}.id')}) OR EXISTS (SELECT 1 FROM timetable_sessions assigned "
            f"WHERE assigned.class_id={class_alias}.id AND assigned.status<>'CANCELLED' AND "
            f"{cls._teacher_session_filter_sql('assigned')}))"
        )

    @staticmethod
    def _teacher_filter_params(teacher_id: int, *, include_class_teacher: bool = False) -> Tuple[int, ...]:
        return (int(teacher_id),) * (8 if include_class_teacher else 5)

    def classes(
        self,
        user: sqlite3.Row,
        query: str = "",
        status: str = "",
        course_id: Optional[int] = None,
        start_from: str = "",
        start_to: str = "",
        manager: str = "",
        teacher: str = "",
        branch_id: Any = None,
    ) -> List[Dict[str, Any]]:
        sql = """
            SELECT c.id,c.code,c.name,c.room,c.schedule,c.start_date,c.end_date,c.sessions_count,c.hours,
                   c.payment_method,c.max_students,c.max_students_per_session,c.absence_max_sessions_class,c.primary_manager,
                   c.secondary_manager,c.daily_evaluation,c.notes,c.vn_teacher_sessions,
                   c.foreign_teacher_sessions,c.status,c.course_id,c.teacher_id,
                   co.code AS course_code,co.name AS course_name,u.full_name AS teacher,
                   (SELECT GROUP_CONCAT(DISTINCT assigned_teacher.full_name)
                      FROM timetable_session_teachers assignments
                      JOIN timetable_sessions assigned ON assigned.id=assignments.session_id
                      JOIN users assigned_teacher ON assigned_teacher.id=assignments.teacher_id
                     WHERE assigned.class_id=c.id AND assigned.status<>'CANCELLED'
                       AND assignments.assignment_type='PRIMARY') AS teacher_names,
                   (SELECT COUNT(*) FROM enrollments e
                     WHERE e.class_id=c.id AND e.status='ENROLLED') AS student_count,
                   (SELECT COUNT(*) FROM timetable_sessions ts
                     WHERE ts.class_id=c.id AND ts.status='COMPLETED') AS completed_sessions
              FROM classes c
              JOIN courses co ON co.id=c.course_id
              LEFT JOIN users u ON u.id=c.teacher_id
        """
        filters: List[str] = []
        params: List[Any] = []
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"PLANNED", "OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "class status is invalid")
        if start_from:
            start_from = self._date(start_from, "start_from")
        if start_to:
            start_to = self._date(start_to, "start_to")
        if start_from and start_to and start_from > start_to:
            raise AppError(400, "VALIDATION_ERROR", "start_from must be before or equal to start_to")
        if user["role"] == "TEACHER":
            filters.append(self._teacher_class_filter_sql("c"))
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user["role"] == "STUDENT":
            filters.append("EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=c.id AND e.status='ENROLLED' AND s.user_id=?)")
            params.append(user["id"])
        scope_ids = self.scoped_entity_ids(user, "class", branch_id)
        if scope_ids is not None:
            if not scope_ids:
                return []
            marks = ",".join("?" for _ in scope_ids)
            filters.append(f"c.id IN ({marks})")
            params.extend(sorted(scope_ids))
        # Rich/demo responses sanitize fixture teacher labels at the JSON
        # boundary (for example ``Demo Teacher`` becomes ``Ms Nga`` or a
        # Vietnamese name), while the durable user row keeps the source label
        # for stable joins.  Include raw names whose displayed value matches
        # the search term so copying a teacher name from the UI still filters
        # the class table correctly.
        def displayed_teacher_aliases(term: str) -> List[str]:
            folded = term.casefold()
            aliases: List[str] = []
            for teacher_row in self.db.execute("SELECT DISTINCT full_name FROM users WHERE role='TEACHER'").fetchall():
                raw_name = str(teacher_row["full_name"] or "")
                if not raw_name:
                    continue
                displayed = sanitize_customer_payload({"full_name": raw_name}).get("full_name", raw_name)
                if folded in str(displayed).casefold() and displayed != raw_name:
                    aliases.append(raw_name)
            return aliases

        if query:
            needle = "%" + query + "%"
            teacher_clause = "(u.full_name LIKE ? OR EXISTS (SELECT 1 FROM timetable_session_teachers assignments " \
                "JOIN timetable_sessions assigned ON assigned.id=assignments.session_id " \
                "JOIN users assigned_teacher ON assigned_teacher.id=assignments.teacher_id " \
                "WHERE assigned.class_id=c.id AND assigned.status<>'CANCELLED' AND assignments.assignment_type='PRIMARY' " \
                "AND assigned_teacher.full_name LIKE ?))"
            teacher_params: List[Any] = [needle, needle]
            aliases = displayed_teacher_aliases(query)
            if aliases:
                marks = ",".join("?" for _ in aliases)
                teacher_clause = "(" + teacher_clause + " OR u.full_name IN (" + marks + ") OR EXISTS (" \
                    "SELECT 1 FROM timetable_session_teachers assignments JOIN timetable_sessions assigned ON assigned.id=assignments.session_id " \
                    "JOIN users assigned_teacher ON assigned_teacher.id=assignments.teacher_id " \
                    "WHERE assigned.class_id=c.id AND assigned.status<>'CANCELLED' AND assignments.assignment_type='PRIMARY' " \
                    "AND assigned_teacher.full_name IN (" + marks + ")))"
                teacher_params.extend(aliases)
                teacher_params.extend(aliases)
            filters.append("(c.code LIKE ? OR c.name LIKE ? OR co.code LIKE ? OR co.name LIKE ? OR c.room LIKE ? OR c.primary_manager LIKE ? OR c.secondary_manager LIKE ? OR " + teacher_clause + ")")
            params.extend([needle, needle, needle, needle, needle, needle, needle, *teacher_params])
        if manager:
            manager = clean_text(manager, 120)
            needle = "%" + manager + "%"
            filters.append("(c.primary_manager LIKE ? OR c.secondary_manager LIKE ?)")
            params.extend([needle, needle])
        if teacher:
            teacher = clean_text(teacher, 120)
            teacher_needle = "%" + teacher + "%"
            teacher_clause = "(u.full_name LIKE ? OR EXISTS (SELECT 1 FROM timetable_session_teachers assignments " \
                "JOIN timetable_sessions assigned ON assigned.id=assignments.session_id " \
                "JOIN users assigned_teacher ON assigned_teacher.id=assignments.teacher_id " \
                "WHERE assigned.class_id=c.id AND assigned.status<>'CANCELLED' AND assignments.assignment_type='PRIMARY' " \
                "AND assigned_teacher.full_name LIKE ?))"
            teacher_params = [teacher_needle, teacher_needle]
            aliases = displayed_teacher_aliases(teacher)
            if aliases:
                marks = ",".join("?" for _ in aliases)
                teacher_clause = "(" + teacher_clause + " OR u.full_name IN (" + marks + ") OR EXISTS (" \
                    "SELECT 1 FROM timetable_session_teachers assignments JOIN timetable_sessions assigned ON assigned.id=assignments.session_id " \
                    "JOIN users assigned_teacher ON assigned_teacher.id=assignments.teacher_id " \
                    "WHERE assigned.class_id=c.id AND assigned.status<>'CANCELLED' AND assignments.assignment_type='PRIMARY' " \
                    "AND assigned_teacher.full_name IN (" + marks + ")))"
                teacher_params.extend(aliases)
                teacher_params.extend(aliases)
            filters.append("(" + teacher_clause + ")")
            params.extend(teacher_params)
        if status:
            filters.append("c.status=?")
            params.append(status)
        if course_id is not None:
            filters.append("c.course_id=?")
            params.append(course_id)
        if start_from:
            filters.append("(c.start_date IS NOT NULL AND c.start_date>=?)")
            params.append(self._date(start_from, "start_from"))
        if start_to:
            filters.append("(c.start_date IS NOT NULL AND c.start_date<=?)")
            params.append(self._date(start_to, "start_to"))
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY c.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def class_detail(self, class_id: Any, actor: sqlite3.Row) -> Dict[str, Any]:
        try:
            parsed_id = int(class_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class id must be numeric") from exc
        row = self.db.execute(
            "SELECT c.*,co.code AS course_code,co.name AS course_name,u.full_name AS teacher, "
            "bs.branch_id AS branch_id,b.name AS branch_name, "
            "(SELECT COUNT(*) FROM enrollments e WHERE e.class_id=c.id AND e.status='ENROLLED') AS student_count, "
            "(SELECT COUNT(*) FROM timetable_sessions ts WHERE ts.class_id=c.id AND ts.status='COMPLETED') AS completed_sessions "
            "FROM classes c JOIN courses co ON co.id=c.course_id LEFT JOIN users u ON u.id=c.teacher_id "
            "LEFT JOIN bm_entity_scopes bs ON bs.entity='class' AND bs.entity_id=c.id "
            "LEFT JOIN bm_branches b ON b.id=bs.branch_id AND b.tenant_id=bs.tenant_id WHERE c.id=?",
            (parsed_id,),
        ).fetchone()
        if row is None:
            raise AppError(404, "CLASS_NOT_FOUND", "class not found")
        if actor["role"] == "TEACHER" and not self._teacher_branch_visible(actor, parsed_id):
            raise AppError(404, "CLASS_NOT_FOUND", "class not found in the teacher's branch")
        if actor["role"] == "TEACHER" and row["teacher_id"] != actor["id"] and self.db.execute(
            "SELECT 1 FROM timetable_sessions assigned WHERE assigned.class_id=? AND assigned.status<>'CANCELLED' AND "
            + self._teacher_session_filter_sql("assigned") + " LIMIT 1",
            (parsed_id, *self._teacher_filter_params(int(actor["id"]))),
        ).fetchone() is None:
            raise AppError(403, "FORBIDDEN", "Bạn không có quyền truy cập lớp học này")
        if actor["role"] == "STUDENT" and self.db.execute(
            "SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
            "WHERE e.class_id=? AND e.status='ENROLLED' AND s.user_id=?",
            (parsed_id, actor["id"]),
        ).fetchone() is None:
            raise AppError(403, "FORBIDDEN", "student is not enrolled in this class")
        self.require_entity_scope(actor, "class", parsed_id)
        return row_dict(row) or {}

    def class_students(self, actor: sqlite3.Row, class_id: Any, status: str = "", session_date: str = "") -> Dict[str, Any]:
        """Return enrollment rows and aggregate counts for one visible class."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        if actor["role"] == "TEACHER" and session_date:
            classroom = self._class_for_attendance_actor(actor, class_id, session_date)
        else:
            classroom = self._class_for_actor(actor, class_id)
        if actor["role"] == "STUDENT":
            if self.db.execute(
                "SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=? AND e.student_id IN (SELECT id FROM students WHERE user_id=?) AND e.status='ENROLLED'",
                (classroom["id"], actor["id"]),
            ).fetchone() is None:
                raise AppError(403, "FORBIDDEN", "student is not enrolled in this class")
        requested = clean_text(status, 16).upper()
        allowed = {"ENROLLED", "DROPPED", "COMPLETED"}
        if requested and requested not in allowed:
            raise AppError(400, "VALIDATION_ERROR", "enrollment status is invalid")
        where = "e.class_id=?"
        params: List[Any] = [int(classroom["id"])]
        if requested:
            where += " AND e.status=?"
            params.append(requested)
        can_view_class_guardian_name = actor["role"] in {"ADMIN", "BRANCH_MANAGER"} or (
            actor["role"] == "STAFF" and route_allowed("STAFF", "/training/class", staff_permission_groups(actor))
        )
        parent_name_field = ",s.parent1_name AS parent_name" if can_view_class_guardian_name else ""
        rows = rows_dict(self.db.execute(
            "SELECT e.id,e.class_id,e.student_id,e.status,e.start_date,e.sessions_count,e.schedule,e.note,e.enrolled_at,e.updated_at, "
            "s.student_code,s.full_name,s.email,s.phone,s.username,s.status AS student_status" + parent_name_field + " "
            "FROM enrollments e JOIN students s ON s.id=e.student_id WHERE " + where +
            " ORDER BY s.full_name,s.id", params
        ).fetchall())
        if actor["role"] == "STUDENT":
            rows = [row for row in rows if self.db.execute("SELECT 1 FROM students WHERE id=? AND user_id=?", (row["student_id"], actor["id"])).fetchone()]
        elif self.is_branch_manager(actor):
            branch_actor = self.branch_actor(actor)
            rows = [row for row in rows if branch_actor is not None and self.branch_store.scope_entity(branch_actor, "student", int(row["student_id"]))]
        counts = {key: int(self.db.execute("SELECT COUNT(*) FROM enrollments WHERE class_id=? AND status=?", (classroom["id"], key)).fetchone()[0]) for key in allowed}
        return {"class": self.class_detail(classroom["id"], actor), "rows": rows, "counts": counts}

    def enroll_student(self, actor: sqlite3.Row, class_id: Any, payload: Dict[str, Any], *, commit: bool = True) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        classroom = self._class_for_actor(actor, class_id)
        try:
            student_id = int(payload.get("student_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "student_id is required") from exc
        student = self.db.execute("SELECT * FROM students WHERE id=? AND status='ACTIVE'", (student_id,)).fetchone()
        if student is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found or inactive")
        self.require_entity_scope(actor, "student", student_id)
        existing = self.db.execute("SELECT * FROM enrollments WHERE class_id=? AND student_id=?", (classroom["id"], student_id)).fetchone()
        start_date = self._optional_date(payload.get("start_date"), "start_date")
        sessions_count = self._integer(payload.get("sessions_count"), "sessions_count", minimum=0)
        schedule = clean_text(payload.get("schedule", ""), 240)
        note = clean_text(payload.get("note", ""), 1000)
        savepoint = "enroll_student"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            if existing is not None and str(existing["status"]).upper() == "ENROLLED":
                raise AppError(409, "DUPLICATE_ENROLLMENT", "student is already enrolled in this class")
            if existing is None:
                cur = self.db.execute(
                    "INSERT INTO enrollments(class_id,student_id,status,start_date,sessions_count,schedule,note) VALUES(?,?,?,?,?,?,?)",
                    (classroom["id"], student_id, "ENROLLED", start_date, sessions_count, schedule, note),
                )
                enrollment_id = cur.lastrowid
                action = "CREATE"
            else:
                self.db.execute(
                    "UPDATE enrollments SET status='ENROLLED',start_date=?,sessions_count=?,schedule=?,note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                    (start_date, sessions_count, schedule, note, existing["id"]),
                )
                enrollment_id = existing["id"]
                action = "REENROLL"
            self.audit(actor["id"], action, "enrollment", enrollment_id, {"class_id": classroom["id"], "student_id": student_id}, commit=False)
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            if commit:
                self.db.commit()
        except Exception:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            if commit:
                self.db.rollback()
            raise
        row = self.db.execute("SELECT * FROM enrollments WHERE id=?", (enrollment_id,)).fetchone()
        return row_dict(row) or {}

    def update_enrollment_status(self, actor: sqlite3.Row, class_id: Any, student_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        classroom = self._class_for_actor(actor, class_id)
        try:
            parsed_student = int(student_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "student_id is required") from exc
        student = self.db.execute("SELECT id FROM students WHERE id=? AND status='ACTIVE'", (parsed_student,)).fetchone()
        if student is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "student not found")
        self.require_entity_scope(actor, "student", parsed_student)
        status = clean_text(payload.get("status"), 16).upper()
        if status not in {"DROPPED", "COMPLETED", "ENROLLED"}:
            raise AppError(400, "VALIDATION_ERROR", "enrollment status is invalid")
        row = self.db.execute("SELECT * FROM enrollments WHERE class_id=? AND student_id=?", (classroom["id"], parsed_student)).fetchone()
        if row is None:
            raise AppError(404, "ENROLLMENT_NOT_FOUND", "enrollment not found")
        self.db.execute("UPDATE enrollments SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (status, row["id"]))
        self.audit(actor["id"], "UPDATE", "enrollment", row["id"], {"class_id": classroom["id"], "student_id": parsed_student, "status": status})
        return row_dict(self.db.execute("SELECT * FROM enrollments WHERE id=?", (row["id"],)).fetchone()) or {}

    def add_class(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        return self._add_class(actor, payload, commit=True)

    def _resolve_classroom_assignment(
        self,
        classroom_id: Any,
        room: Any = "",
        *,
        allow_inactive_ids: Optional[Iterable[int]] = None,
    ) -> Tuple[Optional[int], str]:
        """Resolve a stable room identity, retaining text-only legacy inputs."""
        if classroom_id in (None, ""):
            if not isinstance(room, str):
                raise AppError(400, "VALIDATION_ERROR", "room must be text")
            legacy_room = room
            return None, clean_text(legacy_room, 80)
        if isinstance(classroom_id, bool):
            raise AppError(400, "VALIDATION_ERROR", "classroom_id must be a positive integer")
        try:
            parsed_id = int(classroom_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "classroom_id must be a positive integer") from exc
        if parsed_id < 1 or isinstance(classroom_id, float) and not classroom_id.is_integer():
            raise AppError(400, "VALIDATION_ERROR", "classroom_id must be a positive integer")
        row = self.db.execute("SELECT id,name,status FROM classrooms WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "CLASSROOM_NOT_FOUND", "Phòng học không tồn tại")
        allowed_inactive = {int(item) for item in (allow_inactive_ids or ()) if item is not None}
        if row["status"] != "ACTIVE" and parsed_id not in allowed_inactive:
            raise AppError(409, "CLASSROOM_INACTIVE", "Phòng học đã ngừng sử dụng")
        return parsed_id, clean_text(row["name"], 80)

    def _resolve_timetable_teacher_assignment(
        self,
        value: Any,
        field: str,
        *,
        actor: Optional[sqlite3.Row] = None,
        class_id: Any = None,
        allow_inactive_ids: Iterable[int] = (),
    ) -> Optional[int]:
        if value in (None, ""):
            return None
        if isinstance(value, bool):
            raise AppError(400, "VALIDATION_ERROR", f"{field} không hợp lệ")
        teacher_id = self._integer(value, field, minimum=1)
        teacher = self.db.execute(
            "SELECT * FROM users WHERE id=? AND role IN ('TEACHER','STAFF')", (teacher_id,)
        ).fetchone()
        allowed_inactive = {int(item) for item in allow_inactive_ids if item is not None}
        retained_revoked_staff = bool(
            teacher is not None and teacher["role"] == "STAFF"
            and "Giáo viên" not in staff_permission_groups(teacher)
            and teacher_id in allowed_inactive
        )
        if teacher is not None and teacher["role"] == "STAFF" and "Giáo viên" not in staff_permission_groups(teacher) and not retained_revoked_staff:
            teacher = None
        if teacher is None or (not teacher["active"] and teacher_id not in allowed_inactive):
            raise AppError(404, "TEACHER_NOT_FOUND", "Giáo viên không tồn tại hoặc đã ngừng hoạt động")
        if actor is not None:
            # ``require_entity_scope`` intentionally applies only to branch
            # managers. Teacher assignment is a trust boundary for every
            # caller, though: an admin/staff member in one tenant must not
            # bind a teacher mapped to another tenant. Keep the established
            # branch store's same-tenant behavior for legacy unmapped users.
            try:
                in_scope = self.branch_store.scope_entity(
                    self.branch_actor(actor), "teacher", teacher_id,
                )
            except ScopeDenied:
                in_scope = False
            if not in_scope:
                raise AppError(404, "TEACHER_NOT_FOUND", "Giáo viên không tồn tại trong phạm vi trung tâm")
        if teacher is not None and teacher["role"] == "STAFF" and not retained_revoked_staff and class_id not in (None, ""):
            class_scope = self.db.execute(
                "SELECT tenant_id,branch_id FROM bm_entity_scopes WHERE entity='class' AND entity_id=?",
                (int(class_id),),
            ).fetchone()
            teacher_scope = self.db.execute(
                "SELECT 1 FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=? AND tenant_id=? AND branch_id=?",
                (teacher_id, class_scope["tenant_id"], class_scope["branch_id"]),
            ).fetchone() if class_scope else None
            if teacher_scope is None:
                raise AppError(404, "TEACHER_NOT_FOUND", "Giáo viên không thuộc chi nhánh của lớp")
        return teacher_id

    def _validate_staff_teacher_branch(self, teacher: sqlite3.Row, tenant_id: int, branch_id: int) -> None:
        """Keep a staff account's teacher capability inside its assigned branch."""
        if teacher["role"] != "STAFF":
            return
        if "Giáo viên" not in staff_permission_groups(teacher) or self.db.execute(
            "SELECT 1 FROM bm_entity_scopes WHERE entity='teacher' AND entity_id=? AND tenant_id=? AND branch_id=?",
            (int(teacher["id"]), int(tenant_id), int(branch_id)),
        ).fetchone() is None:
            raise AppError(404, "TEACHER_NOT_FOUND", "Giáo viên không thuộc chi nhánh của lớp")

    def _read_session_teacher_assignments(self, session: Any) -> List[Dict[str, Any]]:
        """Read normalized teacher rows, falling back to the legacy columns."""
        row = dict(session)
        assignments = rows_dict(self.db.execute(
            "SELECT a.teacher_id,a.assignment_type,a.position,a.start_time,a.end_time,a.note,"
            "u.full_name AS teacher FROM timetable_session_teachers a "
            "JOIN users u ON u.id=a.teacher_id WHERE a.session_id=? "
            "ORDER BY CASE a.assignment_type WHEN 'PRIMARY' THEN 0 ELSE 1 END,a.position,a.id",
            (row["id"],),
        ).fetchall())
        if assignments:
            return assignments
        # Older clients and an interrupted upgrade can leave only the legacy
        # projection. Preserve it as a full-session assignment on read.
        fallback = []
        for assignment_type, teacher_id in (
            ("PRIMARY", row.get("teacher_id")), ("ASSISTANT", row.get("assistant_teacher_id")),
        ):
            if teacher_id is None:
                continue
            teacher = self.db.execute("SELECT full_name FROM users WHERE id=?", (teacher_id,)).fetchone()
            fallback.append({
                "teacher_id": teacher_id, "assignment_type": assignment_type, "position": 0,
                "start_time": row["start_time"], "end_time": row["end_time"], "note": "",
                "teacher": teacher["full_name"] if teacher else None,
            })
        return fallback

    def _project_timetable_session(self, session: Any) -> Dict[str, Any]:
        """Return legacy fields and the ordered, normalized teacher list."""
        projected = dict(session)
        assignments = self._read_session_teacher_assignments(projected)
        projected["teacher_assignments"] = assignments
        primary = next((item for item in assignments if item["assignment_type"] == "PRIMARY"), None)
        assistant = next((item for item in assignments if item["assignment_type"] == "ASSISTANT"), None)
        projected["teacher_id"] = primary["teacher_id"] if primary else None
        projected["teacher"] = primary.get("teacher") if primary else None
        projected["assistant_teacher_id"] = assistant["teacher_id"] if assistant else None
        projected["assistant_teacher"] = assistant.get("teacher") if assistant else None
        return projected

    def _validated_session_teacher_assignments(
        self,
        value: Any,
        *,
        start_time: str,
        end_time: str,
        actor: Optional[sqlite3.Row],
        class_id: Any = None,
        primary_teacher_id: Any = None,
        assistant_teacher_id: Any = None,
        allow_inactive_teacher_ids: Iterable[int] = (),
        field: str = "teacher_assignments",
    ) -> List[Dict[str, Any]]:
        """Validate all teacher intervals against the containing lesson."""
        if value is None:
            value = []
            for assignment_type, teacher_id in (
                ("PRIMARY", primary_teacher_id), ("ASSISTANT", assistant_teacher_id),
            ):
                if teacher_id not in (None, ""):
                    value.append({
                        "teacher_id": teacher_id, "assignment_type": assignment_type,
                        "start_time": start_time, "end_time": end_time, "note": "",
                    })
        if not isinstance(value, list) or len(value) > 20:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an array of at most 20 assignments")
        allowed_keys = {"teacher_id", "assignment_type", "start_time", "end_time", "note"}
        inactive_ids = {int(item) for item in allow_inactive_teacher_ids if item is not None}
        normalized: List[Dict[str, Any]] = []
        seen: Dict[int, List[tuple[str, str]]] = {}
        positions = {"PRIMARY": 0, "ASSISTANT": 0}
        for index, item in enumerate(value, start=1):
            if not isinstance(item, dict) or set(item) - allowed_keys:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}] is not a supported teacher assignment")
            assignment_type = str(item.get("assignment_type", "PRIMARY")).strip().upper()
            if assignment_type not in positions:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}].assignment_type is invalid")
            teacher_id = self._resolve_timetable_teacher_assignment(
                item.get("teacher_id"), f"{field}[{index}].teacher_id", actor=actor,
                class_id=class_id,
                allow_inactive_ids=inactive_ids,
            )
            if teacher_id is None:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}].teacher_id is required")
            assignment_start = self._time(item.get("start_time", start_time), f"{field}[{index}].start_time")
            assignment_end = self._time(item.get("end_time", end_time), f"{field}[{index}].end_time")
            if assignment_end <= assignment_start:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}].end_time must be after start_time")
            if assignment_start < start_time or assignment_end > end_time:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}] must fit within the class session")
            note = item.get("note", "")
            if not isinstance(note, str) or len(note) > 1000:
                raise AppError(400, "VALIDATION_ERROR", f"{field}[{index}].note is invalid")
            spans = seen.setdefault(teacher_id, [])
            if any(assignment_start < other_end and assignment_end > other_start for other_start, other_end in spans):
                raise AppError(400, "TEACHER_ASSIGNMENT_OVERLAP", "Một giáo viên không thể được xếp hai việc cùng giờ trong cùng buổi")
            spans.append((assignment_start, assignment_end))
            normalized.append({
                "teacher_id": teacher_id, "assignment_type": assignment_type,
                "position": positions[assignment_type], "start_time": assignment_start,
                "end_time": assignment_end, "note": note.strip(),
            })
            positions[assignment_type] += 1
        if any(item["assignment_type"] == "ASSISTANT" for item in normalized) and not any(
            item["assignment_type"] == "PRIMARY" for item in normalized
        ):
            raise AppError(400, "VALIDATION_ERROR", "Cần có giáo viên dạy chính trước khi thêm trợ giảng")
        return normalized

    def _replace_session_teacher_assignments(
        self, session_id: int, assignments: List[Dict[str, Any]], *, commit_projection: bool = False,
    ) -> None:
        """Replace assignment rows and synchronize the compatibility columns."""
        self.db.execute("DELETE FROM timetable_session_teachers WHERE session_id=?", (int(session_id),))
        positions = {"PRIMARY": 0, "ASSISTANT": 0}
        for item in assignments:
            assignment_type = item["assignment_type"]
            position = positions[assignment_type]
            positions[assignment_type] += 1
            self.db.execute(
                "INSERT INTO timetable_session_teachers(session_id,teacher_id,assignment_type,position,start_time,end_time,note) "
                "VALUES(?,?,?,?,?,?,?)",
                (int(session_id), int(item["teacher_id"]), assignment_type, position,
                 item["start_time"], item["end_time"], item["note"]),
            )
        primary = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "PRIMARY"), None)
        assistant = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "ASSISTANT"), None)
        self.db.execute(
            "UPDATE timetable_sessions SET teacher_id=?,assistant_teacher_id=? WHERE id=?",
            (primary, assistant, int(session_id)),
        )
        if commit_projection:
            self.db.commit()

    def _assignments_for_session_update(
        self,
        row: sqlite3.Row,
        payload: Dict[str, Any],
        *,
        start_time: str,
        end_time: str,
        actor: sqlite3.Row,
    ) -> List[Dict[str, Any]]:
        """Preserve added rows for legacy edits; shift only full-session rows."""
        current = self._read_session_teacher_assignments(row)
        if "teacher_assignments" in payload:
            raw = payload["teacher_assignments"]
        else:
            raw = [{key: item[key] for key in ("teacher_id", "assignment_type", "start_time", "end_time", "note")} for item in current]
            for assignment_type, key in (("PRIMARY", "teacher_id"), ("ASSISTANT", "assistant_teacher_id")):
                if key not in payload:
                    continue
                first = next((item for item in raw if item["assignment_type"] == assignment_type), None)
                if payload[key] in (None, ""):
                    if first is not None:
                        raw.remove(first)
                elif first is not None:
                    first["teacher_id"] = payload[key]
                else:
                    raw.append({"teacher_id": payload[key], "assignment_type": assignment_type,
                                "start_time": start_time, "end_time": end_time, "note": ""})
            for item in raw:
                if item["start_time"] == row["start_time"] and item["end_time"] == row["end_time"]:
                    item["start_time"], item["end_time"] = start_time, end_time
        inactive_ids = {int(item["teacher_id"]) for item in current}
        return self._validated_session_teacher_assignments(
            raw, start_time=start_time, end_time=end_time, actor=actor,
            class_id=row["class_id"],
            allow_inactive_teacher_ids=inactive_ids,
        )

    def _validated_weekly_slots(
        self,
        value: Any,
        *,
        allow_inactive_ids: Optional[Iterable[int]] = None,
        allow_inactive_teacher_ids: Optional[Iterable[int]] = None,
        allow_inactive_session_slot_ids: Optional[Iterable[int]] = None,
        default_teacher_id: Any = None,
        actor: Optional[sqlite3.Row] = None,
        class_id: Any = None,
    ) -> Dict[int, Dict[str, Any]]:
        """Validate the two recurring lessons and index them by ISO weekday."""
        if not isinstance(value, list) or len(value) != 2:
            raise AppError(400, "VALIDATION_ERROR", "Chọn đúng hai thứ học trong tuần")
        inactive_teacher_ids = {int(value) for value in (allow_inactive_teacher_ids or ())}
        inactive_session_slot_ids = {int(value) for value in (allow_inactive_session_slot_ids or ())}
        slots: Dict[int, Dict[str, Any]] = {}
        for index, item in enumerate(value, start=1):
            if not isinstance(item, dict):
                raise AppError(400, "VALIDATION_ERROR", f"Buổi {index} không hợp lệ")
            if set(item) - {"weekday", "start_time", "end_time", "room", "classroom_id", "teacher_id", "assistant_teacher_id", "teacher_assignments", "note", "session_slot_id"}:
                raise AppError(400, "VALIDATION_ERROR", f"Buổi {index} có trường không được hỗ trợ")
            weekday = item.get("weekday")
            if isinstance(weekday, bool) or not isinstance(weekday, int) or weekday < 1 or weekday > 7 or weekday in slots:
                raise AppError(400, "VALIDATION_ERROR", "Hai buổi phải chọn hai thứ khác nhau trong tuần")
            raw_session_slot_id = item.get("session_slot_id")
            session_slot_id = None
            session_slot = None
            if raw_session_slot_id not in (None, ""):
                if isinstance(raw_session_slot_id, bool):
                    raise AppError(400, "VALIDATION_ERROR", f"Ca học buổi {index} không hợp lệ")
                session_slot_id = self._integer(raw_session_slot_id, f"weekly_slots[{index}].session_slot_id", minimum=1)
                session_slot = self._session_slot_for_timetable(
                    session_slot_id, allow_inactive=session_slot_id in inactive_session_slot_ids,
                )
                if session_slot is None:
                    raise AppError(404, "SESSION_SLOT_NOT_FOUND", "Ca học không tồn tại")
                configured_days = self._session_slot_days(session_slot["day_of_weeks"])
                iso_weekdays = {7 if day == 0 else day for day in configured_days}
                if weekday not in iso_weekdays:
                    raise AppError(400, "VALIDATION_ERROR", f"Ca học buổi {index} không áp dụng vào thứ đã chọn")
                start = self._time(session_slot["start_time"], f"weekly_slots[{index}].start_time")
                end = self._time(session_slot["end_time"], f"weekly_slots[{index}].end_time")
            else:
                start = self._time(item.get("start_time"), f"weekly_slots[{index}].start_time")
                end = self._time(item.get("end_time"), f"weekly_slots[{index}].end_time")
            if end <= start:
                raise AppError(400, "VALIDATION_ERROR", f"Giờ kết thúc buổi {index} phải sau giờ bắt đầu")
            room = item.get("room", "")
            if not isinstance(room, str) or len(room.strip()) > 80:
                raise AppError(400, "VALIDATION_ERROR", f"Phòng học buổi {index} không hợp lệ")
            classroom_id, room_name = self._resolve_classroom_assignment(
                item.get("classroom_id"), room,
                allow_inactive_ids=allow_inactive_ids,
            )
            note = item.get("note", "")
            if not isinstance(note, str) or len(note) > 2000:
                raise AppError(400, "VALIDATION_ERROR", f"Ghi chú buổi {index} không hợp lệ")
            assignments = self._validated_session_teacher_assignments(
                item.get("teacher_assignments"), start_time=start, end_time=end, actor=actor,
                class_id=class_id,
                primary_teacher_id=item.get("teacher_id", default_teacher_id),
                assistant_teacher_id=item.get("assistant_teacher_id"),
                allow_inactive_teacher_ids=inactive_teacher_ids,
                field=f"weekly_slots[{index}].teacher_assignments",
            )
            teacher_id = next((assignment["teacher_id"] for assignment in assignments if assignment["assignment_type"] == "PRIMARY"), None)
            assistant_teacher_id = next((assignment["teacher_id"] for assignment in assignments if assignment["assignment_type"] == "ASSISTANT"), None)
            slots[weekday] = {
                "start_time": start, "end_time": end, "room": room_name,
                "classroom_id": classroom_id, "teacher_id": teacher_id,
                "assistant_teacher_id": assistant_teacher_id,
                "teacher_assignments": assignments, "note": note.strip(),
                "session_slot_id": session_slot_id,
            }
        return slots

    def create_class_workflow(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Create class, timetable and enrollment rows atomically."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        sessions = payload.get("sessions", [])
        student_ids = payload.get("student_ids", [])
        if not isinstance(sessions, list) or not isinstance(student_ids, list):
            raise AppError(400, "VALIDATION_ERROR", "sessions and student_ids must be arrays")
        if "weekly_slots" in payload and "weekly_days" in payload:
            raise AppError(400, "VALIDATION_ERROR", "Chỉ chọn một cách nhập lịch học hằng tuần")
        if "weekly_slots" in payload:
            if sessions:
                raise AppError(400, "VALIDATION_ERROR", "Lịch học hằng tuần không thể lưu cùng buổi nhập riêng")
            slots = self._validated_weekly_slots(
                payload["weekly_slots"], default_teacher_id=payload.get("teacher_id"), actor=actor,
                # Each generated lesson is validated again against the new
                # class branch after the class row has been created.
            )
            try:
                course_id = int(payload.get("course_id"))
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id is required") from exc
            course = self.db.execute("SELECT sessions_count FROM courses WHERE id=? AND active=1", (course_id,)).fetchone()
            if course is None:
                raise AppError(404, "COURSE_NOT_FOUND", "course not found")
            start_date = self._date(payload.get("start_date"), "start_date")
            dates = weekly_session_dates(start_date, list(slots), course["sessions_count"])
            payload = dict(payload)
            payload["sessions_count"] = len(dates)
            payload["end_date"] = dates[-1]
            payload["schedule"] = ",".join(str(day) for day in sorted(slots))
            sessions = []
            for date in dates:
                slot = slots[dt.date.fromisoformat(date).isoweekday()]
                # Weekly slot validation returns internal position metadata.
                # Strip it before the normal session validator sees the same
                # assignment values through the class creation workflow.
                assignments = [
                    {key: assignment[key] for key in ("teacher_id", "assignment_type", "start_time", "end_time", "note")}
                    for assignment in slot["teacher_assignments"]
                ]
                sessions.append({**slot, "teacher_assignments": assignments, "session_date": date})
        elif "weekly_days" in payload:
            if sessions:
                raise AppError(400, "VALIDATION_ERROR", "weekly_days cannot be combined with explicit sessions")
            try:
                course_id = int(payload.get("course_id"))
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id is required") from exc
            course = self.db.execute("SELECT sessions_count FROM courses WHERE id=? AND active=1", (course_id,)).fetchone()
            if course is None:
                raise AppError(404, "COURSE_NOT_FOUND", "course not found")
            start_date = self._date(payload.get("start_date"), "start_date")
            dates = weekly_session_dates(start_date, payload["weekly_days"], course["sessions_count"])
            start_time = self._time(payload.get("weekly_start_time"), "weekly_start_time")
            end_time = self._time(payload.get("weekly_end_time"), "weekly_end_time")
            if end_time <= start_time:
                raise AppError(400, "VALIDATION_ERROR", "weekly_end_time must be after weekly_start_time")
            payload = dict(payload)
            payload["sessions_count"] = len(dates)
            payload["end_date"] = dates[-1]
            payload["schedule"] = ",".join(str(day) for day in sorted(payload["weekly_days"]))
            sessions = [{"session_date": date, "start_time": start_time, "end_time": end_time,
                         "room": payload.get("weekly_room", "")} for date in dates]
        if len(student_ids) != len(set(str(value) for value in student_ids)):
            raise AppError(400, "VALIDATION_ERROR", "student_ids must not contain duplicates")
        parsed_students: List[int] = []
        for value in student_ids:
            try:
                parsed = int(value)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "student_ids must be numeric") from exc
            if parsed < 1:
                raise AppError(400, "VALIDATION_ERROR", "student_ids must be positive")
            parsed_students.append(parsed)
        if parsed_students:
            placeholders = ",".join("?" for _ in parsed_students)
            found = {row["id"] for row in self.db.execute(
                f"SELECT id FROM students WHERE id IN ({placeholders}) AND status='ACTIVE'", parsed_students
            ).fetchall()}
            if any(value not in found for value in parsed_students):
                raise AppError(404, "STUDENT_NOT_FOUND", "student not found or inactive")

        savepoint = "class_workflow"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            classroom = self._add_class(actor, payload, commit=False)
            class_id = int(classroom["id"])
            max_students = classroom.get("max_students")
            if max_students is not None and max_students > 0 and len(parsed_students) > max_students:
                raise AppError(400, "CAPACITY_EXCEEDED", "student count exceeds class capacity")

            created_sessions: List[Dict[str, Any]] = []
            for index, item in enumerate(sessions, start=1):
                if not isinstance(item, dict):
                    raise AppError(400, "VALIDATION_ERROR", f"session {index} must be an object")
                session_date = self._date(item.get("session_date"), f"sessions[{index}].session_date")
                start_time = self._time(item.get("start_time"), f"sessions[{index}].start_time")
                end_time = self._time(item.get("end_time"), f"sessions[{index}].end_time")
                if end_time <= start_time:
                    raise AppError(400, "VALIDATION_ERROR", f"sessions[{index}].end_time must be after start_time")
                classroom_id, room = self._resolve_classroom_assignment(
                    item.get("classroom_id"), item.get("room", classroom.get("room", "")),
                )
                assignments = self._validated_session_teacher_assignments(
                    item.get("teacher_assignments"), start_time=start_time, end_time=end_time, actor=actor,
                    class_id=class_id,
                    primary_teacher_id=item.get("teacher_id", classroom.get("teacher_id")),
                    assistant_teacher_id=item.get("assistant_teacher_id"),
                    field=f"sessions[{index}].teacher_assignments",
                )
                primary_teacher_id = next((assignment["teacher_id"] for assignment in assignments if assignment["assignment_type"] == "PRIMARY"), None)
                assistant_teacher_id = next((assignment["teacher_id"] for assignment in assignments if assignment["assignment_type"] == "ASSISTANT"), None)
                session_note = item.get("note", "")
                if not isinstance(session_note, str) or len(session_note) > 2000:
                    raise AppError(400, "VALIDATION_ERROR", f"Ghi chú buổi {index} không hợp lệ")
                self._assert_timetable_conflict(
                    class_id=class_id,
                    teacher_id=primary_teacher_id,
                    assistant_teacher_id=assistant_teacher_id,
                    teacher_assignments=assignments,
                    classroom_id=classroom_id,
                    room=room,
                    session_date=session_date,
                    start_time=start_time,
                    end_time=end_time,
                )
                try:
                    cur = self.db.execute(
                        "INSERT INTO timetable_sessions(class_id,session_number,session_slot_id,classroom_id,session_date,start_time,end_time,room,teacher_id,assistant_teacher_id,note) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (class_id, index, item.get("session_slot_id"), classroom_id, session_date, start_time, end_time, room,
                         primary_teacher_id, assistant_teacher_id, session_note.strip()),
                    )
                except sqlite3.IntegrityError as exc:
                    raise AppError(409, "DUPLICATE_TIMETABLE", "a session already exists at this class/date/time") from exc
                self._replace_session_teacher_assignments(int(cur.lastrowid), assignments)
                self.audit(actor["id"], "CREATE", "timetable_session", cur.lastrowid,
                           {"class_id": class_id, "session_date": session_date}, commit=False)
                created_sessions.append(self._project_timetable_session(self.db.execute(
                    "SELECT * FROM timetable_sessions WHERE id=?", (cur.lastrowid,)).fetchone()))

            created_enrollments: List[Dict[str, Any]] = []
            for student_id in parsed_students:
                try:
                    cur = self.db.execute(
                        "INSERT INTO enrollments(class_id,student_id,status,start_date,sessions_count,schedule) "
                        "VALUES(?,?,?,?,?,?)",
                        (class_id, student_id, "ENROLLED", classroom.get("start_date"),
                         classroom.get("sessions_count"), classroom.get("schedule", "")),
                    )
                except sqlite3.IntegrityError as exc:
                    raise AppError(409, "DUPLICATE_ENROLLMENT", "student is already enrolled in this class") from exc
                self.audit(actor["id"], "CREATE", "enrollment", cur.lastrowid,
                           {"class_id": class_id, "student_id": student_id}, commit=False)
                created_enrollments.append(row_dict(self.db.execute(
                    "SELECT * FROM enrollments WHERE id=?", (cur.lastrowid,)).fetchone()) or {})

            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.commit()
            return {"class": self.class_detail(class_id, actor), "sessions": created_sessions,
                    "enrollments": created_enrollments}
        except Exception:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            raise

    def _add_class(self, actor: sqlite3.Row, payload: Dict[str, Any], *, commit: bool) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        selected_branch = self.resolve_branch_id(actor, payload.get("branch_id"))
        if selected_branch is None:
            raise AppError(409, "BRANCH_REQUIRED", "create a branch before creating a class")
        try:
            course_id = int(payload.get("course_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "course_id is required") from exc
        course = self.db.execute(
            "SELECT id,daily_evaluation FROM courses WHERE id=? AND active=1", (course_id,)
        ).fetchone()
        if course is None:
            raise AppError(404, "COURSE_NOT_FOUND", "course not found")
        code = clean_text(payload.get("code"), 32).upper()
        if not code:
            raise AppError(400, "VALIDATION_ERROR", "code is required")
        # Preserve the partial workflow contract when the field is absent, but
        # fail closed when the client explicitly submits a blank name.
        name = strict_class_name(payload.get("name", ""), required="name" in payload)
        room = clean_text(payload.get("room", ""), 80)
        schedule = clean_text(payload.get("schedule", ""), 160)
        start_date = self._optional_date(payload.get("start_date"), "start_date")
        end_date = self._optional_date(payload.get("end_date"), "end_date")
        if start_date and end_date and end_date < start_date:
            raise AppError(400, "VALIDATION_ERROR", "end_date must be on or after start_date")
        sessions_count = self._integer(payload.get("sessions_count"), "sessions_count", minimum=0)
        hours = self._number(payload.get("hours"), "hours", minimum=0)
        payment_method = clean_text(payload.get("payment_method", ""), 32)
        max_students = self._integer(payload.get("max_students"), "max_students", minimum=0)
        max_students_per_session = self._integer(payload.get("max_students_per_session"), "max_students_per_session", minimum=0)
        absence_max_sessions_class = self._integer(
            payload.get("absence_max_sessions_class"), "absence_max_sessions_class", minimum=1, maximum=1000
        )
        primary_manager = clean_text(payload.get("primary_manager", ""), 120)
        secondary_manager = clean_text(payload.get("secondary_manager", ""), 120)
        daily_evaluation = clean_text(
            payload.get("daily_evaluation", course["daily_evaluation"]), 160
        )
        if not daily_evaluation:
            raise AppError(400, "VALIDATION_ERROR", "Hãy chọn bài đánh giá hàng ngày")
        notes = clean_text(payload.get("notes", ""), 1000)
        vn_teacher_sessions = self._integer(payload.get("vn_teacher_sessions"), "vn_teacher_sessions", minimum=0)
        foreign_teacher_sessions = self._integer(payload.get("foreign_teacher_sessions"), "foreign_teacher_sessions", minimum=0)
        status = clean_text(payload.get("status") or "PLANNED", 16).upper()
        if status not in {"PLANNED", "OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "status is invalid")
        teacher_id = payload.get("teacher_id")
        # The create form submits an empty string when a class is intentionally
        # left unassigned. Normalize that wire value before the nullable FK
        # insert; otherwise SQLite rejects it as a foreign-key violation.
        if teacher_id in (None, ""):
            teacher_id = None
        else:
            try:
                teacher_id = int(teacher_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "teacher_id must be numeric") from exc
            teacher = self.db.execute("SELECT * FROM users WHERE id=? AND role IN ('TEACHER','STAFF') AND active=1", (teacher_id,)).fetchone()
            if teacher is None or teacher["role"] == "STAFF" and "Giáo viên" not in staff_permission_groups(teacher):
                raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
            if teacher["role"] == "STAFF":
                self._validate_staff_teacher_branch(teacher, self.branch_actor(actor).tenant_id, selected_branch)
        try:
            cur = self.db.execute("INSERT INTO classes(course_id,code,name,room,schedule,start_date,end_date,sessions_count,hours,payment_method,max_students,max_students_per_session,absence_max_sessions_class,primary_manager,secondary_manager,daily_evaluation,notes,vn_teacher_sessions,foreign_teacher_sessions,teacher_id,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (course_id, code, name, room, schedule, start_date, end_date, sessions_count, hours, payment_method, max_students, max_students_per_session, absence_max_sessions_class, primary_manager, secondary_manager, daily_evaluation, notes, vn_teacher_sessions, foreign_teacher_sessions, teacher_id, status))
            if commit:
                self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_CLASS", "class code must be unique") from exc
        self.audit(actor["id"], "CREATE", "class", cur.lastrowid, {"code": code}, commit=commit)
        if selected_branch is not None:
            self.branch_store.map_entity(entity="class", entity_id=int(cur.lastrowid), tenant_id=self.branch_actor(actor).tenant_id, branch_id=selected_branch, commit=commit)
        return self.class_detail(cur.lastrowid, actor)

    def update_class(self, actor: sqlite3.Row, class_id: Any, payload: Dict[str, Any], *, commit: bool = True) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        current = self.class_detail(class_id, actor)
        version_token, updated_token = check_optimistic_conflict(
            current, payload, required_fields=("course_id", "code", "name")
        )
        try:
            course_id = int(payload.get("course_id", current["course_id"]))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
        if self.db.execute("SELECT 1 FROM courses WHERE id=? AND active=1", (course_id,)).fetchone() is None:
            raise AppError(404, "COURSE_NOT_FOUND", "course not found")
        code = clean_text(payload.get("code", current["code"]), 32).upper()
        name = strict_class_name(
            payload.get("name", current["name"]), required="name" in payload
        )
        room = clean_text(payload.get("room", current["room"]), 80)
        schedule = clean_text(payload.get("schedule", current["schedule"]), 160)
        start_date = self._optional_date(payload.get("start_date", current["start_date"]), "start_date")
        end_date = self._optional_date(payload.get("end_date", current["end_date"]), "end_date")
        active_end = self.db.execute(
            "SELECT MAX(session_date) FROM timetable_sessions WHERE class_id=? AND status!='CANCELLED'",
            (current["id"],),
        ).fetchone()[0]
        if active_end is not None:
            end_date = active_end
        if start_date and end_date and end_date < start_date:
            raise AppError(400, "VALIDATION_ERROR", "end_date must be on or after start_date")
        sessions_count = self._integer(payload.get("sessions_count", current["sessions_count"]), "sessions_count", minimum=0)
        hours = self._number(payload.get("hours", current["hours"]), "hours", minimum=0)
        payment_method = clean_text(payload.get("payment_method", current["payment_method"]), 32)
        max_students = self._integer(payload.get("max_students", current["max_students"]), "max_students", minimum=0)
        max_students_per_session = self._integer(payload.get("max_students_per_session", current["max_students_per_session"]), "max_students_per_session", minimum=0)
        absence_max_sessions_class = self._integer(
            payload.get("absence_max_sessions_class", current["absence_max_sessions_class"]),
            "absence_max_sessions_class", minimum=1, maximum=1000,
        )
        primary_manager = clean_text(payload.get("primary_manager", current["primary_manager"]), 120)
        secondary_manager = clean_text(payload.get("secondary_manager", current["secondary_manager"]), 120)
        daily_evaluation = clean_text(payload.get("daily_evaluation", current["daily_evaluation"]), 160)
        notes = clean_text(payload.get("notes", current["notes"]), 1000)
        vn_teacher_sessions = self._integer(payload.get("vn_teacher_sessions", current["vn_teacher_sessions"]), "vn_teacher_sessions", minimum=0)
        foreign_teacher_sessions = self._integer(payload.get("foreign_teacher_sessions", current["foreign_teacher_sessions"]), "foreign_teacher_sessions", minimum=0)
        status = clean_text(payload.get("status") or current["status"], 16).upper()
        if not code or status not in {"PLANNED", "OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "code and a valid status are required")
        current_apply_from = current["status_apply_from"] if "status_apply_from" in current.keys() else None
        status_apply_from = payload.get("status_apply_from", current_apply_from)
        if status in {"COMPLETED", "CANCELLED"} and status != str(current["status"] or "").upper():
            status_apply_from = self._date(status_apply_from, "apply_from")
        elif status_apply_from not in (None, ""):
            status_apply_from = self._date(status_apply_from, "apply_from")
        else:
            status_apply_from = current_apply_from
        teacher_id = payload.get("teacher_id", current["teacher_id"])
        if teacher_id in (None, ""):
            teacher_id = None
        else:
            try:
                teacher_id = int(teacher_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "teacher_id must be numeric") from exc
            teacher = self.db.execute("SELECT * FROM users WHERE id=? AND role IN ('TEACHER','STAFF') AND active=1", (teacher_id,)).fetchone()
            if teacher is None or teacher["role"] == "STAFF" and "Giáo viên" not in staff_permission_groups(teacher):
                raise AppError(404, "TEACHER_NOT_FOUND", "teacher not found")
            if teacher["role"] == "STAFF":
                tenant_id = self.branch_actor(actor).tenant_id
                self._validate_staff_teacher_branch(teacher, tenant_id, int(current["branch_id"]))
        try:
            params: List[Any] = [course_id, code, name, room, schedule, start_date, end_date, sessions_count, hours, payment_method, max_students, max_students_per_session, absence_max_sessions_class, primary_manager, secondary_manager, daily_evaluation, notes, vn_teacher_sessions, foreign_teacher_sessions, teacher_id, status, status_apply_from, current["id"]]
            predicate = "id=?"
            if version_token is not None:
                predicate += " AND version=?"; params.append(version_token)
            elif updated_token is not None:
                predicate += " AND updated_at=?"; params.append(updated_token)
            cursor = self.db.execute("UPDATE classes SET course_id=?,code=?,name=?,room=?,schedule=?,start_date=?,end_date=?,sessions_count=?,hours=?,payment_method=?,max_students=?,max_students_per_session=?,absence_max_sessions_class=?,primary_manager=?,secondary_manager=?,daily_evaluation=?,notes=?,vn_teacher_sessions=?,foreign_teacher_sessions=?,teacher_id=?,status=?,status_apply_from=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
            if version_token is not None or updated_token is not None:
                if cursor.rowcount != 1:
                    raise concurrency_conflict(self.class_detail(current["id"], actor))
            if commit:
                self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_CLASS", "class code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "class", current["id"], {"code": code}, commit=commit)
        return self.class_detail(current["id"], actor)

    def update_class_schedule(self, actor: sqlite3.Row, class_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Atomically edit class metadata and its still-unmarked future lessons."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        current = self.class_detail(class_id, actor)
        if "version" not in payload:
            raise AppError(428, "CONCURRENCY_TOKEN_REQUIRED", "Hãy tải lại lớp trước khi sửa lịch học")
        version, _ = check_optimistic_conflict(current, {"version": payload["version"]})
        if version is None:
            raise AppError(428, "CONCURRENCY_TOKEN_REQUIRED", "Hãy tải lại lớp trước khi sửa lịch học")
        effective_from = self._date(payload.get("effective_from"), "effective_from")
        # The customer-facing date picker uses local Vietnam dates; a VPS in
        # UTC must not reject the current Vietnam day around midnight.
        vietnam_today = dt.datetime.now(dt.timezone(dt.timedelta(hours=7))).date().isoformat()
        all_rows = self.db.execute(
            "SELECT * FROM timetable_sessions WHERE class_id=? ORDER BY COALESCE(session_number,999999),session_date,id",
            (current["id"],),
        ).fetchall()
        # Initial schedule generation may be for a class that started before
        # today. Once any timetable history exists, edits remain future-only.
        if effective_from < vietnam_today and all_rows:
            raise AppError(400, "VALIDATION_ERROR", "Ngày áp dụng lịch mới không được ở quá khứ")
        class_updates = payload.get("class_updates", {})
        if not isinstance(class_updates, dict):
            raise AppError(400, "VALIDATION_ERROR", "class_updates must be an object")
        allowed_updates = {"name", "code", "course_id", "start_date", "sessions_count", "hours",
                           "max_students", "max_students_per_session", "absence_max_sessions_class",
                           "notes", "teacher_id", "payment_method"}
        if set(class_updates) - allowed_updates:
            raise AppError(400, "VALIDATION_ERROR", "class_updates contains unsupported fields")
        if "course_id" in class_updates:
            try:
                requested_course = int(class_updates["course_id"])
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
            if requested_course != int(current["course_id"]):
                raise AppError(400, "VALIDATION_ERROR", "Không thể đổi khóa học khi sửa lịch lớp")
        if class_updates.get("teacher_id") not in (None, ""):
            try:
                requested_teacher = int(class_updates["teacher_id"])
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "teacher_id must be numeric") from exc
            if requested_teacher != current["teacher_id"]:
                self.require_entity_scope(actor, "teacher", requested_teacher)
        future = [row for row in all_rows if row["status"] == "SCHEDULED" and row["session_date"] >= effective_from]
        allowed_inactive_rooms = {int(row["classroom_id"]) for row in future if row["classroom_id"] is not None}
        existing_teacher_ids = {
            int(assignment["teacher_id"])
            for row in future for assignment in self._read_session_teacher_assignments(row)
        }
        slots = self._validated_weekly_slots(
            payload.get("weekly_slots"), allow_inactive_ids=allowed_inactive_rooms,
            allow_inactive_teacher_ids=existing_teacher_ids,
            allow_inactive_session_slot_ids={int(row["session_slot_id"]) for row in future if row["session_slot_id"] is not None},
            default_teacher_id=class_updates.get("teacher_id", current["teacher_id"]), actor=actor,
            class_id=current["id"],
        )
        if all_rows and not future:
            raise AppError(409, "NO_FUTURE_SESSIONS", "Lớp không còn buổi học tương lai để đổi lịch")
        existing_count = current["sessions_count"] or sum(row["status"] != "CANCELLED" for row in all_rows)
        requested_count = self._integer(class_updates.get("sessions_count", existing_count), "sessions_count", minimum=1, maximum=500)
        if requested_count is None:
            raise AppError(400, "VALIDATION_ERROR", "Số buổi của lớp là bắt buộc")
        if all_rows and "sessions_count" in class_updates and requested_count != existing_count:
            raise AppError(400, "VALIDATION_ERROR", "Không thể đổi số buổi khi lớp đã có lịch; hãy chỉnh từng buổi")
        requested_start = self._optional_date(class_updates.get("start_date", current["start_date"]), "start_date")
        future_ids = {row["id"] for row in future}
        preserved = [row for row in all_rows if row["id"] not in future_ids and row["status"] != "CANCELLED"]
        if requested_start and preserved and requested_start > min(row["session_date"] for row in preserved):
            raise AppError(400, "VALIDATION_ERROR", "Ngày bắt đầu phải trước các buổi học đã có")
        if future:
            dates = weekly_session_dates(max(effective_from, requested_start or effective_from), list(slots), len(future))
        else:
            dates = weekly_session_dates(max(effective_from, requested_start or effective_from), list(slots), requested_count)
        desired = []
        for date in dates:
            desired.append({"session_date": date, **slots[dt.date.fromisoformat(date).isoweekday()]})
        if future:
            placeholders = ",".join("?" for _ in future)
            marked = self.db.execute(
                f"SELECT 1 FROM attendance WHERE class_id=? AND session_date IN ({placeholders}) LIMIT 1",
                [current["id"], *[row["session_date"] for row in future]],
            ).fetchone()
            if marked is not None:
                raise AppError(409, "ATTENDANCE_EXISTS", "Không thể đổi lịch buổi đã có điểm danh")
        desired_dates = sorted({item["session_date"] for item in desired})
        placeholders = ",".join("?" for _ in desired_dates)
        if self.db.execute(
            f"SELECT 1 FROM attendance WHERE class_id=? AND session_date IN ({placeholders}) LIMIT 1",
            [current["id"], *desired_dates],
        ).fetchone() is not None:
            raise AppError(409, "ATTENDANCE_EXISTS", "Lịch mới trùng ngày đã có điểm danh")

        update_payload = {**class_updates, "schedule": ",".join(str(day) for day in sorted(slots)),
                          "sessions_count": requested_count, "version": version}
        if not all_rows:
            update_payload["start_date"] = requested_start or effective_from
            update_payload["end_date"] = desired[-1]["session_date"]
        # A SAVEPOINT keeps the class row, every timetable row and audit history
        # together. Temporary dates break UNIQUE(class_id,date,start_time)
        # cycles during batch moves and are never committed.
        self.db.execute("SAVEPOINT update_class_schedule")
        try:
            self.update_class(actor, current["id"], update_payload, commit=False)
            if future:
                temporary_prefix = f"~class-schedule-{current['id']}-{secrets.token_hex(12)}-"
                for index, row in enumerate(future):
                    self.db.execute(
                        "UPDATE timetable_sessions SET session_date=? WHERE id=?",
                        (f"{temporary_prefix}{index}", row["id"]),
                    )
                for row, target in zip(future, desired):
                    self._assert_timetable_conflict(
                        class_id=int(current["id"]), teacher_id=target["teacher_id"],
                        assistant_teacher_id=target["assistant_teacher_id"],
                        teacher_assignments=target["teacher_assignments"],
                        classroom_id=target["classroom_id"], room=target["room"],
                        session_date=target["session_date"], start_time=target["start_time"],
                        end_time=target["end_time"], exclude_id=int(row["id"]),
                    )
                    self.db.execute(
                        "UPDATE timetable_sessions SET session_date=?,start_time=?,end_time=?,room=?,classroom_id=?,teacher_id=?,assistant_teacher_id=?,note=?,"
                        "session_slot_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                        (target["session_date"], target["start_time"], target["end_time"],
                         target["room"], target["classroom_id"], target["teacher_id"], target["assistant_teacher_id"],
                         target["note"], target["session_slot_id"], row["id"]),
                    )
                    before = {key: row[key] for key in ("session_date", "start_time", "end_time", "room", "teacher_id", "assistant_teacher_id", "note")}
                    after = dict(target)
                    self._replace_session_teacher_assignments(int(row["id"]), target["teacher_assignments"])
                    if before != after:
                        self.audit(actor["id"], "RESCHEDULE", "timetable_session", row["id"],
                                   {"class_id": current["id"], "before": before, "after": after}, commit=False)
            else:
                for number, target in enumerate(desired, start=1):
                    self._assert_timetable_conflict(
                        class_id=int(current["id"]), teacher_id=target["teacher_id"],
                        assistant_teacher_id=target["assistant_teacher_id"],
                        teacher_assignments=target["teacher_assignments"],
                        classroom_id=target["classroom_id"], room=target["room"],
                        session_date=target["session_date"], start_time=target["start_time"],
                        end_time=target["end_time"],
                    )
                    cursor = self.db.execute(
                        "INSERT INTO timetable_sessions(class_id,session_number,session_slot_id,classroom_id,session_date,start_time,end_time,room,teacher_id,assistant_teacher_id,note) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        (current["id"], number, target["session_slot_id"], target["classroom_id"], target["session_date"],
                         target["start_time"], target["end_time"], target["room"], target["teacher_id"], target["assistant_teacher_id"], target["note"]),
                    )
                    self._replace_session_teacher_assignments(int(cursor.lastrowid), target["teacher_assignments"])
                    self.audit(actor["id"], "CREATE", "timetable_session", cursor.lastrowid,
                               {"class_id": current["id"], "after": target}, commit=False)
            self._sync_class_end_date(int(current["id"]))
            self.audit(actor["id"], "UPDATE_SCHEDULE", "class", current["id"],
                       {"effective_from": effective_from, "weekly_slots": [
                           {"weekday": weekday, **slots[weekday]} for weekday in sorted(slots)],
                        "updated_sessions": len(desired)}, commit=False)
            self.db.execute("RELEASE SAVEPOINT update_class_schedule")
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.execute("ROLLBACK TO SAVEPOINT update_class_schedule")
            self.db.execute("RELEASE SAVEPOINT update_class_schedule")
            raise AppError(409, "DUPLICATE_TIMETABLE", "Lịch học mới trùng một buổi đã có") from exc
        except Exception:
            self.db.execute("ROLLBACK TO SAVEPOINT update_class_schedule")
            self.db.execute("RELEASE SAVEPOINT update_class_schedule")
            raise
        return {"class": self.class_detail(current["id"], actor),
                "sessions": self.class_sessions(actor, current["id"]), "updated_count": len(desired)}

    def transition_class(self, actor: sqlite3.Row, class_id: Any, target_status: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Close or cancel a class with an audited effective date and CAS."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        target = clean_text(target_status, 16).upper()
        if target not in {"COMPLETED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "class lifecycle status is invalid")
        current = self.class_detail(class_id, actor)
        apply_from = self._date(payload.get("apply_from"), "apply_from")
        version_token, updated_token = check_optimistic_conflict(current, payload)
        if version_token is None and updated_token is None:
            raise AppError(428, "CONCURRENCY_TOKEN_REQUIRED", "Đóng hoặc hủy lớp phải gửi version hoặc updated_at. Hãy tải lại rồi thử lại.", {"current": current, "retry": "reload"})
        params: List[Any] = [target, apply_from, current["id"]]
        predicate = "id=?"
        if version_token is not None:
            predicate += " AND version=?"
            params.append(version_token)
        elif updated_token is not None:
            predicate += " AND updated_at=?"
            params.append(updated_token)
        cursor = self.db.execute(
            "UPDATE classes SET status=?,status_apply_from=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate,
            params,
        )
        if version_token is not None or updated_token is not None:
            if cursor.rowcount != 1:
                raise concurrency_conflict(self.class_detail(current["id"], actor))
        self.audit(actor["id"], "CLOSE" if target == "COMPLETED" else "CANCEL", "class", current["id"], {"apply_from": apply_from})
        return self.class_detail(current["id"], actor)

    def import_classes(self, actor: sqlite3.Row, text: str, branch_id: Any = None) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        selected_branch = self.resolve_branch_id(actor, branch_id)
        if not isinstance(text, str) or len(text.encode("utf-8")) > 1_000_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", "CSV upload is too large")
        reader = csv.DictReader(io.StringIO(text))
        required = {"course_id", "code"}
        if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
            raise AppError(400, "INVALID_CSV", "CSV requires course_id and code columns")
        created: List[Dict[str, Any]] = []
        self.db.execute("SAVEPOINT class_csv_import")
        try:
            for index, row in enumerate(reader, start=2):
                try:
                    row_payload = dict(row)
                    if selected_branch is not None:
                        row_payload["branch_id"] = selected_branch
                    created.append(self._add_class(actor, row_payload, commit=False))
                except AppError as exc:
                    raise AppError(exc.status, exc.code, f"row {index}: {exc.message}") from exc
            self.db.execute("RELEASE SAVEPOINT class_csv_import")
            self.db.commit()
        except Exception:
            self.db.execute("ROLLBACK TO SAVEPOINT class_csv_import")
            self.db.execute("RELEASE SAVEPOINT class_csv_import")
            self.db.rollback()
            raise
        return {"created": created, "count": len(created)}

    def update_timetable(self, actor: sqlite3.Row, session_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            parsed_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "timetable id must be numeric") from exc
        row = self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "timetable session not found")
        classroom = self._class_for_actor(actor, row["class_id"])
        raw_slot_id = payload.get("session_slot_id", row["session_slot_id"])
        # An already scheduled row may retain an INACTIVE slot for history;
        # selecting an inactive slot for a new binding remains rejected.
        slot = self._session_slot_for_timetable(
            raw_slot_id,
            allow_inactive=(raw_slot_id not in (None, "") and str(raw_slot_id) == str(row["session_slot_id"])),
        )
        session_date = self._date(payload.get("session_date", row["session_date"]), "session_date")
        start_time = self._time(payload.get("start_time", slot["start_time"] if slot else row["start_time"]), "start_time")
        end_time = self._time(payload.get("end_time", slot["end_time"] if slot else row["end_time"]), "end_time")
        if end_time <= start_time:
            raise AppError(400, "VALIDATION_ERROR", "end_time must be after start_time")
        classroom_id, room = self._resolve_classroom_assignment(
            payload.get("classroom_id", row["classroom_id"]),
            payload.get("room", row["room"]),
            allow_inactive_ids={int(row["classroom_id"])} if row["classroom_id"] is not None else (),
        )
        if any(key in payload for key in ("teacher_id", "assistant_teacher_id", "teacher_assignments")):
            if actor["role"] == "TEACHER":
                raise AppError(403, "FORBIDDEN", "teachers cannot reassign timetable teachers")
            if actor["role"] == "STAFF":
                require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        previous_assignments = self._read_session_teacher_assignments(row)
        assignments = self._assignments_for_session_update(
            row, payload, start_time=start_time, end_time=end_time, actor=actor,
        )
        teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "PRIMARY"), None)
        assistant_teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "ASSISTANT"), None)
        session_note = payload.get("note", row["note"])
        if not isinstance(session_note, str) or len(session_note) > 2000:
            raise AppError(400, "VALIDATION_ERROR", "Ghi chú buổi học không hợp lệ")
        status = clean_text(payload.get("status", row["status"]), 16).upper()
        if status not in {"SCHEDULED", "COMPLETED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "status is invalid")
        if row["status"] == "COMPLETED" and status == "CANCELLED":
            raise AppError(409, "COMPLETED_SESSION_CANNOT_CANCEL", "completed sessions cannot be cancelled")
        if status != "CANCELLED":
            self._assert_timetable_conflict(
                class_id=int(classroom["id"]),
                teacher_id=teacher_id,
                assistant_teacher_id=assistant_teacher_id,
                teacher_assignments=assignments,
                classroom_id=classroom_id,
                room=room,
                session_date=session_date,
                start_time=start_time,
                end_time=end_time,
                exclude_id=parsed_id,
            )
        try:
            self.db.execute("SAVEPOINT update_timetable_session")
            self.db.execute("UPDATE timetable_sessions SET session_slot_id=?,classroom_id=?,session_date=?,start_time=?,end_time=?,room=?,teacher_id=?,assistant_teacher_id=?,note=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (slot["id"] if slot else None, classroom_id, session_date, start_time, end_time, room, teacher_id, assistant_teacher_id, session_note.strip(), status, parsed_id))
            self._replace_session_teacher_assignments(parsed_id, assignments)
            self.db.execute("RELEASE SAVEPOINT update_timetable_session")
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.execute("ROLLBACK TO SAVEPOINT update_timetable_session")
            self.db.execute("RELEASE SAVEPOINT update_timetable_session")
            self.db.rollback()
            raise AppError(409, "DUPLICATE_TIMETABLE", "a session already exists at this class/date/time") from exc
        except Exception:
            self.db.execute("ROLLBACK TO SAVEPOINT update_timetable_session")
            self.db.execute("RELEASE SAVEPOINT update_timetable_session")
            self.db.rollback()
            raise
        audit_details = {"class_id": classroom["id"], "session_date": session_date}
        if teacher_id != row["teacher_id"]:
            audit_details["teacher_id"] = teacher_id
        if assistant_teacher_id != row["assistant_teacher_id"]:
            audit_details["assistant_teacher_id"] = assistant_teacher_id
        if assignments != previous_assignments:
            audit_details["teacher_assignments"] = assignments
        self.audit(actor["id"], "UPDATE", "timetable_session", parsed_id, audit_details)
        return self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone())

    def timetable_students(self, actor: sqlite3.Row, session_id: Any) -> List[Dict[str, Any]]:
        """Return enrolled students for one session after class-scope checks."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            parsed_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "timetable id must be numeric") from exc
        row = self.db.execute("SELECT class_id,session_date FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "timetable session not found")
        if actor["role"] == "TEACHER":
            self._class_for_attendance_actor(actor, row["class_id"], row["session_date"])
        else:
            self._class_for_actor(actor, row["class_id"])
        students = self.db.execute(
            "SELECT s.id,s.student_code,s.full_name,s.email,s.phone,e.status AS enrollment_status "
            "FROM enrollments e JOIN students s ON s.id=e.student_id "
            "WHERE e.class_id=? AND e.status='ENROLLED' ORDER BY s.full_name,s.id",
            (row["class_id"],),
        ).fetchall()
        return rows_dict(students)

    def timetable_detail(self, actor: sqlite3.Row, session_id: Any) -> Dict[str, Any]:
        """Return one timetable session with the same scope as list/read APIs."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT")
        try:
            parsed_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "timetable id must be numeric") from exc
        row = self.db.execute(
            "SELECT t.id,t.class_id,t.session_number,t.session_slot_id,t.classroom_id,t.session_date,t.start_time,t.end_time,"
            "COALESCE(cr.name,t.room) AS room,t.room AS room_snapshot,t.teacher_id,t.assistant_teacher_id,t.note,t.status,t.created_at,t.updated_at,"
            "c.code AS class_code,co.name AS course_name,u.full_name AS teacher,assistant.full_name AS assistant_teacher,"
            "ss.code AS session_slot_code,ss.name AS session_slot_name "
            "FROM timetable_sessions t JOIN classes c ON c.id=t.class_id JOIN courses co ON co.id=c.course_id "
            "LEFT JOIN classrooms cr ON cr.id=t.classroom_id LEFT JOIN users u ON u.id=t.teacher_id "
            "LEFT JOIN users assistant ON assistant.id=t.assistant_teacher_id "
            "LEFT JOIN session_slots ss ON ss.id=t.session_slot_id WHERE t.id=?",
            (parsed_id,),
        ).fetchone()
        if row is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "timetable session not found")
        classroom = self.class_detail(row["class_id"], actor)
        if actor["role"] == "TEACHER" and classroom["teacher_id"] != actor["id"] and self.db.execute(
            "SELECT 1 FROM timetable_sessions t WHERE t.id=? AND " + self._teacher_session_filter_sql("t"),
            (parsed_id, *self._teacher_filter_params(int(actor["id"]))),
        ).fetchone() is None:
            raise AppError(403, "FORBIDDEN", "teacher is not assigned to this session")
        if actor["role"] == "STUDENT":
            enrolled = self.db.execute(
                "SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=? AND e.status='ENROLLED' AND s.user_id=? LIMIT 1",
                (classroom["id"], actor["id"]),
            ).fetchone()
            if enrolled is None:
                raise AppError(403, "FORBIDDEN", "student is not enrolled in this class")
        return self._project_timetable_session(row)

    def class_sessions(self, actor: sqlite3.Row, class_id: Any) -> List[Dict[str, Any]]:
        """Return active and cancelled session history for one scoped class."""
        classroom = self.class_detail(class_id, actor)
        sql = (
            "SELECT t.id,t.class_id,t.session_number,t.session_slot_id,t.classroom_id,t.session_date,t.start_time,t.end_time,"
            "COALESCE(cr.name,t.room) AS room,t.room AS room_snapshot,t.teacher_id,u.full_name AS teacher,"
            "t.assistant_teacher_id,assistant.full_name AS assistant_teacher,t.note,"
            "ss.name AS session_slot_name,"
            "t.status,t.created_at,t.updated_at "
            "FROM timetable_sessions t LEFT JOIN classrooms cr ON cr.id=t.classroom_id "
            "LEFT JOIN users u ON u.id=t.teacher_id LEFT JOIN users assistant ON assistant.id=t.assistant_teacher_id "
            "LEFT JOIN session_slots ss ON ss.id=t.session_slot_id "
            "WHERE t.class_id=?"
        )
        params: List[Any] = [classroom["id"]]
        if actor["role"] == "TEACHER" and classroom["teacher_id"] != actor["id"]:
            sql += " AND " + self._teacher_session_filter_sql("t")
            params.extend(self._teacher_filter_params(int(actor["id"])))
        sql += " ORDER BY COALESCE(t.session_number,999999),t.session_date,t.start_time,t.id"
        return [self._project_timetable_session(row) for row in self.db.execute(sql, params).fetchall()]

    def _sync_class_end_date(self, class_id: int) -> None:
        """Keep the expected end date equal to the last active scheduled lesson."""
        latest = self.db.execute(
            "SELECT MAX(session_date) FROM timetable_sessions WHERE class_id=? AND status!='CANCELLED'",
            (class_id,),
        ).fetchone()[0]
        self.db.execute(
            "UPDATE classes SET end_date=?,version=version+1,updated_at=CURRENT_TIMESTAMP "
            "WHERE id=? AND end_date IS NOT ?",
            (latest, class_id, latest),
        )

    def cancel_timetable(self, actor: sqlite3.Row, session_id: Any) -> Dict[str, Any]:
        """Cancel a scheduled session without deleting its audit/history."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER")
        try:
            parsed_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "timetable id must be numeric") from exc
        row = self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "timetable session not found")
        classroom = self._class_for_actor(actor, row["class_id"])
        if row["status"] == "COMPLETED":
            raise AppError(409, "COMPLETED_SESSION_CANNOT_CANCEL", "completed sessions cannot be cancelled")
        if row["status"] != "CANCELLED":
            self.db.execute(
                "UPDATE timetable_sessions SET status='CANCELLED',updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (parsed_id,),
            )
            self._sync_class_end_date(int(classroom["id"]))
            self.db.commit()
            self.audit(actor["id"], "CANCEL", "timetable_session", parsed_id, {"class_id": classroom["id"], "session_date": row["session_date"]})
        return self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone())

    def reschedule_timetable(self, actor: sqlite3.Row, session_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Keep the cancelled lesson and create its replacement with the same ordinal."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER")
        try:
            parsed_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "timetable id must be numeric") from exc
        original = self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone()
        if original is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "timetable session not found")
        classroom = self._class_for_actor(actor, original["class_id"])
        if any(key in payload for key in ("teacher_id", "assistant_teacher_id", "teacher_assignments")):
            if actor["role"] == "TEACHER":
                raise AppError(403, "FORBIDDEN", "teachers cannot reassign timetable teachers")
            if actor["role"] == "STAFF":
                require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        if original["status"] != "SCHEDULED":
            raise AppError(409, "SESSION_NOT_SCHEDULED", "only scheduled sessions can be moved")
        date = self._date(payload.get("session_date"), "session_date")
        start = self._time(payload.get("start_time", original["start_time"]), "start_time")
        end = self._time(payload.get("end_time", original["end_time"]), "end_time")
        if end <= start:
            raise AppError(400, "VALIDATION_ERROR", "end_time must be after start_time")
        if date == original["session_date"] and start == original["start_time"]:
            raise AppError(400, "VALIDATION_ERROR", "replacement must use another date or start time")
        classroom_id, room = self._resolve_classroom_assignment(
            payload.get("classroom_id", original["classroom_id"]),
            payload.get("room", original["room"]),
            allow_inactive_ids={int(original["classroom_id"])} if original["classroom_id"] is not None else (),
        )
        assignments = self._assignments_for_session_update(
            original, dict(payload), start_time=start, end_time=end, actor=actor,
        )
        primary_teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "PRIMARY"), None)
        assistant_teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "ASSISTANT"), None)
        session_note = payload.get("note", original["note"])
        if not isinstance(session_note, str) or len(session_note) > 2000:
            raise AppError(400, "VALIDATION_ERROR", "Ghi chú buổi học không hợp lệ")
        self._assert_timetable_conflict(
            class_id=int(classroom["id"]), teacher_id=primary_teacher_id,
            assistant_teacher_id=assistant_teacher_id, teacher_assignments=assignments,
            classroom_id=classroom_id, room=room,
            session_date=date, start_time=start, end_time=end, exclude_id=parsed_id,
        )
        self.db.execute("SAVEPOINT reschedule_timetable")
        try:
            self.db.execute(
                "UPDATE timetable_sessions SET status='CANCELLED',updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (parsed_id,),
            )
            cur = self.db.execute(
                "INSERT INTO timetable_sessions(class_id,session_number,session_slot_id,classroom_id,session_date,start_time,end_time,room,teacher_id,assistant_teacher_id,note) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (original["class_id"], original["session_number"], original["session_slot_id"],
                 classroom_id, date, start, end, room, primary_teacher_id, assistant_teacher_id, session_note.strip()),
            )
            self._replace_session_teacher_assignments(int(cur.lastrowid), assignments)
            self.audit(actor["id"], "RESCHEDULE", "timetable_session", parsed_id,
                       {"class_id": classroom["id"], "replacement_id": cur.lastrowid,
                        "from": original["session_date"], "to": date}, commit=False)
            self._sync_class_end_date(int(classroom["id"]))
            self.db.execute("RELEASE SAVEPOINT reschedule_timetable")
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.execute("ROLLBACK TO SAVEPOINT reschedule_timetable")
            self.db.execute("RELEASE SAVEPOINT reschedule_timetable")
            raise AppError(409, "DUPLICATE_TIMETABLE", "a session already exists at this class/date/time") from exc
        except Exception:
            self.db.execute("ROLLBACK TO SAVEPOINT reschedule_timetable")
            self.db.execute("RELEASE SAVEPOINT reschedule_timetable")
            raise
        return {
            "cancelled": self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (parsed_id,)).fetchone()),
            "replacement": self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (cur.lastrowid,)).fetchone()),
        }

    def timetable_week(self, user: sqlite3.Row, week_start: str) -> List[Dict[str, Any]]:
        start = self._date(week_start, "week")
        first = dt.date.fromisoformat(start)
        end = (first + dt.timedelta(days=6)).isoformat()
        rows = self.timetable(user)
        return [row for row in rows if start <= row["session_date"] <= end]

    def attendance(
        self,
        user: sqlite3.Row,
        class_id: Optional[int] = None,
        status: str = "",
        date_from: str = "",
        date_to: str = "",
        homework_status: str = "",
    ) -> List[Dict[str, Any]]:
        sql = "SELECT a.id,a.class_id,a.student_id,a.session_date,a.status,a.homework_completion,a.homework_status,a.note,a.created_at,s.student_code,s.full_name,c.code AS class_code FROM attendance a JOIN students s ON s.id=a.student_id JOIN classes c ON c.id=a.class_id"
        params: List[Any] = []
        filters = []
        if class_id:
            filters.append("a.class_id=?")
            params.append(class_id)
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"PRESENT", "ABSENT", "LATE", "EXCUSED"}:
                raise AppError(400, "VALIDATION_ERROR", "attendance status is invalid")
            filters.append("a.status=?")
            params.append(status)
        if homework_status:
            requested = clean_text(homework_status, 20).upper()
            homework_aliases = {
                "NOT_MARKED": "NOT_MARKED", "NOT_DONE": "NOT_DONE", "NONE": "NOT_DONE",
                "PARTIAL": "PARTIAL", "COMPLETED": "COMPLETED", "COMPLETE": "COMPLETED",
            }
            canonical = homework_aliases.get(requested)
            if canonical is None:
                raise AppError(400, "VALIDATION_ERROR", "homework status is invalid")
            filters.append("a.homework_status=?")
            params.append(canonical)
        if date_from:
            filters.append("a.session_date>=?")
            params.append(self._date(date_from, "date_from"))
        if date_to:
            filters.append("a.session_date<=?")
            params.append(self._date(date_to, "date_to"))
        if date_from and date_to and date_from > date_to:
            raise AppError(400, "VALIDATION_ERROR", "date_from must be before or equal to date_to")
        if user["role"] == "TEACHER":
            filters.append(
                "((c.teacher_id=? AND " + self._teacher_branch_match_sql("c.id") + ") OR EXISTS (SELECT 1 FROM timetable_sessions t "
                "WHERE t.class_id=a.class_id AND t.session_date=a.session_date "
                "AND t.status<>'CANCELLED' AND " + self._teacher_session_filter_sql("t") + "))"
            )
            params.extend((user["id"], user["id"], user["id"], *self._teacher_filter_params(int(user["id"]))))
        elif user["role"] == "STUDENT":
            filters.append("s.user_id=?")
            params.append(user["id"])
            filters.append("EXISTS (SELECT 1 FROM enrollments en WHERE en.class_id=a.class_id AND en.student_id=a.student_id AND en.status='ENROLLED')")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY a.session_date DESC, a.id DESC LIMIT 200"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def attendance_departure(self, user: sqlite3.Row, class_id: Any, timetable_id: Any) -> List[Dict[str, Any]]:
        """Return the arrived students for one authorized, non-cancelled class session."""
        require_role(user, "ADMIN", "STAFF", "TEACHER")
        if user["role"] == "STAFF":
            require_staff_group(user, "Quản lý đào tạo", "Đào tạo không ghi danh")
        if class_id in (None, "") or timetable_id in (None, ""):
            return []
        try:
            parsed_class_id = int(class_id)
            parsed_timetable_id = int(timetable_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class_id and timetable_id are required") from exc
        if parsed_class_id < 1 or parsed_timetable_id < 1:
            raise AppError(400, "VALIDATION_ERROR", "class_id and timetable_id must be positive")
        if user["role"] != "TEACHER":
            self._class_for_actor(user, parsed_class_id)
        session = self.db.execute(
            "SELECT id,class_id,session_date,status FROM timetable_sessions WHERE id=? AND class_id=?",
            (parsed_timetable_id, parsed_class_id),
        ).fetchone()
        if session is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "Buổi học không thuộc lớp đã chọn")
        if session["status"] == "CANCELLED":
            raise AppError(409, "SESSION_CANCELLED", "Buổi học đã bị hủy")
        self._class_for_attendance_actor(user, parsed_class_id, session["session_date"])
        return rows_dict(self.db.execute(
            "SELECT a.id,a.class_id,a.student_id,a.session_date,a.status,a.departure_status,"
            "a.departure_marked_at,s.student_code,s.full_name,c.code AS class_code "
            "FROM attendance a JOIN students s ON s.id=a.student_id JOIN classes c ON c.id=a.class_id "
            "JOIN enrollments e ON e.class_id=a.class_id AND e.student_id=a.student_id AND e.status='ENROLLED' "
            "WHERE a.class_id=? AND a.session_date=? AND a.status IN ('PRESENT','LATE') "
            "ORDER BY s.full_name,s.id LIMIT 500",
            (parsed_class_id, session["session_date"]),
        ).fetchall())

    def report_attendance(self, user: sqlite3.Row) -> List[Dict[str, Any]]:
        if user["role"] == "STUDENT":
            sql = "SELECT c.code AS class_code, c.status AS class_status, COUNT(a.id) AS total, COALESCE(SUM(CASE WHEN a.status='PRESENT' THEN 1 ELSE 0 END), 0) AS present, COALESCE(SUM(CASE WHEN a.status='ABSENT' THEN 1 ELSE 0 END), 0) AS absent, COALESCE(SUM(CASE WHEN a.status='LATE' THEN 1 ELSE 0 END), 0) AS late FROM classes c LEFT JOIN attendance a ON a.class_id=c.id AND a.student_id IN (SELECT s2.id FROM students s2 WHERE s2.user_id=?)"
            sql += " WHERE EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=c.id AND e.status='ENROLLED' AND s.user_id=?)"
            sql += " GROUP BY c.id ORDER BY c.code"
            return rows_dict(self.db.execute(sql, (user["id"], user["id"])).fetchall())

        sql = "SELECT c.code AS class_code, c.status AS class_status, COUNT(a.id) AS total, COALESCE(SUM(CASE WHEN a.status='PRESENT' THEN 1 ELSE 0 END), 0) AS present, COALESCE(SUM(CASE WHEN a.status='ABSENT' THEN 1 ELSE 0 END), 0) AS absent, COALESCE(SUM(CASE WHEN a.status='LATE' THEN 1 ELSE 0 END), 0) AS late FROM classes c LEFT JOIN attendance a ON a.class_id=c.id"
        params: Sequence[Any] = ()
        if user["role"] == "TEACHER":
            sql += " WHERE " + self._teacher_class_filter_sql("c")
            params = self._teacher_filter_params(int(user["id"]), include_class_teacher=True)
        elif user["role"] == "STUDENT":
            sql += " WHERE EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=c.id AND s.user_id=?)"
            params = (user["id"],)
        sql += " GROUP BY c.id ORDER BY c.code"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def report_export_catalog(self) -> List[Dict[str, Any]]:
        settings = {row["route"]: bool(row["enabled"]) for row in self.db.execute(
            "SELECT route,enabled FROM report_export_settings"
        ).fetchall()}
        return [{**entry, "export_enabled": settings.get(entry["route"], True)}
                for entry in self.report_engine_v2.catalog()]

    def report_export_enabled(self, route: str) -> bool:
        try:
            canonical = self.report_engine_v2.definition(route).route
        except KeyError as exc:
            raise AppError(404, "REPORT_NOT_FOUND", "report route not found") from exc
        row = self.db.execute("SELECT enabled FROM report_export_settings WHERE route=?", (canonical,)).fetchone()
        return row is None or bool(row["enabled"])

    def set_report_export(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN")
        enabled = payload.get("enabled")
        if not isinstance(enabled, bool):
            raise AppError(400, "VALIDATION_ERROR", "enabled must be a boolean")
        if payload.get("all") is True:
            routes = [entry["route"] for entry in self.report_engine_v2.catalog()]
        else:
            try:
                routes = [self.report_engine_v2.definition(clean_text(payload.get("route"), 240)).route]
            except KeyError as exc:
                raise AppError(400, "VALIDATION_ERROR", "known report route is required") from exc
        try:
            self.db.executemany(
                "INSERT INTO report_export_settings(route,enabled,updated_by) VALUES(?,?,?) "
                "ON CONFLICT(route) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP",
                [(route, int(enabled), actor["id"]) for route in routes],
            )
            self.audit(actor["id"], "UPDATE", "report_export_settings", None,
                       {"all": payload.get("all") is True, "routes": len(routes), "enabled": enabled}, commit=False)
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        return {"enabled": enabled, "routes_updated": len(routes)}

    def report_engine(
        self,
        user: sqlite3.Row,
        route: str,
        query: str = "",
        date_from: str = "",
        date_to: str = "",
        class_id: str = "",
        teacher: str = "",
    ) -> Dict[str, Any]:
        """Evidence-backed shared report contract for all inventory report routes.

        Each route receives the same persistent-data query surface.  The route
        identity and observed title remain explicit; unavailable reference
        dimensions are represented as UNKNOWN instead of fabricated values.
        """
        route = "/" + route.lstrip("/")
        query = clean_text(query, 160)
        specs = {
            "/report/training/attendance": ("Báo cáo điểm danh", "attendance"),
            "/report/training/test": ("Báo cáo kiểm tra", "tests"),
            "/report/training/daily_evaluation/index": ("Báo cáo đánh giá hàng ngày", "evaluations"),
            "/report/training/class/v2": ("Báo cáo lớp học", "classes"),
            "/report/training/enroll/index": ("Báo cáo ghi danh", "enrollments"),
            "/report/training/student_training_v2": ("Báo cáo học viên", "students"),
            "/report/finance/revenue_center": ("Báo cáo doanh thu theo năm", "finance_revenues"),
            "/report/finance/revenue_source/index": ("Báo cáo doanh thu nguồn", "finance_revenues"),
            "/report/finance/debt": ("Báo cáo học phí học viên", "finance_bills"),
            "/report/finance/payment/index": ("Doanh thu theo hình thức thanh toán", "finance_bills"),
            "/report/crm/contract/index": ("Thống kê danh sách hợp đồng", "contracts_unknown"),
            "/report/crm/bill/index": ("Thống kê danh sách hóa đơn", "finance_bills"),
            "/report/center/student_statistical/index": ("Thống kê học viên", "students"),
            "/report/center/staff_teacher": ("Báo cáo nhân viên - giáo viên", "staff"),
            "/report/crm/customer_report/index": ("Báo cáo khách hàng", "potential_customers"),
            "/report/crm/customer_statistic/index": ("Tỷ lệ chuyển đổi khách hàng theo nguồn", "potential_customers"),
        }
        title, kind = specs.get(route, ("Báo cáo", "unknown"))
        if user["role"] in {"TEACHER", "STUDENT"} and kind not in {
            "attendance", "tests", "evaluations", "classes", "enrollments", "students",
        }:
            raise AppError(403, "ROLE_FORBIDDEN", "report is not available for this role")
        if kind == "attendance":
            # Route-specific local contract mirrors the observed Vietnamese
            # report: one row per enrolled student with attendance totals.
            # Canonical attendance enum values remain stored unchanged.
            date_from = self._date(date_from, "date_from") if date_from else ""
            date_to = self._date(date_to, "date_to") if date_to else ""
            if date_from and date_to and date_from > date_to:
                raise AppError(400, "VALIDATION_ERROR", "date_from must be before or equal to date_to")
            attendance_join = " LEFT JOIN attendance a ON a.class_id=e.class_id AND a.student_id=s.id"
            attendance_params: List[Any] = []
            if date_from:
                attendance_join += " AND a.session_date>=?"
                attendance_params.append(date_from)
            if date_to:
                attendance_join += " AND a.session_date<=?"
                attendance_params.append(date_to)
            if class_id:
                try: parsed_class_id = int(class_id)
                except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", "class_id must be numeric") from exc
            else: parsed_class_id = None
            sql = (
                "SELECT s.student_code,s.full_name,"
                "COALESCE(SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END),0) AS present,"
                "COALESCE(SUM(CASE WHEN a.status='EXCUSED' THEN 1 ELSE 0 END),0) AS excused,"
                "COALESCE(SUM(CASE WHEN a.status='ABSENT' THEN 1 ELSE 0 END),0) AS unexcused "
                "FROM students s JOIN enrollments e ON e.student_id=s.id AND e.status='ENROLLED' "
                "JOIN classes c ON c.id=e.class_id" + attendance_join
            )
            where: List[str] = []
            params: List[Any] = list(attendance_params)
            if user["role"] == "TEACHER":
                where.append(self._teacher_class_filter_sql("c"))
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            elif user["role"] == "STUDENT":
                where.append("s.user_id=?")
                params.append(user["id"])
            if parsed_class_id is not None:
                where.append("c.id=?")
                params.append(parsed_class_id)
            if teacher:
                where.append("c.teacher_id IN (SELECT id FROM users WHERE role='TEACHER' AND full_name LIKE ?)")
                params.append(f"%{clean_text(teacher, 120)}%")
            if where:
                sql += " WHERE " + " AND ".join(where)
            sql += " GROUP BY s.id ORDER BY s.student_code"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
            rows = [{"no": index, **row} for index, row in enumerate(rows, start=1)]
        elif kind == "classes":
            sql = "SELECT c.id,c.code,c.status,co.name AS course_name,c.start_date,c.end_date,COUNT(e.id) AS enrolled FROM classes c JOIN courses co ON co.id=c.course_id LEFT JOIN enrollments e ON e.class_id=c.id AND e.status='ENROLLED'"
            params: List[Any] = []
            if user["role"] == "TEACHER":
                sql += " WHERE " + self._teacher_class_filter_sql("c")
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            elif user["role"] == "STUDENT":
                sql += " WHERE EXISTS (SELECT 1 FROM enrollments visible_e JOIN students visible_s ON visible_s.id=visible_e.student_id WHERE visible_e.class_id=c.id AND visible_e.status='ENROLLED' AND visible_s.user_id=?)"
                params.append(user["id"])
            sql += " GROUP BY c.id ORDER BY c.code"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
        elif kind == "students":
            sql = "SELECT s.id,s.student_code,s.full_name,s.status,s.school,s.referral_source FROM students s"
            params = []
            if user["role"] == "STUDENT":
                sql += " WHERE s.user_id=?"
                params.append(user["id"])
            elif user["role"] == "TEACHER":
                sql += " WHERE EXISTS (SELECT 1 FROM enrollments visible_e JOIN classes visible_c ON visible_c.id=visible_e.class_id WHERE visible_e.student_id=s.id AND visible_e.status='ENROLLED' AND " + self._teacher_class_filter_sql("visible_c") + ")"
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            sql += " ORDER BY s.id DESC LIMIT 500"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
        elif kind == "finance_revenues":
            rows = rows_dict(self.db.execute("SELECT id,code,name,status,price,discount_value,amount_due,center,created_at FROM finance_revenues ORDER BY id DESC LIMIT 500").fetchall())
        elif kind == "finance_bills":
            rows = rows_dict(self.db.execute("SELECT id,invoice_code,contract_code,customer_name,payment_amount,confirmation_status,payment_method,invoice_date FROM finance_bills ORDER BY id DESC LIMIT 500").fetchall())
        elif kind == "potential_customers":
            rows = rows_dict(self.db.execute("SELECT id,customer_code,full_name,phone,source,sale_owner,status,created_at FROM potential_customers WHERE deleted_at IS NULL ORDER BY id DESC LIMIT 500").fetchall())
        elif kind == "staff":
            rows = rows_dict(self.db.execute("SELECT id,username,full_name,role,active FROM users ORDER BY role,full_name").fetchall())
        elif kind == "tests":
            sql = "SELECT t.id,t.name,t.test_date,t.max_score,t.status FROM tests t"
            params = []
            if user["role"] == "TEACHER":
                sql += " JOIN classes c ON c.id=t.class_id WHERE " + self._teacher_class_filter_sql("c")
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            elif user["role"] == "STUDENT":
                sql += " JOIN enrollments visible_e ON visible_e.class_id=t.class_id AND visible_e.status='ENROLLED' JOIN students visible_s ON visible_s.id=visible_e.student_id WHERE visible_s.user_id=?"
                params.append(user["id"])
            sql += " ORDER BY t.test_date DESC LIMIT 500"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
        elif kind == "evaluations":
            sql = "SELECT e.id,e.class_id,e.student_id,e.session_date,e.status,e.score,e.note FROM evaluations e"
            params = []
            if user["role"] == "TEACHER":
                sql += " JOIN classes c ON c.id=e.class_id WHERE " + self._teacher_class_filter_sql("c")
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            elif user["role"] == "STUDENT":
                sql += " JOIN students visible_s ON visible_s.id=e.student_id WHERE visible_s.user_id=?"
                params.append(user["id"])
            sql += " ORDER BY e.session_date DESC LIMIT 500"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
        elif kind == "enrollments":
            sql = "SELECT e.id,c.code AS class_code,s.student_code,s.full_name,e.status,e.enrolled_at FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN students s ON s.id=e.student_id"
            params = []
            if user["role"] == "TEACHER":
                sql += " WHERE " + self._teacher_class_filter_sql("c")
                params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
            elif user["role"] == "STUDENT":
                sql += " WHERE s.user_id=?"
                params.append(user["id"])
            sql += " ORDER BY e.id DESC LIMIT 500"
            rows = rows_dict(self.db.execute(sql, params).fetchall())
        else:
            rows = []
        if query:
            q = query.lower(); rows = [r for r in rows if q in json.dumps(r, ensure_ascii=False).lower()]
        columns = list(rows[0].keys()) if rows else ["status", "value"]
        if kind == "attendance":
            columns = ["no", "student_code", "full_name", "present", "excused", "unexcused"]
        # Empty data is represented by an empty row set.  The UI can show a
        # human-facing empty state; a synthetic UNKNOWN row would be mistaken
        # for a persisted report result.
        return {"route": route, "title": title, "columns": columns, "rows": rows, "source": "local-sqlite", "source_entity": kind, "data_status": "OBSERVED" if rows else "NO_DATA", "unknown_fields": ["reference_private_contract"] if kind in {"unknown", "contracts_unknown"} else []}

    def timetable(
        self,
        user: sqlite3.Row,
        session_date: Optional[str] = None,
        teacher: str = "",
        course: str = "",
        class_code: str = "",
        room: str = "",
        time_query: str = "",
        status: str = "",
        classroom_id: Any = None,
        legacy_room: str = "",
    ) -> List[Dict[str, Any]]:
        sql = "SELECT t.id,t.class_id,t.session_number,t.teacher_id,t.assistant_teacher_id,t.session_slot_id,t.classroom_id,t.session_date,t.start_time,t.end_time,COALESCE(cr.name,t.room) AS room,t.room AS room_snapshot,t.status,c.code AS class_code,co.name AS course_name,u.full_name AS teacher,assistant.full_name AS assistant_teacher,ss.code AS session_slot_code,ss.name AS session_slot_name FROM timetable_sessions t JOIN classes c ON c.id=t.class_id JOIN courses co ON co.id=c.course_id LEFT JOIN classrooms cr ON cr.id=t.classroom_id LEFT JOIN users u ON u.id=t.teacher_id LEFT JOIN users assistant ON assistant.id=t.assistant_teacher_id LEFT JOIN session_slots ss ON ss.id=t.session_slot_id"
        params: List[Any] = []
        filters: List[str] = []
        if session_date:
            session_date = self._date(session_date, "date")
            filters.append("t.session_date=?")
            params.append(session_date)
        if teacher:
            needle = f"%{clean_text(teacher, 120)}%"
            filters.append(
                "(LOWER(COALESCE(u.full_name,'')) LIKE LOWER(?) OR "
                "LOWER(COALESCE(assistant.full_name,'')) LIKE LOWER(?) OR EXISTS ("
                "SELECT 1 FROM timetable_session_teachers assigned "
                "JOIN users assigned_user ON assigned_user.id=assigned.teacher_id "
                "WHERE assigned.session_id=t.id AND LOWER(assigned_user.full_name) LIKE LOWER(?)))"
            )
            params.extend((needle, needle, needle))
        if course:
            filters.append("LOWER(co.name) LIKE LOWER(?)")
            params.append(f"%{clean_text(course, 160)}%")
        if class_code:
            filters.append("LOWER(c.code) LIKE LOWER(?)")
            params.append(f"%{clean_text(class_code, 80)}%")
        if room:
            filters.append("LOWER(COALESCE(t.room,'')) LIKE LOWER(?)")
            params.append(f"%{clean_text(room, 80)}%")
        if classroom_id not in (None, ""):
            try:
                parsed_classroom_id = int(classroom_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "classroom_id must be numeric") from exc
            if parsed_classroom_id < 1:
                raise AppError(400, "VALIDATION_ERROR", "classroom_id must be positive")
            room_record = self.db.execute("SELECT name FROM classrooms WHERE id=?", (parsed_classroom_id,)).fetchone()
            if room_record is None:
                raise AppError(404, "CLASSROOM_NOT_FOUND", "Phòng học không tồn tại")
            filters.append(
                "(t.classroom_id=? OR (t.classroom_id IS NULL AND lower(trim(t.room))=lower(trim(?)) "
                "AND (SELECT COUNT(*) FROM classrooms WHERE lower(trim(name))=lower(trim(?)))=1))"
            )
            params.extend((parsed_classroom_id, room_record["name"], room_record["name"]))
        if legacy_room:
            filters.append("t.classroom_id IS NULL AND lower(trim(t.room))=lower(trim(?))")
            params.append(clean_text(legacy_room, 80))
        if time_query:
            clean_time = clean_text(time_query, 20)
            filters.append("(t.start_time LIKE ? OR t.end_time LIKE ?)")
            params.extend((f"%{clean_time}%", f"%{clean_time}%"))
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"SCHEDULED", "COMPLETED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "timetable status is invalid")
            filters.append("t.status=?")
            params.append(status)
        if user["role"] == "TEACHER":
            filters.append(self._teacher_session_filter_sql("t"))
            params.extend(self._teacher_filter_params(int(user["id"])))
        elif user["role"] == "STUDENT":
            filters.append("EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=t.class_id AND e.status='ENROLLED' AND s.user_id=?)")
            params.append(user["id"])
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY t.session_date,t.start_time"
        return [
            self._project_timetable_session(row)
            for row in self.db.execute(sql, params).fetchall()
        ]

    def _evaluation_criteria_for_course(self, course_id: int) -> List[Dict[str, Any]]:
        """Load active rubric items linked to a course, with a usable fallback."""
        criteria: List[Dict[str, Any]] = []
        rows = self.db.execute(
            "SELECT data_json FROM w6_route_records "
            "WHERE route='/setup/daily-evaluation' AND deleted_at IS NULL ORDER BY id"
        ).fetchall() if self.db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='w6_route_records'"
        ).fetchone() else []
        rows += self.db.execute(
            "SELECT data_json FROM generated_screen_records "
            "WHERE route='/setup/daily-evaluation' AND deleted_at IS NULL ORDER BY id"
        ).fetchall()
        for row in rows:
            try:
                data = json.loads(row["data_json"] or "{}")
            except (TypeError, ValueError):
                continue
            course_ids = data.get("course_ids")
            if course_ids:
                if isinstance(course_ids, str):
                    try:
                        course_ids = json.loads(course_ids)
                    except ValueError:
                        course_ids = [course_ids]
                if str(course_id) not in {str(value) for value in course_ids}:
                    continue
            raw_criteria = data.get("criteria", [])
            if isinstance(raw_criteria, str):
                try:
                    raw_criteria = json.loads(raw_criteria)
                except ValueError:
                    raw_criteria = []
            if not isinstance(raw_criteria, list):
                continue
            for item in raw_criteria:
                if not isinstance(item, dict):
                    continue
                status = clean_text(item.get("status", ""), 32).casefold()
                if status in {"đã khóa", "locked", "inactive", "không hoạt động"}:
                    continue
                name = clean_text(item.get("name") or item.get("criterion") or "", 120)
                if not name or any(existing["name"].casefold() == name.casefold() for existing in criteria):
                    continue
                try:
                    maximum = float(item.get("max_value", item.get("max_score", 10)))
                except (TypeError, ValueError):
                    continue
                if not math.isfinite(maximum) or maximum <= 0:
                    continue
                criteria.append({"key": name, "name": name, "max_score": maximum})
        return criteria or [{"key": "Đánh giá chung", "name": "Đánh giá chung", "max_score": 10.0}]

    @staticmethod
    def _can_manage_published_evaluation(actor: sqlite3.Row) -> bool:
        return actor["role"] == "ADMIN" or (
            actor["role"] == "STAFF" and "Quản lý đào tạo" in staff_permission_groups(actor)
        )

    def evaluation_session(self, actor: sqlite3.Row, class_id: Any, session_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER", "STUDENT")
        classroom = self._class_for_actor(actor, class_id)
        try:
            parsed_session_id = int(session_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "session_id is required") from exc
        session = self.db.execute(
            "SELECT id,class_id,session_number,session_date,start_time,end_time,status "
            "FROM timetable_sessions WHERE id=? AND class_id=?",
            (parsed_session_id, classroom["id"]),
        ).fetchone()
        if session is None:
            raise AppError(404, "SESSION_NOT_FOUND", "Buổi học không tồn tại trong lớp đã chọn")
        students = rows_dict(self.db.execute(
            "SELECT s.id AS student_id,s.student_code,s.full_name FROM enrollments e "
            "JOIN students s ON s.id=e.student_id WHERE e.class_id=? AND e.status='ENROLLED' "
            "ORDER BY s.full_name,s.id",
            (classroom["id"],),
        ).fetchall())
        if actor["role"] == "STUDENT":
            students = [student for student in students if self.db.execute(
                "SELECT 1 FROM students WHERE id=? AND user_id=?", (student["student_id"], actor["id"])
            ).fetchone()]
        elif self.is_branch_manager(actor):
            branch_actor = self.branch_actor(actor)
            students = [student for student in students if branch_actor is not None and self.branch_store.scope_entity(branch_actor, "student", int(student["student_id"]))]
        records = rows_dict(self.db.execute(
            "SELECT id,student_id,status,score,criteria_scores_json,note,updated_at "
            "FROM evaluations WHERE class_id=? AND session_date=?",
            (classroom["id"], session["session_date"]),
        ).fetchall())
        by_student = {int(record["student_id"]): record for record in records}
        for student in students:
            record = by_student.get(int(student["student_id"]))
            if record:
                try:
                    record["criteria_scores"] = json.loads(record.pop("criteria_scores_json") or "{}")
                except (TypeError, ValueError):
                    record["criteria_scores"] = {}
                student["evaluation"] = record
            else:
                student["evaluation"] = None
        comment = self.db.execute(
            "SELECT note FROM evaluation_session_notes WHERE class_id=? AND session_date=?",
            (classroom["id"], session["session_date"]),
        ).fetchone()
        course = self.db.execute("SELECT name FROM courses WHERE id=?", (classroom["course_id"],)).fetchone()
        return {
            "class": {"id": classroom["id"], "code": classroom["code"], "name": classroom["name"], "course_name": course["name"] if course else ""},
            "session": row_dict(session) or {},
            "criteria": self._evaluation_criteria_for_course(int(classroom["course_id"])),
            "general_comment": comment["note"] if comment else "",
            "roster": students,
            "evaluated_count": sum(1 for student in students if student["evaluation"]),
            "published_count": sum(1 for student in students if student["evaluation"] and student["evaluation"]["status"] == "PUBLISHED"),
            "can_edit_published": self._can_manage_published_evaluation(actor),
        }

    def save_evaluation_session(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        try:
            session_id = int(payload.get("session_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "session_id is required") from exc
        normalized: List[Dict[str, Any]] = []
        general_comment: Optional[str] = None
        try:
            self.db.execute("BEGIN IMMEDIATE")
            classroom = self._class_for_actor(actor, payload.get("class_id"))
            session = self.db.execute(
                "SELECT id,session_date FROM timetable_sessions WHERE id=? AND class_id=?",
                (session_id, classroom["id"]),
            ).fetchone()
            if session is None:
                raise AppError(404, "SESSION_NOT_FOUND", "Buổi học không tồn tại trong lớp đã chọn")
            entries = payload.get("evaluations", [])
            if not isinstance(entries, list) or len(entries) > 300:
                raise AppError(400, "VALIDATION_ERROR", "evaluations must be a list of at most 300 students")
            criteria = self._evaluation_criteria_for_course(int(classroom["course_id"]))
            allowed = {item["key"]: float(item["max_score"]) for item in criteria}
            if "general_comment" in payload:
                general_comment = clean_text(payload.get("general_comment", ""), 2000)
            seen_students: set[int] = set()
            for entry in entries:
                if not isinstance(entry, dict):
                    raise AppError(400, "VALIDATION_ERROR", "each evaluation must be an object")
                student = self._enrolled_student(int(classroom["id"]), entry.get("student_id"))
                student_id = int(student["id"])
                if student_id in seen_students:
                    raise AppError(400, "VALIDATION_ERROR", "a student may appear only once per session")
                seen_students.add(student_id)
                raw_scores = entry.get("criteria_scores", {})
                if not isinstance(raw_scores, dict):
                    raise AppError(400, "VALIDATION_ERROR", "criteria_scores must be an object")
                scores: Dict[str, float] = {}
                for key, value in raw_scores.items():
                    if value in (None, ""):
                        continue
                    if key not in allowed:
                        raise AppError(400, "VALIDATION_ERROR", "criterion is not configured for this class")
                    parsed_score = self._number(value, "criteria_score", minimum=0, maximum=allowed[key])
                    if parsed_score is not None:
                        scores[key] = parsed_score
                note = clean_text(entry.get("note", ""), 500)
                status = clean_text(entry.get("status", "DRAFT"), 16).upper()
                if status not in {"DRAFT", "PUBLISHED"}:
                    raise AppError(400, "VALIDATION_ERROR", "status must be DRAFT or PUBLISHED")
                weighted_percent = [score / allowed[key] for key, score in scores.items() if allowed.get(key, 0) > 0]
                score = round(sum(weighted_percent) / len(weighted_percent) * 10, 2) if weighted_percent else None
                existing = self.db.execute(
                    "SELECT id,status FROM evaluations WHERE class_id=? AND student_id=? AND session_date=?",
                    (classroom["id"], student_id, session["session_date"]),
                ).fetchone()
                if existing and existing["status"] == "PUBLISHED" and not self._can_manage_published_evaluation(actor):
                    raise AppError(403, "PUBLISHED_EVALUATION_LOCKED", "Đánh giá đã công bố chỉ Quản lý mới được chỉnh sửa")
                normalized.append({
                    "student_id": student_id,
                    "status": status,
                    "score": score,
                    "criteria_scores_json": json.dumps(scores, ensure_ascii=False, sort_keys=True),
                    "note": note,
                })
            if general_comment is not None:
                self.db.execute(
                    "INSERT INTO evaluation_session_notes(class_id,session_date,note,updated_by) VALUES(?,?,?,?) "
                    "ON CONFLICT(class_id,session_date) DO UPDATE SET note=excluded.note,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP",
                    (classroom["id"], session["session_date"], general_comment, actor["id"]),
                )
            for entry in normalized:
                self.db.execute(
                    "INSERT INTO evaluations(class_id,student_id,session_date,status,score,criteria_scores_json,note,marked_by) "
                    "VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(class_id,student_id,session_date) DO UPDATE SET "
                    "status=excluded.status,score=excluded.score,criteria_scores_json=excluded.criteria_scores_json,"
                    "note=excluded.note,marked_by=excluded.marked_by,updated_at=CURRENT_TIMESTAMP",
                    (classroom["id"], entry["student_id"], session["session_date"], entry["status"], entry["score"], entry["criteria_scores_json"], entry["note"], actor["id"]),
                )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.audit(actor["id"], "UPSERT_SESSION", "evaluation_session", session_id, {
            "class_id": int(classroom["id"]), "session_date": session["session_date"],
            "students_saved": len(normalized), "comment_updated": general_comment is not None,
        })
        return self.evaluation_session(actor, classroom["id"], session_id)

    def evaluations(
        self,
        user: sqlite3.Row,
        class_code: str = "",
        status: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        sql = "SELECT e.id,e.session_date,e.status,e.score,e.note,c.code AS class_code,s.student_code,s.full_name FROM evaluations e JOIN classes c ON c.id=e.class_id JOIN students s ON s.id=e.student_id"
        filters: List[str] = []
        params: List[Any] = []
        if user["role"] == "TEACHER":
            filters.append(self._teacher_class_filter_sql("c"))
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user["role"] == "STUDENT":
            filters.append("s.user_id=?")
            params.append(user["id"])
            filters.append("EXISTS (SELECT 1 FROM enrollments en WHERE en.class_id=e.class_id AND en.student_id=e.student_id AND en.status='ENROLLED')")
        if class_code:
            filters.append("c.code LIKE ?")
            params.append("%" + clean_text(class_code, 80) + "%")
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"DRAFT", "PUBLISHED"}:
                raise AppError(400, "VALIDATION_ERROR", "evaluation status is invalid")
            filters.append("e.status=?")
            params.append(status)
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("e.session_date>=?")
            params.append(start)
        if end:
            filters.append("e.session_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY e.session_date DESC,e.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def tests(
        self,
        user: sqlite3.Row,
        class_code: str = "",
        status: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        result_count = "(SELECT COUNT(*) FROM test_results r WHERE r.test_id=t.id"
        result_params: List[Any] = []
        if user["role"] == "STUDENT":
            result_count = (
                "(SELECT COUNT(*) FROM test_results r "
                "JOIN students result_student ON result_student.id=r.student_id "
                "WHERE r.test_id=t.id AND result_student.user_id=?"
            )
            result_params.append(user["id"])
        result_count += ") AS result_count"
        sql = f"SELECT t.id,t.name,t.test_date,t.max_score,t.status,c.code AS class_code,{result_count} FROM tests t JOIN classes c ON c.id=t.class_id"
        filters: List[str] = []
        params: List[Any] = result_params
        if user["role"] == "TEACHER":
            filters.append(self._teacher_class_filter_sql("c"))
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user["role"] == "STUDENT":
            filters.append("EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=t.class_id AND e.status='ENROLLED' AND s.user_id=?)")
            params.append(user["id"])
        if class_code:
            filters.append("c.code LIKE ?")
            params.append("%" + clean_text(class_code, 80) + "%")
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"DRAFT", "OPEN", "CLOSED"}:
                raise AppError(400, "VALIDATION_ERROR", "test status is invalid")
            filters.append("t.status=?")
            params.append(status)
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("t.test_date>=?")
            params.append(start)
        if end:
            filters.append("t.test_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY t.test_date DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def test_results(self, actor: sqlite3.Row, test_id: Any) -> Dict[str, Any]:
        """Return an enrolled result roster without crossing the actor's scope."""
        try:
            parsed_id = int(test_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "test id must be numeric") from exc
        test = self.db.execute(
            "SELECT t.*,c.code AS class_code,c.course_id FROM tests t JOIN classes c ON c.id=t.class_id WHERE t.id=?",
            (parsed_id,),
        ).fetchone()
        if test is None:
            raise AppError(404, "TEST_NOT_FOUND", "test not found")
        if actor["role"] == "TEACHER":
            self._class_for_actor(actor, test["class_id"])
        elif actor["role"] == "STUDENT":
            enrolled = self.db.execute(
                "SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=? AND e.status='ENROLLED' AND s.user_id=?",
                (test["class_id"], actor["id"]),
            ).fetchone()
            if enrolled is None:
                raise AppError(404, "TEST_NOT_FOUND", "test not found")
        rows_sql = (
            "SELECT s.id AS student_id,s.student_code,s.full_name,s.email,s.phone,"
            "r.id AS result_id,r.score,r.note,r.updated_at "
            "FROM enrollments e JOIN students s ON s.id=e.student_id "
            "LEFT JOIN test_results r ON r.test_id=? AND r.student_id=s.id "
            "WHERE e.class_id=? AND e.status='ENROLLED'"
        )
        params: List[Any] = [parsed_id, test["class_id"]]
        if actor["role"] == "STUDENT":
            rows_sql += " AND s.user_id=?"
            params.append(actor["id"])
        rows_sql += " ORDER BY s.full_name,s.id"
        return {"test": row_dict(test) or {}, "results": rows_dict(self.db.execute(rows_sql, params).fetchall())}

    def homework(
        self,
        user: sqlite3.Row,
        class_code: str = "",
        status: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        sql = "SELECT h.id,h.title,h.description,h.due_date,h.status,c.code AS class_code,u.full_name AS created_by_name FROM homework h JOIN classes c ON c.id=h.class_id LEFT JOIN users u ON u.id=h.created_by"
        filters: List[str] = []
        params: List[Any] = []
        if user["role"] == "TEACHER":
            filters.append(self._teacher_class_filter_sql("c"))
            params.extend(self._teacher_filter_params(int(user["id"]), include_class_teacher=True))
        elif user["role"] == "STUDENT":
            filters.append("EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id WHERE e.class_id=h.class_id AND e.status='ENROLLED' AND s.user_id=?)")
            params.append(user["id"])
        if class_code:
            filters.append("c.code LIKE ?")
            params.append("%" + clean_text(class_code, 80) + "%")
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"DRAFT", "OPEN", "CLOSED"}:
                raise AppError(400, "VALIDATION_ERROR", "homework status is invalid")
            filters.append("h.status=?")
            params.append(status)
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("h.due_date>=?")
            params.append(start)
        if end:
            filters.append("h.due_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY h.due_date DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def _homework_session_for_actor(self, actor: sqlite3.Row, session_id: Any) -> sqlite3.Row:
        parsed_id = self._integer(session_id, "session_id", minimum=1)
        session = self.db.execute(
            "SELECT t.id,t.class_id,t.session_number,t.session_date,t.start_time,t.end_time,t.status,"
            "t.teacher_id,c.teacher_id AS class_teacher_id,c.course_id,c.code AS class_code,co.name AS course_name "
            "FROM timetable_sessions t JOIN classes c ON c.id=t.class_id "
            "JOIN courses co ON co.id=c.course_id WHERE t.id=?",
            (parsed_id,),
        ).fetchone()
        if session is None:
            raise AppError(404, "HOMEWORK_SESSION_NOT_FOUND", "Không tìm thấy buổi học")
        if actor["role"] == "TEACHER":
            assigned = self.db.execute(
                "SELECT 1 FROM timetable_sessions t JOIN classes c ON c.id=t.class_id "
                "WHERE t.id=? AND (" + self._teacher_session_filter_sql("t") + " OR "
                "(t.teacher_id IS NULL AND c.teacher_id=? AND " + self._teacher_branch_match_sql("c.id") + "))",
                (parsed_id, *self._teacher_filter_params(int(actor["id"])), int(actor["id"]),
                 int(actor["id"]), int(actor["id"])),
            ).fetchone()
            if assigned is None:
                raise AppError(403, "FORBIDDEN", "giáo viên không được phân công buổi học này")
        elif actor["role"] == "STUDENT":
            enrolled = self.db.execute(
                "SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=? AND e.status IN ('ENROLLED','COMPLETED') AND s.user_id=?",
                (session["class_id"], actor["id"]),
            ).fetchone()
            if enrolled is None:
                raise AppError(404, "HOMEWORK_SESSION_NOT_FOUND", "Không tìm thấy buổi học")
        else:
            self.require_entity_scope(actor, "class", session["class_id"])
        return session

    def homework_sessions(self, actor: sqlite3.Row, class_id: Any) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        parsed_class_id = self._integer(class_id, "class_id", minimum=1)
        classroom = self.db.execute("SELECT id,teacher_id,course_id FROM classes WHERE id=?", (parsed_class_id,)).fetchone()
        if classroom is None:
            raise AppError(404, "CLASS_NOT_FOUND", "class not found")
        params: List[Any] = [parsed_class_id]
        filters = ["t.class_id=?"]
        if actor["role"] == "TEACHER":
            filters.append("(" + self._teacher_session_filter_sql("t") + " OR (t.teacher_id IS NULL AND c.teacher_id=? AND " + self._teacher_branch_match_sql("c.id") + "))")
            params.extend((*self._teacher_filter_params(int(actor["id"])), int(actor["id"]),
                           int(actor["id"]), int(actor["id"])))
        elif actor["role"] == "STUDENT":
            filters.append(
                "EXISTS (SELECT 1 FROM enrollments e JOIN students s ON s.id=e.student_id "
                "WHERE e.class_id=t.class_id AND e.status IN ('ENROLLED','COMPLETED') AND s.user_id=?)"
            )
            params.append(actor["id"])
        else:
            self.require_entity_scope(actor, "class", parsed_class_id)
        rows = self.db.execute(
            "SELECT t.id,t.class_id,t.session_number,t.session_date,t.start_time,t.end_time,t.status,"
            "c.code AS class_code,co.name AS course_name,COALESCE(p.homework,'') AS homework_content "
            "FROM timetable_sessions t JOIN classes c ON c.id=t.class_id "
            "JOIN courses co ON co.id=c.course_id "
            "LEFT JOIN course_lecture_plans p ON p.id=(SELECT p2.id FROM course_lecture_plans p2 "
            "WHERE p2.course_id=c.course_id AND p2.session_number=t.session_number "
            "ORDER BY p2.updated_at DESC,p2.id DESC LIMIT 1) "
            "WHERE " + " AND ".join(filters) + " ORDER BY t.session_date DESC,t.start_time DESC,t.id DESC LIMIT 1000",
            params,
        ).fetchall()
        plans = rows_dict(rows)
        for plan in plans:
            plan["homework_content"] = sanitize_rich_text(plan.get("homework_content") or "", allow_inline_images=True)
        return plans

    def homework_submission_rows(
        self, actor: sqlite3.Row, session_id: Any, student_status: str = "", submission_status: str = "", query: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        session = self._homework_session_for_actor(actor, session_id)
        student_status = clean_text(student_status, 16).upper()
        submission_status = clean_text(submission_status, 16).upper()
        if student_status and student_status not in {"ALL", "ENROLLED", "COMPLETED"}:
            raise AppError(400, "VALIDATION_ERROR", "student_status is invalid")
        if submission_status and submission_status not in {"ALL", "SUBMITTED", "MISSING"}:
            raise AppError(400, "VALIDATION_ERROR", "submission_status is invalid")
        query = clean_text(query, 160).strip()
        sql = (
            "SELECT s.id AS student_id,s.student_code,s.full_name,e.status AS student_status,"
            "hs.id AS submission_id,COALESCE(hs.answer,'') AS answer,hs.submitted_at,"
            "CASE WHEN ?='STUDENT' AND hs.submitted_at IS NULL THEN NULL ELSE hs.score END AS score,"
            "hs.attachment_name,hs.attachment_type,COALESCE(hc.comment_count,0) AS comment_count,"
            "COALESCE(p.homework,'') AS homework_content "
            "FROM enrollments e JOIN students s ON s.id=e.student_id "
            "LEFT JOIN homework_submissions hs ON hs.session_id=? AND hs.student_id=s.id "
            "LEFT JOIN (SELECT session_id,student_id,COUNT(*) AS comment_count FROM homework_comments "
            "WHERE session_id=? GROUP BY session_id,student_id) hc ON hc.student_id=s.id "
            "LEFT JOIN course_lecture_plans p ON p.id=(SELECT p2.id FROM course_lecture_plans p2 "
            "WHERE p2.course_id=? AND p2.session_number=? ORDER BY p2.updated_at DESC,p2.id DESC LIMIT 1) "
            "WHERE e.class_id=? AND e.status IN ('ENROLLED','COMPLETED')"
        )
        params: List[Any] = [actor["role"], session["id"], session["id"], session["course_id"], session["session_number"], session["class_id"]]
        if actor["role"] == "STUDENT":
            sql += " AND s.user_id=?"
            params.append(actor["id"])
        elif student_status in {"ENROLLED", "COMPLETED"}:
            sql += " AND e.status=?"
            params.append(student_status)
        if query:
            sql += " AND (s.full_name LIKE ? OR s.student_code LIKE ?)"
            params.extend((f"%{query}%", f"%{query}%"))
        if submission_status == "SUBMITTED":
            sql += " AND hs.submitted_at IS NOT NULL"
        elif submission_status == "MISSING":
            sql += " AND hs.submitted_at IS NULL"
        sql += " ORDER BY s.full_name,s.id"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def submit_homework(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "STUDENT")
        session = self._homework_session_for_actor(actor, payload.get("session_id"))
        if session["status"] == "CANCELLED":
            raise AppError(409, "HOMEWORK_SESSION_CANCELLED", "Không thể nộp bài cho buổi học đã hủy")
        student = self.db.execute("SELECT id FROM students WHERE user_id=?", (actor["id"],)).fetchone()
        if student is None:
            raise AppError(403, "FORBIDDEN", "tài khoản chưa được liên kết với học viên")
        self._enrolled_student(session["class_id"], student["id"])
        current = self.db.execute(
            "SELECT * FROM homework_submissions WHERE session_id=? AND student_id=?",
            (session["id"], student["id"]),
        ).fetchone()
        answer = self._course_lecture_text(payload.get("answer", ""), "answer")
        file_name, file_type, file_data = self._course_lecture_attachment_values(payload, current)
        if not answer and file_data is None:
            raise AppError(400, "VALIDATION_ERROR", "Hãy nhập bài làm hoặc đính kèm tệp")
        self.db.execute(
            "INSERT INTO homework_submissions(session_id,student_id,answer,submitted_at,attachment_name,attachment_type,attachment_data) "
            "VALUES(?,?,?,CURRENT_TIMESTAMP,?,?,?) ON CONFLICT(session_id,student_id) DO UPDATE SET "
            "answer=excluded.answer,submitted_at=CURRENT_TIMESTAMP,attachment_name=excluded.attachment_name,"
            "attachment_type=excluded.attachment_type,attachment_data=excluded.attachment_data,updated_at=CURRENT_TIMESTAMP",
            (session["id"], student["id"], answer, file_name, file_type, file_data),
        )
        self.db.commit()
        row = self.db.execute(
            "SELECT id,session_id,student_id,answer,submitted_at,score,attachment_name,attachment_type,updated_at "
            "FROM homework_submissions WHERE session_id=? AND student_id=?",
            (session["id"], student["id"]),
        ).fetchone()
        self.audit(actor["id"], "SUBMIT", "homework_submission", row["id"] if row else None, {"session_id": session["id"]})
        return row_dict(row) or {}

    def score_homework(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        session = self._homework_session_for_actor(actor, payload.get("session_id"))
        student_id = self._integer(payload.get("student_id"), "student_id", minimum=1)
        student = self.db.execute(
            "SELECT id FROM students WHERE id=? AND EXISTS (SELECT 1 FROM enrollments e "
            "WHERE e.student_id=students.id AND e.class_id=? AND e.status IN ('ENROLLED','COMPLETED'))",
            (student_id, session["class_id"]),
        ).fetchone()
        if student is None:
            raise AppError(400, "NOT_ENROLLED", "học viên không thuộc lớp của buổi học này")
        submission = self.db.execute(
            "SELECT id,submitted_at FROM homework_submissions WHERE session_id=? AND student_id=?",
            (session["id"], student_id),
        ).fetchone()
        if submission is None or submission["submitted_at"] is None:
            raise AppError(409, "HOMEWORK_NOT_SUBMITTED", "Chỉ có thể chấm điểm sau khi học viên nộp bài")
        if "score" not in payload:
            raise AppError(400, "VALIDATION_ERROR", "score is required")
        score = None if payload["score"] in (None, "") else self._number(payload["score"], "score", minimum=0)
        self.db.execute(
            "INSERT INTO homework_submissions(session_id,student_id,score) VALUES(?,?,?) "
            "ON CONFLICT(session_id,student_id) DO UPDATE SET score=excluded.score,updated_at=CURRENT_TIMESTAMP",
            (session["id"], student_id, score),
        )
        self.db.commit()
        row = self.db.execute(
            "SELECT id,session_id,student_id,answer,submitted_at,score,attachment_name,attachment_type,updated_at "
            "FROM homework_submissions WHERE session_id=? AND student_id=?",
            (session["id"], student_id),
        ).fetchone()
        self.audit(actor["id"], "SCORE", "homework_submission", row["id"] if row else None, {"session_id": session["id"], "student_id": student_id, "score": score})
        return row_dict(row) or {}

    def homework_comments(self, actor: sqlite3.Row, session_id: Any, student_id: Any) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        session = self._homework_session_for_actor(actor, session_id)
        parsed_student_id = self._integer(student_id, "student_id", minimum=1)
        student = self.db.execute(
            "SELECT id,user_id FROM students WHERE id=? AND EXISTS (SELECT 1 FROM enrollments e "
            "WHERE e.student_id=students.id AND e.class_id=? AND e.status IN ('ENROLLED','COMPLETED'))",
            (parsed_student_id, session["class_id"]),
        ).fetchone()
        if student is None or (actor["role"] == "STUDENT" and student["user_id"] != actor["id"]):
            raise AppError(404, "HOMEWORK_STUDENT_NOT_FOUND", "Không tìm thấy học viên trong buổi học")
        rows = self.db.execute(
            "SELECT id,author_name,body,created_at FROM homework_comments "
            "WHERE session_id=? AND student_id=? ORDER BY id",
            (session["id"], parsed_student_id),
        ).fetchall()
        return rows_dict(rows)

    def add_homework_comment(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT")
        session = self._homework_session_for_actor(actor, payload.get("session_id"))
        student_id = self._integer(payload.get("student_id"), "student_id", minimum=1)
        student = self.db.execute(
            "SELECT id,user_id FROM students WHERE id=? AND EXISTS (SELECT 1 FROM enrollments e "
            "WHERE e.student_id=students.id AND e.class_id=? AND e.status IN ('ENROLLED','COMPLETED'))",
            (student_id, session["class_id"]),
        ).fetchone()
        if student is None or (actor["role"] == "STUDENT" and student["user_id"] != actor["id"]):
            raise AppError(404, "HOMEWORK_STUDENT_NOT_FOUND", "Không tìm thấy học viên trong buổi học")
        body = clean_text(payload.get("body", ""), 2000)
        if not body:
            raise AppError(400, "VALIDATION_ERROR", "Nội dung bình luận không được để trống")
        author = self.db.execute("SELECT full_name FROM users WHERE id=?", (actor["id"],)).fetchone()
        cur = self.db.execute(
            "INSERT INTO homework_comments(session_id,student_id,author_id,author_name,body) VALUES(?,?,?,?,?)",
            (session["id"], student_id, actor["id"], str(author["full_name"] if author else "Người dùng"), body),
        )
        self.db.commit()
        row = self.db.execute("SELECT id,author_name,body,created_at FROM homework_comments WHERE id=?", (cur.lastrowid,)).fetchone()
        self.audit(actor["id"], "COMMENT", "homework_submission", cur.lastrowid, {"session_id": session["id"], "student_id": student_id})
        return row_dict(row) or {}

    def homework_submission_file(self, actor: sqlite3.Row, submission_id: Any) -> Dict[str, str]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "STUDENT", "BRANCH_MANAGER")
        parsed_id = self._integer(submission_id, "submission_id", minimum=1)
        row = self.db.execute(
            "SELECT h.id,h.session_id,h.student_id,h.attachment_name,h.attachment_type,h.attachment_data "
            "FROM homework_submissions h WHERE h.id=?",
            (parsed_id,),
        ).fetchone()
        if row is None or row["attachment_data"] is None:
            raise AppError(404, "HOMEWORK_ATTACHMENT_NOT_FOUND", "Không tìm thấy tệp bài làm")
        session = self._homework_session_for_actor(actor, row["session_id"])
        if actor["role"] == "STUDENT":
            owner = self.db.execute("SELECT user_id FROM students WHERE id=?", (row["student_id"],)).fetchone()
            if owner is None or owner["user_id"] != actor["id"]:
                raise AppError(404, "HOMEWORK_ATTACHMENT_NOT_FOUND", "Không tìm thấy tệp bài làm")
        return {
            "file_name": str(row["attachment_name"]),
            "file_type": str(row["attachment_type"]),
            "file_base64": base64.b64encode(bytes(row["attachment_data"])).decode("ascii"),
        }

    def trial_registrations(
        self,
        actor: sqlite3.Row,
        status: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = "SELECT * FROM trial_registrations"
        filters: List[str] = []
        params: List[Any] = []
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"NEW", "CONFIRMED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "trial status is invalid")
            filters.append("status=?")
            params.append(status)
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("trial_date>=?")
            params.append(start)
        if end:
            filters.append("trial_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY trial_date DESC,id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def enrollment_confirmations(
        self,
        actor: sqlite3.Row,
        status: str = "",
        class_code: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        # The current reference contract exposes status/class filters only for
        # this surface. Reject date filters instead of silently ignoring them.
        if date_from or date_to:
            raise AppError(400, "VALIDATION_ERROR", "date filters are not supported for enrollment confirmations")
        sql = "SELECT e.id,e.contract_code,e.status,e.confirmed_at,e.confirmed_by,s.student_code,s.full_name,c.code AS class_code,co.name AS course_name FROM enrollment_confirmations e JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=e.class_id JOIN courses co ON co.id=c.course_id"
        filters: List[str] = []
        params: List[Any] = []
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"PENDING", "APPROVED", "REJECTED"}:
                raise AppError(400, "VALIDATION_ERROR", "confirmation status is invalid")
            filters.append("e.status=?")
            params.append(status)
        if class_code:
            filters.append("c.code LIKE ?")
            params.append("%" + clean_text(class_code, 80) + "%")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY e.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def enrollment_confirmation(self, actor: sqlite3.Row, confirmation_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(confirmation_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "confirmation id must be numeric") from exc
        row = self.db.execute(
            "SELECT e.*,s.student_code,s.full_name,s.email,s.phone,c.code AS class_code,"
            "co.code AS course_code,co.name AS course_name,u.full_name AS confirmed_by_name "
            "FROM enrollment_confirmations e JOIN students s ON s.id=e.student_id "
            "JOIN classes c ON c.id=e.class_id JOIN courses co ON co.id=c.course_id "
            "LEFT JOIN users u ON u.id=e.confirmed_by WHERE e.id=?", (parsed_id,)
        ).fetchone()
        if row is None:
            raise AppError(404, "CONFIRMATION_NOT_FOUND", "enrollment confirmation not found")
        return row_dict(row) or {}

    def customer_tests(
        self,
        actor: sqlite3.Row,
        query: str = "",
        status: str = "",
        sales_owner: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = "SELECT * FROM customer_tests"
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(customer_name LIKE ? OR parent_name LIKE ? OR sales_owner LIKE ? OR note LIKE ?)")
            params.extend([needle] * 4)
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"BOOKED", "SCORED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "customer test status is invalid")
            filters.append("status=?")
            params.append(status)
        if sales_owner:
            filters.append("sales_owner LIKE ?")
            params.append("%" + clean_text(sales_owner, 120) + "%")
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("test_date>=?")
            params.append(start)
        if end:
            filters.append("test_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY test_date DESC,id DESC"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        for row in rows:
            row["appointment_time"] = row.get("created_at") or ""
            row["activity_label"] = {
                "BOOKED": "Đã đặt lịch",
                "SCORED": "Đã chấm điểm",
                "CANCELLED": "Đã hủy",
            }.get(str(row.get("status") or "").upper(), "—")
        return rows

    def pending_enrollments(
        self,
        actor: sqlite3.Row,
        status: str = "",
        course: str = "",
        preferred_day: str = "",
        date_from: str = "",
        date_to: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        # No date field/filter is part of the observed pending-enrollment
        # contract. Fail closed rather than returning an unfiltered result.
        if date_from or date_to:
            raise AppError(400, "VALIDATION_ERROR", "date filters are not supported for pending enrollments")
        sql = "SELECT p.*,c.code AS course_code,c.name AS course_name FROM pending_enrollments p LEFT JOIN courses c ON c.id=p.course_id"
        filters: List[str] = []
        params: List[Any] = []
        if status:
            status = clean_text(status, 16).upper()
            if status not in {"WAITING", "ASSIGNED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "pending enrollment status is invalid")
            filters.append("p.status=?")
            params.append(status)
        if course:
            needle = "%" + clean_text(course, 120) + "%"
            filters.append("(c.code LIKE ? OR c.name LIKE ?)")
            params.extend([needle, needle])
        if preferred_day:
            filters.append("p.preferred_day LIKE ?")
            params.append("%" + clean_text(preferred_day, 80) + "%")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY p.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def crm_filter_options(self, actor: sqlite3.Row) -> Dict[str, List[Dict[str, Any]]]:
        """Return the small, non-PII catalogs needed by CRM class filters."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        visible_class_ids = self.scoped_entity_ids(actor, "class")
        class_sql = (
            "SELECT c.id,c.code,c.name,c.course_id FROM classes c "
            "JOIN courses co ON co.id=c.course_id "
            "WHERE c.status<>'CANCELLED' AND co.active=1"
        )
        class_params: List[Any] = []
        if visible_class_ids is not None:
            if not visible_class_ids:
                class_sql += " AND 1=0"
            else:
                marks = ",".join("?" for _ in visible_class_ids)
                class_sql += f" AND c.id IN ({marks})"
                class_params.extend(sorted(visible_class_ids))
        class_sql += " ORDER BY c.name COLLATE NOCASE,c.code COLLATE NOCASE,c.id"
        classes = rows_dict(self.db.execute(class_sql, class_params).fetchall())
        courses = rows_dict(self.db.execute(
            "SELECT id,code,name FROM courses WHERE active=1 ORDER BY name COLLATE NOCASE,code COLLATE NOCASE,id"
        ).fetchall())

        sessions: List[Dict[str, Any]] = []
        class_ids = [int(row["id"]) for row in classes]
        if class_ids:
            marks = ",".join("?" for _ in class_ids)
            session_rows = self.db.execute(
                "SELECT DISTINCT session_date,start_time,end_time FROM timetable_sessions "
                f"WHERE status<>'CANCELLED' AND class_id IN ({marks}) "
                "ORDER BY session_date,start_time,end_time",
                class_ids,
            ).fetchall()
            weekday_labels = {
                1: "Thứ 2", 2: "Thứ 3", 3: "Thứ 4", 4: "Thứ 5",
                5: "Thứ 6", 6: "Thứ 7", 7: "Chủ nhật",
            }
            seen_sessions: set[tuple[int, str, str]] = set()
            for row in session_rows:
                try:
                    weekday = dt.date.fromisoformat(str(row["session_date"])).isoweekday()
                except (TypeError, ValueError):
                    continue
                start_time = clean_text(row["start_time"], 8)
                end_time = clean_text(row["end_time"], 8)
                key = (weekday, start_time, end_time)
                if key in seen_sessions:
                    continue
                seen_sessions.add(key)
                label = f"{weekday_labels[weekday]} {start_time} - {end_time}"
                sessions.append({
                    "weekday": str(weekday), "start_time": start_time,
                    "end_time": end_time, "label": label,
                })
        return {"classes": classes, "courses": courses, "sessions": sessions}

    # Finance, survey and call-center contracts below are local rebuild
    # surfaces derived from the authenticated reference inventory.  The
    # reference private API/permission semantics remain UNKNOWN, so these
    # methods expose only the explicit fields in our evidence-derived schema.
    def finance_bills(
        self,
        actor: sqlite3.Row,
        query: str = "",
        confirmation_status: str = "",
        center: str = "",
        branch: str = "",
        employee: str = "",
        date_from: str = "",
        date_to: str = "",
        creator: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = (
            "SELECT f.*,u.full_name AS created_by_name, "
            "COALESCE((SELECT SUM(line.amount) FROM finance_bill_lines line "
            "WHERE line.bill_id=f.id AND line.inventory_item_id IS NOT NULL),0) AS item_amount "
            "FROM finance_bills f LEFT JOIN users u ON u.id=f.created_by"
        )
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            # ``users`` also owns a ``note`` column. Qualify the bill-side
            # field so no-match/search requests cannot fail with SQLite's
            # ambiguous-column error after the creator join is present.
            filters.append("(f.invoice_code LIKE ? OR f.contract_code LIKE ? OR f.class_code LIKE ? OR f.subject LIKE ? OR f.customer_name LIKE ? OR f.sales_owner LIKE ? OR f.note LIKE ?)")
            params.extend([needle] * 7)
        if confirmation_status:
            status = clean_text(confirmation_status, 16).upper()
            if status not in {"PENDING", "CONFIRMED", "REJECTED"}:
                raise AppError(400, "VALIDATION_ERROR", "confirmation_status is invalid")
            filters.append("confirmation_status=?")
            params.append(status)
        if creator:
            filters.append("u.full_name LIKE ?")
            params.append("%" + clean_text(creator, 120) + "%")
        for field, value in (("center", center), ("branch", branch), ("employee", employee)):
            if value:
                filters.append(f"{field} LIKE ?")
                params.append("%" + clean_text(value, 120) + "%")
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("invoice_date>=?")
            params.append(start)
        if end:
            filters.append("invoice_date<=?")
            params.append(end)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY COALESCE(invoice_date, f.created_at) DESC, f.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def _finance_bill(self, actor: sqlite3.Row, bill_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(bill_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "finance bill id must be numeric") from exc
        row = self.db.execute("SELECT * FROM finance_bills WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "FINANCE_BILL_NOT_FOUND", "finance bill not found")
        return row

    def finance_bill_detail(self, actor: sqlite3.Row, bill_id: Any) -> Dict[str, Any]:
        bill = dict(self._finance_bill(actor, bill_id))
        bill["lines"] = rows_dict(self.db.execute(
            "SELECT line.catalog_item_id,line.course_id,line.inventory_item_id,line.class_id,"
            "class.code AS class_code,class.name AS class_name,line.description,line.quantity,"
            "line.unit_price,line.discount,line.amount "
            "FROM finance_bill_lines line LEFT JOIN classes class ON class.id=line.class_id "
            "WHERE line.bill_id=? ORDER BY line.position", (bill["id"],)
        ).fetchall())
        bill["due_dates"] = rows_dict(self.db.execute(
            "SELECT due_date,amount,note FROM finance_bill_due_dates WHERE bill_id=? ORDER BY position", (bill["id"],)
        ).fetchall())
        bill["payments"] = rows_dict(self.db.execute(
            "SELECT method,amount FROM finance_bill_payments WHERE bill_id=? ORDER BY id", (bill["id"],)
        ).fetchall())
        bill["customer_contact"] = self._finance_bill_customer_contact(actor, bill)
        return bill

    def _finance_bill_customer_contact(self, actor: sqlite3.Row, bill: Mapping[str, Any]) -> Dict[str, Any]:
        """Project only the linked customer's contact fields for the invoice print view."""
        contact: Dict[str, Any] = {"phone": "", "email": "", "parents": []}
        customer_type = str(bill.get("customer_type") or "").upper()
        try:
            customer_id = int(bill.get("customer_id"))
        except (TypeError, ValueError):
            return contact
        if customer_id < 1:
            return contact

        if customer_type == "STUDENT":
            row = self.db.execute(
                "SELECT phone,email,parent1_name,parent1_phone,parent1_email,"
                "parent2_name,parent2_phone,parent2_email FROM students WHERE id=?", (customer_id,)
            ).fetchone()
            if row is None:
                return contact
            self.require_entity_scope(actor, "student", customer_id)
            contact["phone"] = row["phone"] or ""
            contact["email"] = row["email"] or ""
            parent_fields = (
                ("parent1_name", "parent1_phone", "parent1_email"),
                ("parent2_name", "parent2_phone", "parent2_email"),
            )
        elif customer_type == "LEAD":
            row = self.db.execute(
                "SELECT phone,email,parent_name,parent_phone,parent_email FROM potential_customers "
                "WHERE id=? AND deleted_at IS NULL", (customer_id,)
            ).fetchone()
            if row is None:
                return contact
            self.require_entity_scope(actor, "potential_customer", customer_id)
            contact["phone"] = row["phone"] or ""
            contact["email"] = row["email"] or ""
            parent_fields = (("parent_name", "parent_phone", "parent_email"),)
        else:
            return contact

        for name_field, phone_field, email_field in parent_fields:
            parent = {
                "name": row[name_field] or "",
                "phone": row[phone_field] or "",
                "email": row[email_field] or "",
            }
            if any(parent.values()):
                contact["parents"].append(parent)
        return contact

    def finance_bill_classes(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        return self.classes(actor)

    @staticmethod
    def _bill_vnd(value: Any, field: str, *, positive: bool = False) -> int:
        try:
            amount = Decimal(str(value))
        except (InvalidOperation, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an integer VND amount") from exc
        if not amount.is_finite() or amount != amount.to_integral_value() or amount < (1 if positive else 0) or amount > 10**12:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an integer VND amount")
        return int(amount)

    def _finance_bill_sections(
        self, actor: sqlite3.Row, payload: Dict[str, Any], *, existing_bill_id: Optional[int] = None
    ) -> Dict[str, Any]:
        customer_type = clean_text(payload.get("customer_type"), 16).upper()
        try:
            customer_id = int(payload.get("customer_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "customer_id is required") from exc
        if customer_id < 1 or customer_type not in {"STUDENT", "LEAD"}:
            raise AppError(400, "VALIDATION_ERROR", "customer_type and customer_id are required")
        if customer_type == "STUDENT":
            customer = self.student_detail(actor, customer_id)
        else:
            customer = dict(self._potential_customer(actor, customer_id))
        raw_lines = payload.get("lines")
        raw_payments = payload.get("payments")
        raw_due_dates = payload.get("due_dates", [])
        if not isinstance(raw_lines, list) or not 1 <= len(raw_lines) <= 100:
            raise AppError(400, "VALIDATION_ERROR", "invoice requires 1 to 100 lines")
        if not isinstance(raw_payments, list) or len(raw_payments) > 6 or not isinstance(raw_due_dates, list) or len(raw_due_dates) > 100:
            raise AppError(400, "VALIDATION_ERROR", "invalid invoice payments or due dates")
        existing_sources = {"catalog": set(), "course": set(), "inventory": set()}
        if existing_bill_id is not None:
            for row in self.db.execute(
                "SELECT catalog_item_id,course_id,inventory_item_id FROM finance_bill_lines WHERE bill_id=?", (existing_bill_id,)
            ).fetchall():
                if row["catalog_item_id"] is not None:
                    existing_sources["catalog"].add(int(row["catalog_item_id"]))
                if row["course_id"] is not None:
                    existing_sources["course"].add(int(row["course_id"]))
                if row["inventory_item_id"] is not None:
                    existing_sources["inventory"].add(int(row["inventory_item_id"]))
        lines: List[Tuple[Any, ...]] = []
        needs_class_lookup = any(isinstance(line, dict) and line.get("class_id") not in (None, "") for line in raw_lines)
        allowed_classes = {
            int(row["id"]): row for row in self.classes(actor)
        } if needs_class_lookup else {}
        class_codes: List[str] = []
        for position, line in enumerate(raw_lines):
            if not isinstance(line, dict):
                raise AppError(400, "VALIDATION_ERROR", "invalid invoice line")
            description = clean_text(line.get("description"), 240)
            quantity = self._bill_vnd(line.get("quantity"), "quantity", positive=True)
            unit_price = self._bill_vnd(line.get("unit_price"), "unit_price")
            discount = self._bill_vnd(line.get("discount", 0), "discount")
            amount = quantity * unit_price - discount
            if not description or amount < 0 or amount > 10**12:
                raise AppError(400, "VALIDATION_ERROR", "invalid invoice line amount or description")
            item_id = line.get("catalog_item_id")
            course_id = line.get("course_id")
            inventory_item_id = line.get("inventory_item_id")
            class_raw = line.get("class_id")
            item_id = None if item_id in (None, "") else item_id
            course_id = None if course_id in (None, "") else course_id
            inventory_item_id = None if inventory_item_id in (None, "") else inventory_item_id
            class_id = None if class_raw in (None, "") else class_raw
            # Older clients represented an unmapped course as COURSE:<id> in
            # catalog_item_id. Accept that shape while persisting an explicit FK.
            if isinstance(item_id, str) and item_id.startswith("COURSE:") and course_id is None:
                course_id = item_id.partition(":")[2]
                if not course_id:
                    raise AppError(400, "VALIDATION_ERROR", "course_id is required for a COURSE source")
                item_id = None
            source_count = sum(value not in (None, "") for value in (item_id, course_id, inventory_item_id))
            if source_count > 1:
                raise AppError(400, "VALIDATION_ERROR", "invoice line can reference only one catalog, course, or inventory item")
            catalog_course_id = None
            if item_id is not None:
                try:
                    item_id = int(item_id)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "catalog_item_id must be numeric") from exc
                catalog_item = self.db.execute("SELECT course_id,status FROM finance_catalog_items WHERE id=?", (item_id,)).fetchone()
                if catalog_item is None or (catalog_item["status"] != "ACTIVE" and item_id not in existing_sources["catalog"]):
                    raise AppError(404, "CATALOG_ITEM_NOT_FOUND", "catalog item not found")
                catalog_course_id = int(catalog_item["course_id"]) if catalog_item["course_id"] is not None else None
            if course_id is not None:
                try:
                    course_id = int(course_id)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
                active_course = self.db.execute(
                    "SELECT 1 FROM courses WHERE id=? AND active=1", (course_id,)
                ).fetchone()
                if course_id < 1 or (active_course is None and course_id not in existing_sources["course"]):
                    raise AppError(404, "COURSE_NOT_FOUND", "active course not found")
            if inventory_item_id is not None:
                try:
                    inventory_item_id = int(inventory_item_id)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "inventory_item_id must be numeric") from exc
                active_item = self.db.execute(
                    "SELECT 1 FROM finance_items WHERE id=? AND status='Hoạt động'", (inventory_item_id,)
                ).fetchone()
                if inventory_item_id < 1 or (active_item is None and inventory_item_id not in existing_sources["inventory"]):
                    raise AppError(404, "FINANCE_ITEM_NOT_FOUND", "active inventory item not found")
            class_record = None
            if class_id is not None:
                try:
                    class_id = int(class_id)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "class_id must be numeric") from exc
                class_record = allowed_classes.get(class_id)
                if class_id < 1 or class_record is None:
                    raise AppError(404, "CLASS_NOT_FOUND", "class not found")
                line_course_id = course_id or catalog_course_id
                if line_course_id is not None and int(class_record["course_id"]) != int(line_course_id):
                    raise AppError(400, "VALIDATION_ERROR", "class must belong to the selected course")
                class_code = clean_text(class_record["code"], 64)
                if class_code and class_code not in class_codes:
                    class_codes.append(class_code)
            lines.append((item_id, course_id, inventory_item_id, description, quantity, unit_price, discount, amount, position, class_id))
        total = sum(line[7] for line in lines)
        if total > 10**12:
            raise AppError(400, "VALIDATION_ERROR", "invoice total exceeds the allowed amount")
        payments: List[Tuple[str, int]] = []
        allowed_methods = {"wallet", "cash", "bank_transfer", "vnpay", "card", "installment"}
        for payment in raw_payments:
            if not isinstance(payment, dict):
                raise AppError(400, "VALIDATION_ERROR", "invalid invoice payment")
            method = clean_text(payment.get("method"), 32)
            amount = self._bill_vnd(payment.get("amount"), "payment amount", positive=True)
            if method not in allowed_methods or any(existing[0] == method for existing in payments):
                raise AppError(400, "VALIDATION_ERROR", "payment method is invalid or duplicated")
            payments.append((method, amount))
        paid = sum(amount for _, amount in payments)
        if paid > total:
            raise AppError(400, "VALIDATION_ERROR", "payments exceed invoice total")
        due_dates: List[Tuple[str, int, str, int]] = []
        for position, due in enumerate(raw_due_dates):
            if not isinstance(due, dict):
                raise AppError(400, "VALIDATION_ERROR", "invalid due date")
            due_date = self._date(due.get("due_date"), "due_date")
            amount = self._bill_vnd(due.get("amount"), "due amount", positive=True)
            due_dates.append((due_date, amount, clean_text(due.get("note", ""), 500), position))
        if sum(due[1] for due in due_dates) > total - paid:
            raise AppError(400, "VALIDATION_ERROR", "Tổng lịch hẹn đóng tiền không được vượt quá công nợ còn lại.")
        return {
            "customer_type": customer_type, "customer_id": customer_id, "customer_name": customer["full_name"],
            "lines": lines, "payments": payments, "due_dates": due_dates,
            "total_amount": total, "payment_amount": paid,
            "payment_method": payments[0][0] if len(payments) == 1 else ("MIXED" if payments else ""),
            "class_code": ", ".join(class_codes),
            "class_selection_present": bool(class_codes) or payload.get("class_selection_touched") is True,
        }

    def _replace_finance_bill_sections(self, bill_id: int, sections: Dict[str, Any]) -> None:
        for table in ("finance_bill_lines", "finance_bill_due_dates", "finance_bill_payments"):
            self.db.execute(f"DELETE FROM {table} WHERE bill_id=?", (bill_id,))
        self.db.executemany(
            "INSERT INTO finance_bill_lines(bill_id,catalog_item_id,course_id,inventory_item_id,description,quantity,unit_price,discount,amount,position,class_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            [(bill_id, *line) for line in sections["lines"]],
        )
        self.db.executemany(
            "INSERT INTO finance_bill_due_dates(bill_id,due_date,amount,note,position) VALUES(?,?,?,?,?)",
            [(bill_id, *due) for due in sections["due_dates"]],
        )
        self.db.executemany(
            "INSERT INTO finance_bill_payments(bill_id,method,amount) VALUES(?,?,?)",
            [(bill_id, *payment) for payment in sections["payments"]],
        )

    def add_finance_bill(
        self, actor: sqlite3.Row, payload: Dict[str, Any], *, _commit: bool = True
    ) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        groups = set(staff_permission_groups(actor)) if actor["role"] == "STAFF" else set()
        is_sale_preparer = "Nhân viên sale" in groups and "Quản lý tài chính" not in groups
        if actor["role"] == "STAFF" and not ({"Nhân viên sale", "Quản lý tài chính"} & groups):
            raise AppError(403, "FORBIDDEN", "finance permission group is required")
        if "lines" not in payload and any(key in payload for key in ("payments", "due_dates", "customer_type", "customer_id")):
            raise AppError(400, "VALIDATION_ERROR", "invoice sections require lines")
        invoice_code = clean_text(payload.get("invoice_code"), 64).upper()
        if not invoice_code:
            raise AppError(400, "VALIDATION_ERROR", "invoice_code is required")
        status = clean_text(payload.get("confirmation_status") or "PENDING", 16).upper()
        if status not in {"PENDING", "CONFIRMED", "REJECTED"}:
            raise AppError(400, "VALIDATION_ERROR", "confirmation_status is invalid")
        if status != "PENDING":
            raise AppError(400, "INVOICE_CONFIRMATION_REQUIRED", "New invoices must be saved as pending and confirmed through the approval action")
        sections = self._finance_bill_sections(actor, payload) if "lines" in payload else None
        amount = sections["payment_amount"] if sections else self._number(payload.get("payment_amount"), "payment_amount", minimum=0)
        if is_sale_preparer and (
            status != "PENDING" or amount != 0 or clean_text(payload.get("payment_method"), 80)
            or (sections is not None and sections["payments"])
        ):
            raise AppError(403, "FORBIDDEN", "Sale chỉ được lập hóa đơn chờ chưa thu; Finance hoặc Admin ghi nhận khoản thu, Finance/Admin hoặc Giám đốc trung tâm duyệt hóa đơn")
        invoice_date = self._optional_date(payload.get("invoice_date"), "invoice_date")
        try:
            cur = self.db.execute(
                "INSERT INTO finance_bills(invoice_code,contract_code,class_code,subject,customer_name,payment_amount,sales_owner,created_by,center,branch,employee,confirmation_status,payment_method,note,invoice_date,customer_type,customer_id,total_amount) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (invoice_code, clean_text(payload.get("contract_code", ""), 64),
                 sections["class_code"] if sections and sections["class_selection_present"] else clean_text(payload.get("class_code", ""), 64),
                 clean_text(payload.get("subject", ""), 240), sections["customer_name"] if sections else clean_text(payload.get("customer_name", ""), 160), amount,
                 clean_text(payload.get("sales_owner", ""), 120), actor["id"], clean_text(payload.get("center", ""), 120),
                 clean_text(payload.get("branch", ""), 120), clean_text(payload.get("employee", ""), 120), status,
                 sections["payment_method"] if sections else clean_text(payload.get("payment_method", ""), 80),
                 clean_text(payload.get("note", ""), 1000), invoice_date,
                 sections["customer_type"] if sections else None, sections["customer_id"] if sections else None,
                 sections["total_amount"] if sections else None),
            )
            if sections:
                self._replace_finance_bill_sections(cur.lastrowid, sections)
            if _commit:
                self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_BILL", "invoice_code must be unique") from exc
        except Exception:
            self.db.rollback()
            raise
        self.audit(
            actor["id"], "CREATE", "finance_bill", cur.lastrowid,
            {"invoice_code": invoice_code, "confirmation_status": status}, commit=_commit,
        )
        return self.finance_bill_detail(actor, cur.lastrowid)

    def update_finance_bill(self, actor: sqlite3.Row, bill_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        current = self._finance_bill(actor, bill_id)
        if "lines" not in payload and any(key in payload for key in ("payments", "due_dates")):
            raise AppError(400, "VALIDATION_ERROR", "invoice sections require lines")
        version_token, updated_token = check_optimistic_conflict(
            current, payload, required_fields=("invoice_code", "confirmation_status")
        )
        invoice_code = clean_text(payload.get("invoice_code", current["invoice_code"]), 64).upper()
        status = clean_text(payload.get("confirmation_status", current["confirmation_status"]), 16).upper()
        if not invoice_code or status not in {"PENDING", "CONFIRMED", "REJECTED"}:
            raise AppError(400, "VALIDATION_ERROR", "invoice_code and a valid confirmation_status are required")
        if status != current["confirmation_status"]:
            raise AppError(409, "INVOICE_CONFIRMATION_REQUIRED", "Use the explicit invoice approval action to change confirmation status")
        sections = self._finance_bill_sections(actor, payload, existing_bill_id=int(current["id"])) if "lines" in payload else None
        linked_app_registration = self.db.execute(
            "SELECT id,student_id,fee_amount FROM app_registrations "
            "WHERE invoice_id=? AND deleted_at IS NULL", (current["id"],)
        ).fetchone()
        if linked_app_registration and sections and (
            sections["customer_type"] != "STUDENT"
            or int(sections["customer_id"]) != int(linked_app_registration["student_id"])
            or int(sections["total_amount"]) != int(linked_app_registration["fee_amount"] or 0)
        ):
            raise AppError(409, "APP_INVOICE_LINKED", "Hóa đơn phí app phải giữ nguyên học viên và tổng phí đã đăng ký")
        if sections is None and self.db.execute("SELECT 1 FROM finance_bill_lines WHERE bill_id=? LIMIT 1", (current["id"],)).fetchone() is not None:
            if any(key in payload for key in ("payment_amount", "payment_method", "customer_name", "customer_type", "customer_id", "total_amount")):
                raise AppError(400, "VALIDATION_ERROR", "structured invoice requires lines and payments when financial fields change")
        amount = sections["payment_amount"] if sections else self._number(payload.get("payment_amount", current["payment_amount"]), "payment_amount", minimum=0)
        invoice_date = self._optional_date(payload.get("invoice_date", current["invoice_date"]), "invoice_date")
        try:
            class_code = sections["class_code"] if sections and sections["class_selection_present"] else clean_text(current["class_code"], 64)
            params: List[Any] = [invoice_code, clean_text(payload.get("contract_code", current["contract_code"]), 64), class_code,
                 clean_text(payload.get("subject", current["subject"]), 240), sections["customer_name"] if sections else clean_text(payload.get("customer_name", current["customer_name"]), 160), amount,
                 clean_text(payload.get("sales_owner", current["sales_owner"]), 120), clean_text(payload.get("center", current["center"]), 120),
                 clean_text(payload.get("branch", current["branch"]), 120), clean_text(payload.get("employee", current["employee"]), 120), status,
                 sections["payment_method"] if sections else clean_text(payload.get("payment_method", current["payment_method"]), 80),
                 clean_text(payload.get("note", current["note"]), 1000), invoice_date,
                 sections["customer_type"] if sections else current["customer_type"],
                 sections["customer_id"] if sections else current["customer_id"],
                 sections["total_amount"] if sections else current["total_amount"], current["id"]]
            predicate = "id=?"
            if version_token is not None:
                predicate += " AND version=?"; params.append(version_token)
            elif updated_token is not None:
                predicate += " AND updated_at=?"; params.append(updated_token)
            cursor = self.db.execute("UPDATE finance_bills SET invoice_code=?,contract_code=?,class_code=?,subject=?,customer_name=?,payment_amount=?,sales_owner=?,center=?,branch=?,employee=?,confirmation_status=?,payment_method=?,note=?,invoice_date=?,customer_type=?,customer_id=?,total_amount=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate, params)
            if version_token is not None or updated_token is not None:
                if cursor.rowcount != 1:
                    raise concurrency_conflict(self._finance_bill(actor, current["id"]))
            if sections:
                self._replace_finance_bill_sections(current["id"], sections)
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_BILL", "invoice_code must be unique") from exc
        except Exception:
            self.db.rollback()
            raise
        self.audit(actor["id"], "UPDATE", "finance_bill", current["id"], {"invoice_code": invoice_code, "confirmation_status": status})
        return self.finance_bill_detail(actor, current["id"])

    def confirm_finance_bill(self, actor: sqlite3.Row, bill_id: Any) -> Dict[str, Any]:
        """Confirm a bill through the explicit reference-style action.

        The reference exposed a confirmation action, while its private
        mutation contract is unavailable.  Keep this local action narrow and
        idempotent: pending bills become confirmed, already-confirmed bills
        remain confirmed, and rejected bills fail closed.
        """
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính", "Giám đốc trung tâm")
        current = self._finance_bill(actor, bill_id)
        if current["confirmation_status"] == "REJECTED":
            raise AppError(409, "FINANCE_BILL_NOT_CONFIRMABLE", "a rejected bill cannot be confirmed")
        if current["confirmation_status"] != "CONFIRMED":
            self.db.execute(
                "UPDATE finance_bills SET confirmation_status='CONFIRMED',updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (current["id"],),
            )
            self.db.commit()
            self.audit(actor["id"], "CONFIRM", "finance_bill", current["id"], {"confirmation_status": "CONFIRMED"})
        return row_dict(self.db.execute("SELECT * FROM finance_bills WHERE id=?", (current["id"],)).fetchone()) or {}

    @staticmethod
    def _contract_payment_status(total: Any, paid: Any, debt: Any, due_date: Any, *, today: Optional[str] = None) -> str:
        """Keep collection status derived from actual receipts and outstanding debt."""
        total_amount = float(total or 0)
        paid_amount = float(paid or 0)
        debt_amount = float(debt or 0)
        if debt_amount <= 0:
            return "PAID" if total_amount > 0 else "PENDING"
        due = str(due_date or "").strip()
        if due and due < (today or dt.date.today().isoformat()):
            return "OVERDUE"
        return "PARTIAL" if paid_amount > 0 else "PENDING"

    def finance_contracts(
        self,
        actor: sqlite3.Row,
        query: str = "",
        payment_status: str = "",
        contract_status: str = "",
        sales_owner: str = "",
        date_from: str = "",
        date_to: str = "",
        expiry_from: str = "",
        expiry_to: str = "",
        course_id: str = "",
        branch: str = "",
        creator: str = "",
        discount: str = "",
        expired_date_status: str = "",
        status_learning: str = "",
        discount_id: str = "",
    ) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        def selected_values(raw: str, limit: int = 80) -> List[str]:
            values = list(dict.fromkeys(clean_text(part, limit) for part in str(raw).split(",") if part.strip()))
            if len(values) > 20:
                raise AppError(400, "VALIDATION_ERROR", "too many filter values")
            return values

        sql = (
            "SELECT f.*,COALESCE(s.student_code,p.customer_code) AS student_code,COALESCE(s.full_name,p.full_name) AS student_name,COALESCE(s.phone,p.phone) AS student_phone,c.code AS class_code,c.name AS class_name,"
            "co.code AS course_code,co.name AS course_name,ec.status AS enrollment_confirmation_status,u.full_name AS created_by_name "
            "FROM finance_contracts f LEFT JOIN students s ON s.id=f.student_id "
            "LEFT JOIN potential_customers p ON f.customer_type='LEAD' AND p.id=f.account_id "
            "LEFT JOIN classes c ON c.id=f.class_id LEFT JOIN courses co ON co.id=f.course_id "
            "LEFT JOIN enrollment_confirmations ec ON ec.contract_code=f.contract_code "
            "LEFT JOIN users u ON u.id=f.created_by"
        )
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(f.contract_code LIKE ? OR s.student_code LIKE ? OR s.full_name LIKE ? OR p.customer_code LIKE ? OR p.full_name LIKE ? OR f.package_name LIKE ? OR f.note LIKE ?)")
            params.extend([needle] * 7)
        payment_values = [value.upper() for value in selected_values(payment_status, 16)]
        if payment_values:
            if any(value not in {"PENDING", "PARTIAL", "PAID", "OVERDUE"} for value in payment_values):
                raise AppError(400, "VALIDATION_ERROR", "payment_status is invalid")
            today = dt.date.today().isoformat()
            derived_payment_status = (
                "CASE WHEN f.debt_amount<=0 THEN CASE WHEN f.total_amount>0 THEN 'PAID' ELSE 'PENDING' END "
                "WHEN f.payment_due_date IS NOT NULL AND f.payment_due_date<? THEN 'OVERDUE' "
                "WHEN f.paid_amount>0 THEN 'PARTIAL' ELSE 'PENDING' END"
            )
            filters.append(derived_payment_status + " IN (" + ",".join("?" for _ in payment_values) + ")")
            params.extend([today, *payment_values])
        contract_values = [value.upper() for value in selected_values(contract_status, 32)]
        if contract_values:
            if any(value not in {"ACTIVE", "EXPIRED", "CANCELLED", "COMPLETED", "REFUNDED", "TRANSFERRED", "WAITING", "ASSIGNED", "PAUSED", "PENDING_APPROVAL"} for value in contract_values):
                raise AppError(400, "VALIDATION_ERROR", "contract_status is invalid")
            filters.append("f.contract_status IN (" + ",".join("?" for _ in contract_values) + ")"); params.extend(contract_values)
        learning_values = selected_values(status_learning, 2)
        if learning_values:
            if any(value not in {str(i) for i in range(8)} for value in learning_values):
                raise AppError(400, "VALIDATION_ERROR", "status_learning is invalid")
            filters.append("f.status_learning IN (" + ",".join("?" for _ in learning_values) + ")")
            params.extend(int(value) for value in learning_values)
        if sales_owner:
            filters.append("f.sales_owner LIKE ?"); params.append("%" + clean_text(sales_owner, 120) + "%")
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("f.created_date>=?"); params.append(start)
        if end:
            filters.append("f.created_date<=?"); params.append(end)
        expiry_start, expiry_end = self._date_range(expiry_from, expiry_to)
        if expiry_start:
            filters.append("f.expiry_date>=?"); params.append(expiry_start)
        if expiry_end:
            filters.append("f.expiry_date<=?"); params.append(expiry_end)
        course_values = selected_values(course_id, 24)
        if course_values:
            try:
                parsed_courses = [int(value) for value in course_values]
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
            filters.append("f.course_id IN (" + ",".join("?" for _ in parsed_courses) + ")"); params.extend(parsed_courses)
        # Branch is a single local demo center until the private reference
        # branch dimension is observable.  The filter remains bounded and
        # truthful instead of pretending every contract has a hidden branch.
        if branch and clean_text(branch, 120).lower() not in {"trung tâm center edu - demo", "center edu - demo", "demo"}:
            return []
        if creator:
            filters.append("u.full_name LIKE ?"); params.append("%" + clean_text(creator, 120) + "%")
        discount_values = selected_values(discount, 120)
        if discount_values:
            filters.append("(" + " OR ".join("(f.discount_code LIKE ? OR f.payment_note LIKE ?)" for _ in discount_values) + ")")
            for value in discount_values:
                needle = "%" + value + "%"
                params.extend([needle, needle])
        discount_ids = selected_values(discount_id, 16)
        if discount_ids:
            if any(not value.isdecimal() or int(value) < 1 for value in discount_ids):
                raise AppError(400, "VALIDATION_ERROR", "discount_id is invalid")
            placeholders = ",".join("?" for _ in discount_ids)
            filters.append(
                "(f.discount_id IN (" + placeholders + ") OR EXISTS ("
                "SELECT 1 FROM finance_contract_promotions fp WHERE fp.contract_id=f.id "
                "AND fp.promotion_id IN (" + placeholders + ")))"
            )
            params.extend(int(value) for value in discount_ids)
            params.extend(int(value) for value in discount_ids)
        if expired_date_status:
            normalized = clean_text(expired_date_status, 32).lower()
            today = dt.date.today().isoformat()
            if normalized in {"hợp đồng hết hạn", "expired"}:
                filters.append("f.expiry_date IS NOT NULL AND f.expiry_date<?"); params.append(today)
            elif normalized in {"hợp đồng sắp hết hạn", "expiring"}:
                filters.append("f.expiry_date IS NOT NULL AND f.expiry_date>=? AND f.expiry_date<=?")
                params.extend([today, (dt.date.today() + dt.timedelta(days=30)).isoformat()])
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY f.created_date DESC, f.id DESC"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        today = dt.date.today().isoformat()
        for row in rows:
            row["payment_status"] = self._contract_payment_status(
                row.get("total_amount"), row.get("paid_amount"), row.get("debt_amount"),
                row.get("payment_due_date"), today=today,
            )
        return rows

    def finance_contract_summary(self, actor: sqlite3.Row, **filters: Any) -> Dict[str, Any]:
        """Return summary cards from the same filtered contract relation."""
        if "q" in filters and "query" not in filters:
            filters["query"] = filters.pop("q")
        rows = self.finance_contracts(actor, **filters)
        total = sum(float(row.get("total_amount") or 0) for row in rows)
        paid = sum(float(row.get("paid_amount") or 0) for row in rows)
        debt = sum(float(row.get("debt_amount") or 0) for row in rows)
        return {
            "contract_count": len(rows),
            "subtotal": round(total, 2),
            "paid": round(paid, 2),
            "debt": round(debt, 2),
            # Refund/bad-debt/CO-wallet columns are not present in the local
            # contract schema; explicit zero keeps the card numeric without
            # fabricating an unavailable transaction source.
            "refund": 0,
            "bad_debt": 0,
            "co_wallet": 0,
            "unsupported_fields": ["refund", "bad_debt", "co_wallet"],
        }

    @staticmethod
    def _course_contract_terms(course: sqlite3.Row) -> Dict[str, Any]:
        """Translate course pricing into the quantity and unit used on contracts."""
        method = str(course["fee_method"] or "").strip().casefold().replace("_", " ").replace("-", " ")
        if method in {"theo buổi", "session", "by session", "per session"}:
            try:
                quantity = max(1, int(course["sessions_count"] or 0))
            except (TypeError, ValueError):
                quantity = 1
            return {"unit": "Buổi", "unit_price": course["fee"] or 0, "quantity": quantity}
        if method in {"theo tháng", "month", "by month", "per month"}:
            return {"unit": "Tháng", "unit_price": course["fee"] or 0, "quantity": 1}
        # "Theo khóa" and legacy/unknown methods keep the course fee as one
        # course-level charge. This avoids multiplying a package total by sessions.
        return {
            "unit": course["unit"] or "Khóa",
            "unit_price": course["fee"] or 0,
            "quantity": 1,
        }

    def finance_contract_catalog(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        rows = rows_dict(self.db.execute(
            "SELECT id,item_code,item_type,name,course_id,unit,unit_price,sessions,status "
            "FROM finance_catalog_items WHERE status='ACTIVE' ORDER BY item_type,name,id"
        ).fetchall())
        for row in rows:
            row["catalog_source"] = "CATALOG"
        mapped_courses = {row["course_id"] for row in rows if row.get("course_id") is not None}
        courses = rows_dict(self.db.execute(
            "SELECT id,code,name,sessions_count,fee_method,fee,unit FROM courses "
            "WHERE active=1 AND fee IS NOT NULL AND fee>0 ORDER BY name,id"
        ).fetchall())
        for course in courses:
            if course["id"] in mapped_courses:
                continue
            terms = self._course_contract_terms(course)
            rows.append({
                "id": f"COURSE:{course['id']}", "catalog_source": "COURSE",
                "item_code": course["code"], "item_type": "COURSE",
                "name": course["name"], "course_id": course["id"],
                "unit": terms["unit"], "unit_price": terms["unit_price"],
                "default_quantity": terms["quantity"], "fee_method": course["fee_method"],
                "sessions": course["sessions_count"], "status": "ACTIVE",
            })
        return rows

    def finance_contract_discounts(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        """Return promotion terms and current eligibility for the contract builder."""
        require_role(actor, "ADMIN", "STAFF")
        today = dt.date.today().isoformat()
        rows = self.db.execute(
            "SELECT id,data_json FROM generated_screen_records WHERE route='/crm/discount' AND deleted_at IS NULL ORDER BY id"
        ).fetchall()
        result: List[Dict[str, Any]] = []
        include_terms = actor["role"] != "STAFF" or "Quản lý tài chính" in staff_permission_groups(actor)
        for row in rows:
            try:
                data = json.loads(row["data_json"])
            except (TypeError, ValueError):
                data = {}
            if not isinstance(data, dict):
                data = {}
            label = data.get("name") or data.get("discount_name") or data.get("ten_uu_ai") or data.get("code") or data.get("ma_uu_ai") or f"Ưu đãi #{row['id']}"
            code = data.get("code") or data.get("ma_uu_ai") or ""
            discount_type = str(data.get("discount_type") or "VND")
            try:
                discount_value = float(data.get("discount_value", data.get("sale", 0)) or 0)
            except (TypeError, ValueError):
                discount_value = 0
            apply_type = clean_text(data.get("apply_type", data.get("ap_dung", "Tất cả gói và khóa")), 80)
            status = clean_text(data.get("status", data.get("status_2", "Hoạt động")), 24)
            start_date = clean_text(data.get("start_date"), 10)
            end_date = clean_text(data.get("end_date"), 10)
            gifts = data.get("item_detail")
            gift_count = len(gifts) if isinstance(gifts, list) else 0
            try:
                gift_value = self._bill_vnd(data.get("total_price_item", 0) or 0, "promotion gift value")
            except AppError:
                gift_value = 0
            eligible = (
                status == "Hoạt động"
                and (not start_date or start_date <= today)
                and (not end_date or end_date >= today)
                and apply_type == "Tất cả gói và khóa"
                and discount_type in {"VND", "%"}
                and math.isfinite(discount_value)
                and discount_value >= 0
                and (discount_type != "%" or discount_value <= 100)
            )
            promotion = {"value": str(row["id"]), "label": clean_text(label, 160)}
            if include_terms:
                promotion.update({
                    "code": clean_text(code, 40), "discount_type": discount_type,
                    "discount_value": discount_value, "apply_type": apply_type,
                    "status": status, "start_date": start_date, "end_date": end_date,
                    "gift_count": gift_count, "gift_value": gift_value,
                    "eligible": eligible,
                })
            result.append(promotion)
        return result

    def finance_transfers(self, actor: sqlite3.Row, query: str = "", status: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = (
            "SELECT t.*,tf.student_code AS from_student_code,tf.full_name AS from_student_profile_name,"
            "tf.date_of_birth AS from_student_date_of_birth,tf.phone AS from_student_phone,tf.email AS from_student_email,"
            "tt.student_code AS to_student_code,tt.full_name AS to_student_profile_name,"
            "tt.date_of_birth AS to_student_date_of_birth,tt.phone AS to_student_phone,tt.email AS to_student_email,"
            "f.contract_code,co.code AS course_code,co.name AS course_name,u.full_name AS created_by_name "
            "FROM finance_transfers t LEFT JOIN students tf ON tf.id=t.from_student_id "
            "LEFT JOIN students tt ON tt.id=t.to_student_id LEFT JOIN finance_contracts f ON f.id=t.contract_id "
            "LEFT JOIN courses co ON co.id=t.course_id LEFT JOIN users u ON u.id=t.created_by"
        )
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(t.transfer_code LIKE ? OR tf.student_code LIKE ? OR tf.full_name LIKE ? OR tt.student_code LIKE ? OR tt.full_name LIKE ? OR f.contract_code LIKE ? OR co.name LIKE ? OR t.note LIKE ?)")
            params.extend([needle] * 8)
        if status:
            normalized = clean_text(status, 16).upper()
            if normalized not in {"PENDING", "PROCESSED", "CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "transfer status is invalid")
            filters.append("t.status=?"); params.append(normalized)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY t.transfer_date DESC,t.id DESC"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        for row in rows:
            row["from_student_name"] = row.pop("from_student_profile_name", None) or row.get("from_student_name", "")
            row["to_student_name"] = row.pop("to_student_profile_name", None) or row.get("to_student_name", "")
        return rows

    def add_finance_transfer(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        code = clean_text(payload.get("transfer_code"), 64).upper()
        if not code:
            raise AppError(400, "VALIDATION_ERROR", "transfer_code is required")
        transfer_date = self._date(payload.get("transfer_date"), "transfer_date")
        try:
            from_student_id = int(payload.get("from_student_id")); to_student_id = int(payload.get("to_student_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "from_student_id and to_student_id are required") from exc
        if from_student_id == to_student_id:
            raise AppError(400, "VALIDATION_ERROR", "transfer students must differ")
        try:
            contract_id = int(payload["contract_id"]) if payload.get("contract_id") not in (None, "") else None
            course_id = int(payload["course_id"]) if payload.get("course_id") not in (None, "") else None
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "contract_id and course_id must be numeric") from exc
        amount = self._number(payload.get("amount_received", 0), "amount_received", minimum=0) or 0
        status = clean_text(payload.get("status", "PENDING"), 16).upper()
        if status not in {"PENDING", "PROCESSED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "transfer status is invalid")
        contract = None
        expected_version = None
        if contract_id is not None:
            contract = self._finance_contract(actor, contract_id)
            expected_version = self._require_finance_contract_version(contract, payload)
            if contract["student_id"] is None or int(contract["student_id"]) != from_student_id:
                raise AppError(400, "CONTRACT_STUDENT_MISMATCH", "Hợp đồng không thuộc học viên chuyển nhượng đã chọn")
            if course_id is not None and contract["course_id"] not in (None, course_id):
                raise AppError(400, "CONTRACT_COURSE_MISMATCH", "Khóa học không khớp với hợp đồng")
            if course_id is None:
                course_id = contract["course_id"]
        savepoint = "finance_transfer_create"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            cur = self.db.execute(
                "INSERT INTO finance_transfers(transfer_code,transfer_date,from_student_id,to_student_id,contract_id,course_id,amount_received,note,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)",
                (code, transfer_date, from_student_id, to_student_id, contract_id, course_id, amount, clean_text(payload.get("note", ""), 1000), status, actor["id"]),
            )
            if contract is not None:
                contract_status = "TRANSFERRED" if status == "PROCESSED" else contract["contract_status"]
                updated = self.db.execute(
                    "UPDATE finance_contracts SET contract_status=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?",
                    (contract_status, contract["id"], expected_version),
                )
                if updated.rowcount != 1:
                    raise concurrency_conflict(contract)
                self.audit(actor["id"], "UPDATE", "finance_contract", contract["id"], {
                    "contract_code": contract["contract_code"], "contract_status": contract_status,
                }, commit=False)
            self.audit(actor["id"], "CREATE", "finance_transfer", cur.lastrowid, {"transfer_code": code}, commit=False)
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_TRANSFER", "transfer_code must be unique") from exc
        except Exception:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            raise
        rows = self.finance_transfers(actor, query=code)
        return next(row for row in rows if row["id"] == cur.lastrowid)

    def _finance_contract(self, actor: sqlite3.Row, contract_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(contract_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "contract id must be numeric") from exc
        row = self.db.execute("SELECT * FROM finance_contracts WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "FINANCE_CONTRACT_NOT_FOUND", "finance contract not found")
        return row

    @staticmethod
    def _require_finance_contract_version(current: sqlite3.Row, payload: Mapping[str, Any]) -> int:
        if payload.get("version") in (None, "") and payload.get("updated_at") in (None, ""):
            raise AppError(
                428, "CONCURRENCY_TOKEN_REQUIRED",
                "Cập nhật hợp đồng phải gửi version hoặc updated_at. Hãy tải lại rồi lưu lại.",
                {"current": dict(current), "retry": "reload"},
            )
        check_optimistic_conflict(current, payload)
        return int(current["version"])

    def request_finance_contract_payment(self, actor: sqlite3.Row, contract_id: Any) -> Dict[str, Any]:
        row = self._finance_contract(actor, contract_id)
        self.audit(actor["id"], "REQUEST_PAYMENT", "finance_contract", row["id"], {"contract_code": row["contract_code"]})
        return {"contract_code": row["contract_code"]}

    def finance_contract_detail(self, actor: sqlite3.Row, contract_id: Any) -> Dict[str, Any]:
        self._finance_contract(actor, contract_id)
        row = self.db.execute(
            "SELECT f.*,COALESCE(s.student_code,p.customer_code) AS student_code,COALESCE(s.full_name,p.full_name) AS student_name,COALESCE(s.phone,p.phone) AS student_phone,c.code AS class_code,c.name AS class_name,"
            "co.code AS course_code,co.name AS course_name,ec.status AS enrollment_confirmation_status,u.full_name AS created_by_name "
            "FROM finance_contracts f LEFT JOIN students s ON s.id=f.student_id "
            "LEFT JOIN potential_customers p ON f.customer_type='LEAD' AND p.id=f.account_id "
            "LEFT JOIN classes c ON c.id=f.class_id LEFT JOIN courses co ON co.id=f.course_id "
            "LEFT JOIN enrollment_confirmations ec ON ec.contract_code=f.contract_code "
            "LEFT JOIN users u ON u.id=f.created_by WHERE f.id=?",
            (int(contract_id),),
        ).fetchone()
        result = row_dict(row) or {}
        result["payment_status"] = self._contract_payment_status(
            result.get("total_amount"), result.get("paid_amount"), result.get("debt_amount"),
            result.get("payment_due_date"),
        )
        if result.get("discount_id"):
            promotion = self.db.execute(
                "SELECT data_json FROM generated_screen_records WHERE id=? AND route='/crm/discount'",
                (result["discount_id"],),
            ).fetchone()
            if promotion:
                try:
                    data = json.loads(promotion["data_json"])
                except (TypeError, ValueError):
                    data = {}
                if isinstance(data, dict):
                    result["discount_name"] = data.get("discount_name") or data.get("ten_uu_ai") or data.get("code") or data.get("ma_uu_ai") or ""
        result["lines"] = rows_dict(self.db.execute(
            "SELECT catalog_item_id,course_id,class_id,item_name,item_type,unit,course_name,class_code,class_name,unit_price,quantity,discount,amount "
            "FROM finance_contract_lines WHERE contract_id=? ORDER BY position",
            (int(contract_id),),
        ).fetchall())
        result["due_dates"] = rows_dict(self.db.execute(
            "SELECT due_date,amount,note FROM finance_contract_due_dates WHERE contract_id=? ORDER BY position",
            (int(contract_id),),
        ).fetchall())
        result["promotions"] = rows_dict(self.db.execute(
            "SELECT promotion_id,promotion_code,promotion_name,discount_type,discount_value,applied_discount,gift_count,gift_value,apply_type "
            "FROM finance_contract_promotions WHERE contract_id=? ORDER BY position",
            (int(contract_id),),
        ).fetchall())
        result["promotion_discount"] = sum(int(promotion["applied_discount"] or 0) for promotion in result["promotions"])
        if result["promotions"]:
            result["discount_name"] = ", ".join(
                f"{promotion['promotion_name']} ({int(promotion['applied_discount'] or 0):,} VND)"
                for promotion in result["promotions"]
            )
        return result

    def _contract_values(self, actor: sqlite3.Row, payload: Dict[str, Any], current: Optional[sqlite3.Row] = None) -> Tuple[Any, ...]:
        def value(name: str, default: Any = "") -> Any:
            if name in payload:
                return payload[name]
            return current[name] if current is not None else default
        code = clean_text(value("contract_code"), 64).upper()
        if not code:
            raise AppError(400, "VALIDATION_ERROR", "contract_code is required")
        customer_type = clean_text(value("customer_type") or "STUDENT", 16).upper()
        if customer_type not in {"LEAD", "STUDENT"}:
            raise AppError(400, "VALIDATION_ERROR", "customer_type is invalid")
        created_date = self._optional_date(value("created_date") or dt.date.today().isoformat(), "created_date")
        expiry_date = self._optional_date(value("expiry_date"), "expiry_date")
        if expiry_date and created_date and expiry_date < created_date:
            raise AppError(400, "VALIDATION_ERROR", "expiry_date must not precede created_date")
        def foreign_id(name: str) -> Optional[int]:
            raw = value(name)
            if raw in (None, ""):
                return None
            try:
                parsed = int(raw)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", f"{name} must be numeric") from exc
            if parsed < 1:
                raise AppError(400, "VALIDATION_ERROR", f"{name} must be positive")
            return parsed
        if "account_id" in payload:
            account_raw = payload.get("account_id")
        elif current is not None and current["account_id"] is not None:
            account_raw = current["account_id"]
        else:
            account_raw = value("student_id")
        account_id = None
        if account_raw not in (None, ""):
            try:
                account_id = int(account_raw)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "account_id must be numeric") from exc
            if account_id < 1:
                raise AppError(400, "VALIDATION_ERROR", "account_id must be positive")
        if customer_type == "LEAD":
            if account_id is not None:
                self._potential_customer(actor, account_id)
            student_id = None
        else:
            student_id = foreign_id("student_id") if value("student_id", "") not in (None, "") else account_id
        if "item_id" in payload:
            item_raw = payload.get("item_id")
        elif current is not None and current["item_id"] is not None:
            item_raw = current["item_id"]
        else:
            item_raw = None
        item_id = None
        if item_raw not in (None, ""):
            try:
                item_id = int(item_raw)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "item_id must be numeric") from exc
            if item_id < 1:
                raise AppError(400, "VALIDATION_ERROR", "item_id must be positive")
        selected_course_raw = payload.get("course_id") if "course_id" in payload else None
        selected_course_id = foreign_id("course_id") if selected_course_raw not in (None, "") else None
        course_id = selected_course_id
        if selected_course_id is not None:
            course = self.db.execute("SELECT id,active FROM courses WHERE id=?", (selected_course_id,)).fetchone()
            if course is None or (not course["active"] and (current is None or current["course_id"] != selected_course_id)):
                raise AppError(400, "VALIDATION_ERROR", "course_id must refer to an active course")
        if item_id is not None:
            catalog_item = self.db.execute(
                "SELECT course_id,item_type,status FROM finance_catalog_items WHERE id=?", (item_id,)
            ).fetchone()
            if catalog_item is None or (catalog_item["status"] != "ACTIVE" and (current is None or current["item_id"] != item_id)):
                raise AppError(400, "VALIDATION_ERROR", "item_id must refer to an active catalogue item")
            catalog_course_id = catalog_item["course_id"] if catalog_item is not None else None
            if selected_course_id is not None and catalog_course_id != selected_course_id:
                raise AppError(400, "VALIDATION_ERROR", "selected course does not match the catalog item")
            if course_id is None:
                course_id = catalog_course_id
            if catalog_course_id is not None:
                linked_course = self.db.execute("SELECT id,active FROM courses WHERE id=?", (catalog_course_id,)).fetchone()
                if linked_course is None or (not linked_course["active"] and (current is None or current["course_id"] != catalog_course_id)):
                    raise AppError(400, "VALIDATION_ERROR", "catalogue item must refer to an active course")
        elif current is not None and "item_id" not in payload:
            course_id = current["course_id"]
        payment_due_date = self._optional_date(value("payment_due_date"), "payment_due_date")
        payment_due_amount = self._number(value("payment_due_amount"), "payment_due_amount", minimum=0)
        payment_note = clean_text(value("payment_note"), 1000)
        discount_code = clean_text(value("discount_code"), 160)
        discount_id = foreign_id("discount_id")
        if discount_id is not None and self.db.execute(
            "SELECT 1 FROM generated_screen_records WHERE id=? AND route='/crm/discount' AND deleted_at IS NULL",
            (discount_id,),
        ).fetchone() is None:
            saved_promotion = current is not None and self.db.execute(
                "SELECT 1 FROM finance_contract_promotions WHERE contract_id=? AND promotion_id=?",
                (current["id"], discount_id),
            ).fetchone() is not None
            if not saved_promotion:
                raise AppError(400, "VALIDATION_ERROR", "discount_id does not identify an active promotion")
        learning_raw = value("status_learning", None)
        status_learning = None
        if learning_raw not in (None, ""):
            if str(learning_raw) not in {str(i) for i in range(8)}:
                raise AppError(400, "VALIDATION_ERROR", "status_learning is invalid")
            status_learning = int(learning_raw)
        direct_discount = self._number(value("direct_discount", 0), "direct_discount", minimum=0) or 0
        total_input = value("total_amount", None)
        total = self._number(payment_due_amount if total_input in (None, "") and payment_due_amount is not None else (total_input if total_input not in (None, "") else 0), "total_amount", minimum=0)
        paid = self._number(value("paid_amount", 0), "paid_amount", minimum=0)
        if paid > total:
            raise AppError(400, "VALIDATION_ERROR", "paid_amount cannot exceed total_amount")
        debt = round(max(0.0, total - paid), 2)
        payment_status = self._contract_payment_status(total, paid, debt, payment_due_date)
        contract_status = clean_text(value("contract_status") or "ACTIVE", 16).upper()
        if contract_status not in {"ACTIVE", "EXPIRED", "CANCELLED", "COMPLETED", "REFUNDED", "TRANSFERRED"}:
            raise AppError(400, "VALIDATION_ERROR", "contract_status is invalid")
        package_name = clean_text(value("package_name"), 160)
        if not package_name and course_id is not None:
            course = self.db.execute("SELECT name FROM courses WHERE id=?", (course_id,)).fetchone()
            if course is not None:
                package_name = str(course["name"])
        return (
            code, customer_type, account_id, student_id, foreign_id("class_id"), course_id, item_id,
            package_name, created_date, expiry_date, payment_due_date, payment_due_amount,
            payment_note, discount_code, direct_discount, total, paid, debt,
            clean_text(value("sales_owner"), 120), payment_status,
            clean_text(value("contract_status") or contract_status, 16).upper(), clean_text(value("note"), 1000),
            discount_id, status_learning,
        )

    def _finance_contract_sections(
        self, payload: Dict[str, Any], current: Optional[sqlite3.Row] = None,
    ) -> Optional[Dict[str, Any]]:
        """Validate the observed multi-line contract and payment schedule shape.

        Older clients still post one flat contract item and total. When a
        client sends ``lines``, the server owns the calculated total and the
        flat first-line fields remain only as backwards-compatible indexes.
        """
        if "lines" not in payload:
            return None
        raw_lines = payload.get("lines")
        if not isinstance(raw_lines, list) or not 1 <= len(raw_lines) <= 100:
            raise AppError(400, "VALIDATION_ERROR", "contract requires 1 to 100 line items")

        current_catalog_ids: set[int] = set()
        current_course_ids: set[int] = set()
        if current is not None:
            for row in self.db.execute(
                "SELECT catalog_item_id,course_id FROM finance_contract_lines WHERE contract_id=?",
                (current["id"],),
            ).fetchall():
                if row["catalog_item_id"] is not None:
                    current_catalog_ids.add(int(row["catalog_item_id"]))
                if row["course_id"] is not None:
                    current_course_ids.add(int(row["course_id"]))

        lines: List[Tuple[Any, ...]] = []
        for position, raw in enumerate(raw_lines):
            if not isinstance(raw, dict):
                raise AppError(400, "VALIDATION_ERROR", "invalid contract line")
            item_raw = raw.get("catalog_item_id", raw.get("item_id"))
            catalog_item_id: Optional[int] = None
            course_id: Optional[int] = None
            item_type = ""
            item_name = ""
            unit = ""
            default_price: Any = 0
            default_quantity = 1
            course_name = ""
            if item_raw not in (None, "") and str(item_raw).startswith("COURSE:"):
                course_raw = str(item_raw).split(":", 1)[1]
                try:
                    course_id = int(course_raw)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "course catalogue id is invalid") from exc
                course = self.db.execute(
                    "SELECT id,name,unit,fee,fee_method,sessions_count,active FROM courses WHERE id=?", (course_id,)
                ).fetchone()
                if course is None or (not course["active"] and course_id not in current_course_ids):
                    raise AppError(400, "VALIDATION_ERROR", "contract line must refer to an active course")
                terms = self._course_contract_terms(course)
                item_type = "COURSE"
                item_name = str(course["name"] or "")
                course_name = item_name
                unit = str(terms["unit"] or "Khóa")
                default_price = terms["unit_price"]
                default_quantity = terms["quantity"]
            elif item_raw not in (None, ""):
                try:
                    catalog_item_id = int(item_raw)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "catalog_item_id must be numeric") from exc
                item = self.db.execute(
                    "SELECT i.id,i.item_type,i.name,i.unit,i.unit_price,i.sessions,i.course_id,i.status,co.name AS course_name,co.active AS course_active "
                    "FROM finance_catalog_items i LEFT JOIN courses co ON co.id=i.course_id WHERE i.id=?",
                    (catalog_item_id,),
                ).fetchone()
                if item is None or (item["status"] != "ACTIVE" and catalog_item_id not in current_catalog_ids):
                    raise AppError(400, "VALIDATION_ERROR", "contract line must refer to an active catalogue item")
                if item["course_id"] is not None and not item["course_active"] and int(item["course_id"]) not in current_course_ids:
                    raise AppError(400, "VALIDATION_ERROR", "catalogue item must refer to an active course")
                item_type = str(item["item_type"] or "")
                item_name = str(item["name"] or "")
                unit = str(item["unit"] or "")
                default_price = item["unit_price"] or 0
                default_quantity = max(1, int(item["sessions"] or 0))
                course_id = int(item["course_id"]) if item["course_id"] is not None else None
                course_name = str(item["course_name"] or "")

            requested_course = raw.get("course_id")
            if requested_course not in (None, ""):
                try:
                    requested_course_id = int(requested_course)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "line course_id must be numeric") from exc
                course = self.db.execute(
                    "SELECT id,name,active FROM courses WHERE id=?", (requested_course_id,)
                ).fetchone()
                if course is None or (not course["active"] and requested_course_id not in current_course_ids):
                    raise AppError(400, "VALIDATION_ERROR", "contract line course must be active")
                if course_id is not None and course_id != requested_course_id:
                    raise AppError(400, "VALIDATION_ERROR", "contract line course does not match its catalogue item")
                course_id = requested_course_id
                course_name = str(course["name"] or course_name)
            if not item_name:
                item_name = clean_text(raw.get("description"), 240)
            else:
                item_name = clean_text(raw.get("description") or item_name, 240)
            if not item_name:
                raise AppError(400, "VALIDATION_ERROR", "contract line description is required")

            class_raw = raw.get("class_id")
            class_id: Optional[int] = None
            class_code = ""
            class_name = ""
            if class_raw not in (None, ""):
                try:
                    class_id = int(class_raw)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "line class_id must be numeric") from exc
                class_row = self.db.execute(
                    "SELECT id,code,name,course_id FROM classes WHERE id=?", (class_id,)
                ).fetchone()
                if class_row is None:
                    raise AppError(400, "VALIDATION_ERROR", "contract line class does not exist")
                if course_id is not None and class_row["course_id"] != course_id:
                    raise AppError(400, "VALIDATION_ERROR", "contract line class does not match its course")
                class_code = str(class_row["code"] or "")
                class_name = str(class_row["name"] or "")

            quantity = self._bill_vnd(raw.get("quantity", default_quantity), "line quantity", positive=True)
            unit_price = self._bill_vnd(raw.get("unit_price", default_price), "line unit_price")
            discount = self._bill_vnd(raw.get("discount", 0), "line discount")
            gross = quantity * unit_price
            amount = gross - discount
            if gross > 10**12 or discount > gross:
                raise AppError(400, "VALIDATION_ERROR", "contract line discount exceeds its amount")
            lines.append((
                catalog_item_id, course_id, class_id, item_name, item_type, unit,
                course_name, class_code, class_name, unit_price, quantity, discount,
                amount, position,
            ))

        line_total = sum(line[12] for line in lines)
        if line_total > 10**12:
            raise AppError(400, "VALIDATION_ERROR", "contract total exceeds the allowed amount")

        saved_promotions = self.db.execute(
            "SELECT promotion_id,promotion_code,promotion_name,discount_type,discount_value,applied_discount,gift_count,gift_value,apply_type "
            "FROM finance_contract_promotions WHERE contract_id=? ORDER BY position",
            (current["id"],),
        ).fetchall() if current is not None else []
        saved_by_id = {int(row["promotion_id"]): row for row in saved_promotions if row["promotion_id"] is not None}
        selected_promotions: List[Tuple[Optional[int], Optional[sqlite3.Row]]] = []
        if "promotion_ids" in payload:
            raw_promotion_ids = payload.get("promotion_ids")
            if not isinstance(raw_promotion_ids, list) or len(raw_promotion_ids) > 20:
                raise AppError(400, "VALIDATION_ERROR", "select 0 to 20 contract promotions")
            seen_promotion_ids: set[int] = set()
            for raw_id in raw_promotion_ids:
                try:
                    promotion_id = int(raw_id)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "promotion ids must be numeric") from exc
                if promotion_id < 1 or promotion_id in seen_promotion_ids:
                    raise AppError(400, "VALIDATION_ERROR", "promotion ids must be unique positive integers")
                seen_promotion_ids.add(promotion_id)
                selected_promotions.append((promotion_id, saved_by_id.get(promotion_id)))
        else:
            selected_promotions = [(int(row["promotion_id"]) if row["promotion_id"] is not None else None, row) for row in saved_promotions]

        promotion_rows: List[Tuple[Any, ...]] = []
        promotion_discount = 0
        today = dt.date.today().isoformat()
        for position, (promotion_id, saved) in enumerate(selected_promotions):
            if saved is not None:
                code = str(saved["promotion_code"] or "")
                name = str(saved["promotion_name"] or "")
                discount_type = str(saved["discount_type"] or "")
                discount_value = float(saved["discount_value"] or 0)
                gift_count = int(saved["gift_count"] or 0)
                gift_value = int(saved["gift_value"] or 0)
                apply_type = str(saved["apply_type"] or "")
            else:
                promotion = self.db.execute(
                    "SELECT data_json FROM generated_screen_records WHERE id=? AND route='/crm/discount' AND deleted_at IS NULL",
                    (promotion_id,),
                ).fetchone()
                if promotion is None:
                    raise AppError(400, "VALIDATION_ERROR", "promotion_ids must identify active offers")
                try:
                    data = json.loads(promotion["data_json"])
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "promotion data is invalid") from exc
                if not isinstance(data, dict):
                    raise AppError(400, "VALIDATION_ERROR", "promotion data is invalid")
                code = clean_text(data.get("code") or data.get("ma_uu_ai"), 40)
                name = clean_text(data.get("name") or data.get("discount_name") or data.get("ten_uu_ai"), 160)
                discount_type = str(data.get("discount_type") or "VND")
                try:
                    discount_value = float(data.get("discount_value", data.get("sale", 0)) or 0)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "promotion discount value is invalid") from exc
                apply_type = clean_text(data.get("apply_type", data.get("ap_dung", "Tất cả gói và khóa")), 80)
                status = clean_text(data.get("status", data.get("status_2", "Hoạt động")), 24)
                start_date = clean_text(data.get("start_date"), 10)
                end_date = clean_text(data.get("end_date"), 10)
                if status != "Hoạt động" or (start_date and start_date > today) or (end_date and end_date < today):
                    raise AppError(400, "VALIDATION_ERROR", "promotion is inactive or outside its validity dates")
                if apply_type != "Tất cả gói và khóa":
                    raise AppError(400, "VALIDATION_ERROR", "only offers applying to all courses can be used on this contract")
                gifts = data.get("item_detail")
                gift_count = len(gifts) if isinstance(gifts, list) else 0
                try:
                    gift_value = self._bill_vnd(data.get("total_price_item", 0) or 0, "promotion gift value")
                except AppError as exc:
                    raise AppError(400, "VALIDATION_ERROR", "promotion gift value is invalid") from exc
                if not code or not name:
                    raise AppError(400, "VALIDATION_ERROR", "promotion code and name are required")
                if discount_type not in {"VND", "%"} or not math.isfinite(discount_value) or discount_value < 0 or (discount_type == "%" and discount_value > 100):
                    raise AppError(400, "VALIDATION_ERROR", "promotion discount is invalid")

            if discount_type not in {"VND", "%"} or not math.isfinite(discount_value) or discount_value < 0 or (discount_type == "%" and discount_value > 100):
                raise AppError(400, "VALIDATION_ERROR", "saved promotion discount is invalid")
            raw_applied = Decimal(str(discount_value))
            if discount_type == "%":
                raw_applied = Decimal(line_total) * raw_applied / Decimal(100)
            applied = int(raw_applied.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            applied = self._bill_vnd(applied, "applied promotion discount")
            promotion_discount += applied
            promotion_rows.append((
                promotion_id, code, name, discount_type, discount_value, applied,
                gift_count, gift_value, apply_type, position,
            ))
        if promotion_discount > line_total:
            raise AppError(400, "VALIDATION_ERROR", "promotion discounts exceed the contract line total")

        direct_discount = self._bill_vnd(
            payload.get("direct_discount", current["direct_discount"] if current is not None else 0),
            "direct_discount",
        )
        if direct_discount > line_total - promotion_discount:
            raise AppError(400, "VALIDATION_ERROR", "direct_discount exceeds the amount remaining after promotions")
        total = line_total - promotion_discount - direct_discount
        paid_value = payload.get("paid_amount", current["paid_amount"] if current is not None else 0)
        paid = self._bill_vnd(paid_value or 0, "paid_amount")
        if paid > total:
            raise AppError(400, "VALIDATION_ERROR", "paid_amount cannot exceed total_amount")

        due_dates: Optional[List[Tuple[str, int, str, int]]] = None
        if "due_dates" in payload:
            raw_due_dates = payload.get("due_dates")
            if not isinstance(raw_due_dates, list) or len(raw_due_dates) > 100:
                raise AppError(400, "VALIDATION_ERROR", "invalid contract due dates")
            due_dates = []
            for position, raw_due in enumerate(raw_due_dates):
                if not isinstance(raw_due, dict):
                    raise AppError(400, "VALIDATION_ERROR", "invalid contract due date")
                due_date = self._date(raw_due.get("due_date"), "due_date")
                amount = self._bill_vnd(raw_due.get("amount"), "due amount", positive=True)
                due_dates.append((due_date, amount, clean_text(raw_due.get("note", ""), 500), position))
            if sum(due[1] for due in due_dates) > total - paid:
                raise AppError(400, "VALIDATION_ERROR", "contract due dates exceed remaining debt")
        elif current is not None:
            scheduled = self.db.execute(
                "SELECT COALESCE(SUM(amount),0) FROM finance_contract_due_dates WHERE contract_id=?",
                (current["id"],),
            ).fetchone()[0]
            if int(scheduled or 0) > total - paid:
                raise AppError(400, "VALIDATION_ERROR", "existing contract due dates exceed remaining debt")

        first = lines[0]
        return {
            "lines": lines,
            "due_dates": due_dates,
            "promotions": promotion_rows,
            "promotion_discount": promotion_discount,
            "line_total": line_total,
            "direct_discount": direct_discount,
            "total_amount": total,
            "course_id": first[1],
            "item_id": first[0],
            "class_id": first[2],
            "package_name": first[3],
            "payment_due_date": due_dates[0][0] if due_dates else None,
            "payment_due_amount": due_dates[0][1] if due_dates else None,
            "payment_note": due_dates[0][2] if due_dates else "",
        }

    def _replace_finance_contract_sections(self, contract_id: int, sections: Dict[str, Any]) -> None:
        self.db.execute("DELETE FROM finance_contract_lines WHERE contract_id=?", (contract_id,))
        self.db.executemany(
            "INSERT INTO finance_contract_lines(contract_id,catalog_item_id,course_id,class_id,item_name,item_type,unit,course_name,class_code,class_name,unit_price,quantity,discount,amount,position) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [(contract_id, *line) for line in sections["lines"]],
        )
        if sections["due_dates"] is not None:
            self.db.execute("DELETE FROM finance_contract_due_dates WHERE contract_id=?", (contract_id,))
            self.db.executemany(
                "INSERT INTO finance_contract_due_dates(contract_id,due_date,amount,note,position) VALUES(?,?,?,?,?)",
                [(contract_id, *due) for due in sections["due_dates"]],
            )
        self.db.execute("DELETE FROM finance_contract_promotions WHERE contract_id=?", (contract_id,))
        self.db.executemany(
            "INSERT INTO finance_contract_promotions(contract_id,promotion_id,promotion_code,promotion_name,discount_type,discount_value,applied_discount,gift_count,gift_value,apply_type,position) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            [(contract_id, *promotion) for promotion in sections["promotions"]],
        )

    def _ensure_student_for_potential_customer(self, actor: sqlite3.Row, lead: sqlite3.Row) -> sqlite3.Row:
        """Create the linked learner and optional guardian when a lead converts."""
        existing = self.db.execute(
            "SELECT * FROM students WHERE potential_customer_id=?", (lead["id"],)
        ).fetchone()
        if existing is not None:
            self.require_entity_scope(actor, "student", int(existing["id"]))
            return existing

        branch_id = self.resolve_branch_id(actor, lead["branch_id"])
        if branch_id is None:
            raise AppError(409, "BRANCH_REQUIRED", "the prospect must have a branch before conversion")
        branch_actor = self.branch_actor(actor)
        if branch_actor is None:
            raise AppError(403, "FORBIDDEN", "branch scope is unavailable")

        requested_code = clean_text(lead["customer_code"], 32).upper()
        code = requested_code or f"CRM-{int(lead['id']):06d}"
        if self.db.execute("SELECT 1 FROM students WHERE student_code=?", (code,)).fetchone():
            code = f"CRM-{int(lead['id']):06d}"
        suffix = 1
        while self.db.execute("SELECT 1 FROM students WHERE student_code=?", (code,)).fetchone():
            suffix += 1
            code = f"CRM-{int(lead['id']):06d}-{suffix}"

        parent_name = clean_text(lead["parent_name"], 120)
        parent_phone = clean_text(lead["parent_phone"], 40)
        parent_email = clean_text(lead["parent_email"], 254).lower()
        parent_code = f"PH-{code}" if parent_name or parent_phone or parent_email else ""
        if parent_code:
            if self.db.execute("SELECT 1 FROM parents WHERE parent_code=?", (parent_code,)).fetchone():
                parent_code = f"PH-CRM-{int(lead['id']):06d}"
            suffix = 1
            base_parent_code = parent_code
            while self.db.execute("SELECT 1 FROM parents WHERE parent_code=?", (parent_code,)).fetchone():
                suffix += 1
                parent_code = f"{base_parent_code[:55]}-{suffix}"

        try:
            cur = self.db.execute(
                "INSERT INTO students(potential_customer_id,student_code,full_name,email,phone,sales_rep,date_of_birth,"
                "parent1_code,parent1_name,parent1_phone,parent1_email,referral_source,status) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'ACTIVE')",
                (lead["id"], code, clean_text(lead["full_name"], 120),
                 clean_text(lead["email"], 254).lower(), clean_text(lead["phone"], 40),
                 clean_text(lead["sale_owner"], 120), lead["date_of_birth"], parent_code,
                 parent_name, parent_phone, parent_email, clean_text(lead["source"], 120)),
            )
        except sqlite3.IntegrityError as exc:
            existing = self.db.execute(
                "SELECT * FROM students WHERE potential_customer_id=?", (lead["id"],)
            ).fetchone()
            if existing is not None:
                self.require_entity_scope(actor, "student", int(existing["id"]))
                return existing
            raise AppError(409, "STUDENT_CONVERSION_CONFLICT", "the prospect could not be converted to a unique student") from exc

        student_id = int(cur.lastrowid)
        self.branch_store.map_entity(
            entity="student", entity_id=student_id, tenant_id=branch_actor.tenant_id,
            branch_id=branch_id, commit=False,
        )
        self.audit(actor["id"], "CREATE", "student", student_id,
                   {"student_code": code, "potential_customer_id": int(lead["id"])}, commit=False)
        if parent_code:
            guardian_name = parent_name or f"Phụ huynh của {clean_text(lead['full_name'], 120)}"
            parent_cur = self.db.execute(
                "INSERT INTO parents(parent_code,full_name,phone,email,student_ids_json,source_type,source_id,branch_id,"
                "relationship,student_id,status) VALUES(?,?,?,?,?,?,?,?,?,?, 'ACTIVE')",
                (parent_code, guardian_name, parent_phone, parent_email, json.dumps([student_id]),
                 "CRM", str(lead["id"]), branch_id, "Phụ huynh", student_id),
            )
            self.branch_store.map_entity(
                entity="parent", entity_id=int(parent_cur.lastrowid), tenant_id=branch_actor.tenant_id,
                branch_id=branch_id, commit=False,
            )
            self.audit(actor["id"], "CREATE", "parent", parent_cur.lastrowid,
                       {"student_id": student_id, "potential_customer_id": int(lead["id"])}, commit=False)
        return self.db.execute("SELECT * FROM students WHERE id=?", (student_id,)).fetchone()

    def _ensure_contract_enrollment_confirmation(
        self, actor: sqlite3.Row, *, student_id: int, class_id: int, contract_code: str,
    ) -> sqlite3.Row:
        existing = self.db.execute(
            "SELECT * FROM enrollment_confirmations WHERE contract_code=?", (contract_code,)
        ).fetchone()
        if existing is not None:
            if int(existing["student_id"]) != student_id or int(existing["class_id"]) != class_id:
                raise AppError(409, "CONTRACT_ENROLLMENT_CONFLICT", "this contract already has a different class enrollment")
            return existing
        cur = self.db.execute(
            "INSERT INTO enrollment_confirmations(student_id,class_id,contract_code,status) VALUES(?,?,?,'PENDING')",
            (student_id, class_id, contract_code),
        )
        self.audit(actor["id"], "CREATE", "enrollment_confirmation", cur.lastrowid,
                   {"student_id": student_id, "class_id": class_id, "contract_code": contract_code}, commit=False)
        return self.db.execute("SELECT * FROM enrollment_confirmations WHERE id=?", (cur.lastrowid,)).fetchone()

    def add_finance_contract(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        sections = self._finance_contract_sections(payload)
        contract_payload = dict(payload)
        if sections is not None:
            contract_payload.update({
                "course_id": sections["course_id"], "item_id": sections["item_id"],
                "class_id": sections["class_id"], "package_name": sections["package_name"],
                "total_amount": sections["total_amount"], "direct_discount": sections["direct_discount"],
                "payment_due_date": sections["payment_due_date"],
                "payment_due_amount": sections["payment_due_amount"],
                "payment_note": sections["payment_note"],
            })
            if "promotion_ids" in payload or sections["promotions"]:
                contract_payload.update({
                    "discount_id": next((promotion[0] for promotion in sections["promotions"] if promotion[0] is not None), None),
                    "discount_code": ", ".join(promotion[1] for promotion in sections["promotions"] if promotion[1]),
                })
            if (
                clean_text(contract_payload.get("customer_type") or "STUDENT", 16).upper() == "LEAD"
                and sections["class_id"] is not None
            ):
                contract_payload["status_learning"] = 7
        values = self._contract_values(actor, contract_payload)
        try:
            if values[1] == "LEAD" and values[2] is not None:
                lead = self._potential_customer(actor, values[2])
                student = self._ensure_student_for_potential_customer(actor, lead)
                values = (*values[:3], int(student["id"]), *values[4:])
            cur = self.db.execute(
                "INSERT INTO finance_contracts(contract_code,customer_type,account_id,student_id,class_id,course_id,item_id,package_name,created_date,expiry_date,payment_due_date,payment_due_amount,payment_note,discount_code,direct_discount,total_amount,paid_amount,debt_amount,sales_owner,created_by,payment_status,contract_status,note,discount_id,status_learning) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (*values[:19], actor["id"], *values[19:]),
            )
            if sections is not None:
                self._replace_finance_contract_sections(int(cur.lastrowid), sections)
            if values[1] == "LEAD" and values[3] is not None and values[4] is not None:
                classroom = self._class_for_actor(actor, values[4])
                line = next((item for item in sections["lines"] if item[2] == values[4]), None) if sections else None
                self.enroll_student(actor, values[4], {
                    "student_id": values[3],
                    "start_date": classroom["start_date"] or values[8],
                    "sessions_count": line[10] if line is not None and line[5] == "Buổi" else None,
                    "schedule": classroom["schedule"] or "",
                }, commit=False)
                self._ensure_contract_enrollment_confirmation(
                    actor, student_id=int(values[3]), class_id=int(values[4]), contract_code=values[0],
                )
            self.db.commit()
        except AppError:
            self.db.rollback()
            raise
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            if self.db.execute("SELECT 1 FROM finance_contracts WHERE contract_code=?", (values[0],)).fetchone():
                raise AppError(409, "DUPLICATE_FINANCE_CONTRACT", "contract_code must be unique") from exc
            raise AppError(409, "FINANCE_CONTRACT_CREATE_CONFLICT", "contract could not be saved without a duplicate linked record") from exc
        self.audit(actor["id"], "CREATE", "finance_contract", cur.lastrowid, {"contract_code": values[0]})
        return row_dict(self._finance_contract(actor, cur.lastrowid)) or {}

    def update_finance_contract(self, actor: sqlite3.Row, contract_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._finance_contract(actor, contract_id)
        self._require_finance_contract_version(current, payload)
        sections = self._finance_contract_sections(payload, current)
        contract_payload = dict(payload)
        if sections is not None:
            contract_payload.update({
                "course_id": sections["course_id"], "item_id": sections["item_id"],
                "class_id": sections["class_id"], "package_name": sections["package_name"],
                "total_amount": sections["total_amount"], "direct_discount": sections["direct_discount"],
            })
            if "promotion_ids" in payload or sections["promotions"]:
                contract_payload.update({
                    "discount_id": next((promotion[0] for promotion in sections["promotions"] if promotion[0] is not None), None),
                    "discount_code": ", ".join(promotion[1] for promotion in sections["promotions"] if promotion[1]),
                })
            if sections["due_dates"] is not None:
                contract_payload.update({
                    "payment_due_date": sections["payment_due_date"],
                    "payment_due_amount": sections["payment_due_amount"],
                    "payment_note": sections["payment_note"],
                })
        values = self._contract_values(actor, contract_payload, current)
        try:
            updated = self.db.execute(
                "UPDATE finance_contracts SET contract_code=?,customer_type=?,account_id=?,student_id=?,class_id=?,course_id=?,item_id=?,package_name=?,created_date=?,expiry_date=?,payment_due_date=?,payment_due_amount=?,payment_note=?,discount_code=?,direct_discount=?,total_amount=?,paid_amount=?,debt_amount=?,sales_owner=?,payment_status=?,contract_status=?,note=?,discount_id=?,status_learning=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?",
                (*values, current["id"], current["version"]),
            )
            if updated.rowcount != 1:
                self.db.rollback()
                raise concurrency_conflict(current)
            if sections is not None:
                self._replace_finance_contract_sections(int(current["id"]), sections)
            self.db.commit()
        except AppError:
            self.db.rollback()
            raise
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_CONTRACT", "contract_code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "finance_contract", current["id"], {"contract_code": values[0]})
        return row_dict(self._finance_contract(actor, current["id"])) or {}

    def add_finance_contract_class(self, actor: sqlite3.Row, contract_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Enroll the contract's student and link the contract atomically."""
        current = self._finance_contract(actor, contract_id)
        expected_version = self._require_finance_contract_version(current, payload)
        try:
            class_id = int(payload.get("class_id"))
            course_id = int(payload.get("course_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "Hãy chọn khóa học và lớp học") from exc
        classroom = self._class_for_actor(actor, class_id)
        if int(classroom["course_id"]) != course_id:
            raise AppError(400, "CLASS_COURSE_MISMATCH", "Lớp học không thuộc khóa học đã chọn")
        start_date = self._optional_date(payload.get("start_date"), "start_date")
        savepoint = "finance_contract_add_class"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            student_id = current["student_id"]
            if student_id is None and current["customer_type"] == "LEAD" and current["account_id"] is not None:
                lead = self._potential_customer(actor, current["account_id"])
                student_id = int(self._ensure_student_for_potential_customer(actor, lead)["id"])
            if student_id is None:
                raise AppError(400, "STUDENT_CONTRACT_REQUIRED", "Hợp đồng này chưa liên kết với hồ sơ học viên")
            self.require_entity_scope(actor, "student", int(student_id))
            existing_enrollment = self.db.execute(
                "SELECT * FROM enrollments WHERE class_id=? AND student_id=?", (class_id, student_id)
            ).fetchone()
            if existing_enrollment is not None and str(existing_enrollment["status"]).upper() == "ENROLLED":
                enrollment = row_dict(existing_enrollment) or {}
            else:
                enrollment = self.enroll_student(
                    actor, class_id,
                    {"student_id": student_id, "start_date": start_date},
                    commit=False,
                )
            updated = self.db.execute(
                "UPDATE finance_contracts SET student_id=?,course_id=?,class_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?",
                (student_id, course_id, class_id, current["id"], expected_version),
            )
            if updated.rowcount != 1:
                raise concurrency_conflict(current)
            self._ensure_contract_enrollment_confirmation(
                actor, student_id=int(student_id), class_id=class_id, contract_code=current["contract_code"],
            )
            self.audit(actor["id"], "UPDATE", "finance_contract", current["id"], {
                "contract_code": current["contract_code"], "class_id": class_id,
            }, commit=False)
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.commit()
        except Exception:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            raise
        return {
            "enrollment": enrollment,
            "contract": self.finance_contract_detail(actor, current["id"]),
        }

    def add_finance_contract_refund(self, actor: sqlite3.Row, contract_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Create the linked refund record and update contract state as one write."""
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        current = self._finance_contract(actor, contract_id)
        expected_version = self._require_finance_contract_version(current, payload)
        detail = self.finance_contract_detail(actor, current["id"])
        reserve_payload = {key: value for key, value in payload.items() if key not in {"version", "updated_at"}}
        reserve_payload.update({
            "student_name": detail.get("student_name") or reserve_payload.get("student_name") or "",
            "contract_code": current["contract_code"],
            "course_name": detail.get("package_name") or detail.get("course_name") or "",
        })
        savepoint = "finance_contract_refund"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            reserve = self.finance_reserve_store.create(
                reserve_payload, role=actor["role"], actor=actor["full_name"], commit=False,
            )
            contract_status = current["contract_status"]
            if reserve_payload.get("status") != "Chờ xử lý":
                contract_status = "REFUNDED"
            updated = self.db.execute(
                "UPDATE finance_contracts SET contract_status=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND version=?",
                (contract_status, current["id"], expected_version),
            )
            if updated.rowcount != 1:
                raise concurrency_conflict(current)
            self.audit(actor["id"], "CREATE", "finance_reserve", reserve["id"], {"reserve_code": reserve["reserve_code"]}, commit=False)
            self.audit(actor["id"], "UPDATE", "finance_contract", current["id"], {
                "contract_code": current["contract_code"], "contract_status": contract_status,
            }, commit=False)
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.commit()
        except Exception as exc:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            if isinstance(exc, ValueError):
                raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
            raise
        return {"reserve": reserve, "contract": self.finance_contract_detail(actor, current["id"])}

    def finance_spends(
        self, actor: sqlite3.Row, filters: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """List persisted spend records through the isolated FinanceSpend contract."""
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            return self.finance_spend_store.list(filters or {})
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def add_finance_spend(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        data = dict(payload)
        data.setdefault("center_id", "demo")
        data.setdefault("center_name", "Trung tâm CenterOnline - Demo")
        try:
            row = self.finance_spend_store.create(
                data, role=actor["role"], actor=actor["full_name"],
            )
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_spend", row["id"], {"code": row["code"]})
        return row

    def update_finance_spend(self, actor: sqlite3.Row, spend_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            row = self.finance_spend_store.update(
                int(spend_id), dict(payload), role=actor["role"], actor=actor["full_name"],
            )
        except KeyError as exc:
            raise AppError(404, "FINANCE_SPEND_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_spend", row["id"], {"code": row["code"]})
        return row

    def finance_spend_export(self, actor: sqlite3.Row, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            rows = self.finance_spend_store.list(filters or {}, page=1, page_size=10000)["items"]
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        return [{
            "No.": index,
            "Mã phiếu chi": row["code"],
            "Ngày lập phiếu": row["spend_date"],
            "Trung tâm áp dụng": row["center_name"],
            "Nội dung": row["content"],
            "Ghi chú": row["note"],
            "Danh mục": row["category"],
            "Số tiền": f'{row["amount_vnd"]:,} VND',
            "Phương thức thanh toán": row["payment_method"],
            "Người lập phiếu": row["created_by"],
            "Công cụ": "",
        } for index, row in enumerate(rows, 1)]

    def finance_spend(self, actor: sqlite3.Row, spend_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            parsed_id = int(spend_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "finance spend id must be numeric") from exc
        row = self.db.execute("SELECT * FROM finance_spends WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "FINANCE_SPEND_NOT_FOUND", "finance spend not found")
        return dict(row)

    def delete_finance_spend(self, actor: sqlite3.Row, spend_id: Any, expected_updated_at: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        current = self.finance_spend(actor, spend_id)
        token = require_delete_updated_at(current, expected_updated_at)
        try:
            with self.db:
                deleted = self.finance_spend_store.delete(
                    int(spend_id), role=actor["role"], expected_updated_at=token, commit=False,
                )
                self.audit(actor["id"], "DELETE", "finance_spend", deleted["id"], {"code": deleted["code"]}, commit=False)
        except RuntimeError as exc:
            if str(exc) == "CONFLICT":
                raise concurrency_conflict(current) from exc
            raise
        return {"id": deleted["id"], "deleted": True}

    def finance_assessments(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        try:
            return self.finance_assessment_store.list(
                {"q": params.get("q", ""), "status": params.get("status", "")},
                role=actor["role"], page=int(params.get("page", 1) or 1),
                page_size=int(params.get("page_size", 10) or 10),
            )
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_assessment(self, actor: sqlite3.Row, assessment_id: Any) -> Dict[str, Any]:
        try:
            return self.finance_assessment_store.get(int(assessment_id), role=actor["role"])
        except KeyError as exc:
            raise AppError(404, "FINANCE_ASSESSMENT_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc

    def add_finance_assessment(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        try:
            row = self.finance_assessment_store.create(payload, role=actor["role"], actor=actor["full_name"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_assessment", row["id"], {"assessment_code": row["assessment_code"]})
        return row

    def update_finance_assessment(self, actor: sqlite3.Row, assessment_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        try:
            row = self.finance_assessment_store.update(int(assessment_id), payload, role=actor["role"], actor=actor["full_name"])
        except KeyError as exc:
            raise AppError(404, "FINANCE_ASSESSMENT_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_assessment", row["id"], {"assessment_code": row["assessment_code"]})
        return row

    def finance_assessment_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        try:
            return self.finance_assessment_store.export_csv(
                {"q": params.get("q", ""), "status": params.get("status", "")}, role=actor["role"]
            )
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_reserves(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            return self.finance_reserve_store.list(
                {"q": params.get("q", ""), "mode": params.get("mode", "")}, role=actor["role"],
                page=int(params.get("page", 1) or 1), page_size=int(params.get("page_size", 10) or 10),
            )
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_reserve(self, actor: sqlite3.Row, reserve_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try: return self.finance_reserve_store.get(int(reserve_id), role=actor["role"])
        except KeyError as exc: raise AppError(404, "FINANCE_RESERVE_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc

    def add_finance_reserve(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try: row=self.finance_reserve_store.create(payload, role=actor["role"], actor=actor["full_name"])
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_reserve", row["id"], {"reserve_code": row["reserve_code"]}); return row

    def update_finance_reserve(self, actor: sqlite3.Row, reserve_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try: row=self.finance_reserve_store.update(int(reserve_id), payload, role=actor["role"], actor=actor["full_name"])
        except KeyError as exc: raise AppError(404, "FINANCE_RESERVE_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_reserve", row["id"], {"reserve_code": row["reserve_code"]}); return row

    def delete_finance_reserve(self, actor: sqlite3.Row, reserve_id: Any, expected_updated_at: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try:
            parsed_id = int(reserve_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "finance reserve id must be numeric") from exc
        current = self.finance_reserve(actor, parsed_id)
        token = require_delete_updated_at(current, expected_updated_at)
        try:
            with self.db:
                deleted = self.finance_reserve_store.delete(
                    parsed_id, role=actor["role"], expected_updated_at=token, commit=False,
                )
                self.audit(actor["id"], "DELETE", "finance_reserve", deleted["id"], {"reserve_code": deleted["reserve_code"]}, commit=False)
        except RuntimeError as exc:
            if str(exc) == "CONFLICT":
                raise concurrency_conflict(current) from exc
            raise
        return {"id": deleted["id"], "deleted": True}

    def finance_reserve_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        require_role(actor, "ADMIN", "STAFF")
        require_staff_group(actor, "Quản lý tài chính")
        try: return self.finance_reserve_store.export_csv({"q": params.get("q", ""), "mode": params.get("mode", "")}, role=actor["role"])
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_points(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        """List persistent point-rule settings using the local FinancePoints contract."""
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            return self.finance_points_store.list(
                params.get("q", ""),
                status=params.get("status") or None,
                center_id=params.get("center_id") or None,
                page=int(params.get("page", 1) or 1),
                page_size=int(params.get("page_size", 10) or 10),
            )
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_point(self, actor: sqlite3.Row, rule_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            row = self.db.execute("SELECT * FROM finance_point_rules WHERE id=?", (int(rule_id),)).fetchone()
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "point rule id must be numeric") from exc
        if row is None:
            raise AppError(404, "FINANCE_POINT_RULE_NOT_FOUND", "Mã tích điểm không tồn tại")
        return dict(row)

    def add_finance_point(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        data = dict(payload)
        data.setdefault("center_id", "demo")
        data.setdefault("center_name", "Trung tâm CenterOnline - Demo")
        try:
            row = self.finance_points_store.create(data, role=actor["role"], actor=actor["full_name"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_POINT_RULE", "Mã tích điểm đã tồn tại") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_point_rule", row["id"], {"code": row["code"]})
        return row

    def update_finance_point(self, actor: sqlite3.Row, rule_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            row = self.finance_points_store.update(int(rule_id), dict(payload), role=actor["role"], actor=actor["full_name"])
        except KeyError as exc:
            raise AppError(404, "FINANCE_POINT_RULE_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_point_rule", row["id"], {"code": row["code"]})
        return row

    def finance_point_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            return self.finance_points_store.export_csv(
                q=params.get("q", ""), status=params.get("status") or None,
                center_id=params.get("center_id") or None,
            )
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_items(self, actor: sqlite3.Row, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            return list_finance_items(self.db, params)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_item_categories(self, actor: sqlite3.Row, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            return list_finance_item_categories(self.db, params)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc

    def add_finance_item_category(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            category_id = create_finance_item_category(self.db, payload, role=actor["role"])
            row = self.db.execute("SELECT * FROM finance_item_categories WHERE id=?", (category_id,)).fetchone()
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_ITEM_CATEGORY", "Mã hoặc tên danh mục đã tồn tại ở trung tâm này") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_item_category", category_id, {"code": row["code"], "name": row["name"]})
        return dict(row)

    def update_finance_item_category(self, actor: sqlite3.Row, category_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(category_id)
            current = self.db.execute("SELECT * FROM finance_item_categories WHERE id=?", (parsed_id,)).fetchone()
            if current is None:
                raise AppError(404, "FINANCE_ITEM_CATEGORY_NOT_FOUND", "Danh mục không tồn tại")
            merged = dict(current)
            merged.update(payload)
            update_finance_item_category(self.db, parsed_id, merged, role=actor["role"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_CATEGORY_NOT_FOUND", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_ITEM_CATEGORY", "Mã hoặc tên danh mục đã tồn tại ở trung tâm này") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        row = self.db.execute("SELECT * FROM finance_item_categories WHERE id=?", (parsed_id,)).fetchone()
        self.audit(actor["id"], "UPDATE", "finance_item_category", parsed_id, {"code": row["code"], "name": row["name"]})
        return dict(row)

    def delete_finance_item_category(self, actor: sqlite3.Row, category_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(category_id)
            row = self.db.execute("SELECT * FROM finance_item_categories WHERE id=?", (parsed_id,)).fetchone()
            if row is None:
                raise AppError(404, "FINANCE_ITEM_CATEGORY_NOT_FOUND", "Danh mục không tồn tại")
            delete_finance_item_category(self.db, parsed_id, role=actor["role"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_CATEGORY_NOT_FOUND", str(exc)) from exc
        except FinanceItemCategoryInUseError as exc:
            raise AppError(409, "FINANCE_ITEM_CATEGORY_IN_USE", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "DELETE", "finance_item_category", parsed_id, {"code": row["code"], "name": row["name"]})
        return {"id": parsed_id, "deleted": True}

    def add_finance_item(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            item_id = create_finance_item(self.db, payload, role=actor["role"])
            row = self.db.execute("SELECT * FROM finance_items WHERE id=?", (item_id,)).fetchone()
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_ITEM", "Mã vật phẩm đã tồn tại") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_item", item_id, {"code": row["code"]})
        return dict(row)

    def finance_item(self, actor: sqlite3.Row, item_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try: parsed = int(item_id)
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", "item id must be numeric") from exc
        row = self.db.execute("SELECT * FROM finance_items WHERE id=?", (parsed,)).fetchone()
        if row is None: raise AppError(404, "FINANCE_ITEM_NOT_FOUND", "Vật phẩm không tồn tại")
        return dict(row)

    def update_finance_item(self, actor: sqlite3.Row, item_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(item_id)
            current = self.db.execute("SELECT * FROM finance_items WHERE id=?", (parsed_id,)).fetchone()
            if current is None: raise AppError(404, "FINANCE_ITEM_NOT_FOUND", "Vật phẩm không tồn tại")
            merged = dict(current); merged.update(payload)
            if "category_id" in payload and not payload.get("category_id") and "category" not in payload:
                merged["category"] = ""
            update_finance_item(self.db, parsed_id, merged, role=actor["role"])
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        row = self.db.execute("SELECT * FROM finance_items WHERE id=?", (parsed_id,)).fetchone()
        if row is None: raise AppError(404, "FINANCE_ITEM_NOT_FOUND", "Vật phẩm không tồn tại")
        self.audit(actor["id"], "UPDATE", "finance_item", parsed_id, {"code": row["code"]})
        return dict(row)

    def finance_item_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        return export_finance_items(list_finance_items(self.db, params))

    def finance_item_exports(self, actor: sqlite3.Row, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            return list_finance_item_exports(self.db, params)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc

    def add_finance_item_export(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            export_id = create_finance_item_export(self.db, payload, role=actor["role"], actor_id=actor["id"], actor_name=actor["full_name"])
            row = self.db.execute("SELECT * FROM finance_item_exports WHERE id=?", (export_id,)).fetchone()
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_NOT_FOUND", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_ITEM_EXPORT", "Mã phiếu xuất đã tồn tại") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_item_export", export_id, {"code": row["export_code"], "item_id": row["item_id"], "quantity": row["quantity"]})
        return dict(row)

    def finance_item_inbounds(self, actor: sqlite3.Row, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            return list_finance_item_inbounds(self.db, params)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc

    def add_finance_item_inbound(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            inbound_id = create_finance_item_inbound(self.db, payload, role=actor["role"], actor_id=actor["id"])
            row = self.db.execute("SELECT * FROM finance_item_inbounds WHERE id=?", (inbound_id,)).fetchone()
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_NOT_FOUND", str(exc)) from exc
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_FINANCE_ITEM_INBOUND", "Mã phiếu nhập đã tồn tại") from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_item_inbound", inbound_id, {"code": row["code"], "item_id": row["item_id"], "quantity": row["quantity"]})
        return dict(row)

    def update_finance_item_inbound(self, actor: sqlite3.Row, inbound_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            row = update_finance_item_inbound(self.db, int(inbound_id), payload, role=actor["role"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_INBOUND_NOT_FOUND", str(exc)) from exc
        except FinanceItemStockConflictError as exc:
            raise AppError(409, "FINANCE_ITEM_STOCK_CONFLICT", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_item_inbound", inbound_id, {"code": row["code"], "item_id": row["item_id"], "quantity": row["quantity"]})
        return row

    def delete_finance_item_inbound(self, actor: sqlite3.Row, inbound_id: Any) -> Dict[str, Any]:
        require_role(actor, "ADMIN")
        try:
            result = delete_finance_item_inbound(self.db, int(inbound_id), role=actor["role"], actor_id=actor["id"])
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except KeyError as exc:
            raise AppError(404, "FINANCE_ITEM_INBOUND_NOT_FOUND", str(exc)) from exc
        except FinanceItemStockConflictError as exc:
            raise AppError(409, "FINANCE_ITEM_STOCK_CONFLICT", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", _validation_text(exc)) from exc
        self.audit(actor["id"], "DELETE", "finance_item_inbound", inbound_id, result)
        return result

    def finance_debit_items(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        try:
            page = max(1, int(params.get("page", 1) or 1)); page_size = min(100, max(1, int(params.get("page_size", 10) or 10)))
            rows = self.finance_debit_item_store.list(role=actor["role"], query=params.get("q", ""), status=params.get("status", "Tất cả"), from_date=params.get("from_date", ""), to_date=params.get("to_date", ""), item_name=params.get("item_name", "Tất cả"), limit=page_size, offset=(page - 1) * page_size)
            total = self.db.execute("SELECT COUNT(*) FROM finance_debit_items").fetchone()[0]
            return {"items": rows, "total": total, "page": page, "page_size": page_size, "pages": (total + page_size - 1) // page_size}
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def add_finance_debit_item(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        try:
            return self.finance_debit_item_store.create(role=actor["role"], created_by=actor["full_name"], **payload)
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def update_finance_debit_item(self, actor: sqlite3.Row, item_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        try: return self.finance_debit_item_store.update(int(item_id), role=actor["role"], **payload)
        except KeyError as exc: raise AppError(404, "FINANCE_DEBIT_ITEM_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_debit_item_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        try: return self.finance_debit_item_store.export_csv(role=actor["role"], query=params.get("q", ""), status=params.get("status", "Tất cả"), from_date=params.get("from_date", ""), to_date=params.get("to_date", ""), item_name=params.get("item_name", "Tất cả"))
        except PermissionError as exc: raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc: raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_debit_item(self, actor: sqlite3.Row, item_id: Any) -> Dict[str, Any]:
        try:
            row = self.db.execute("SELECT * FROM finance_debit_items WHERE id=?", (int(item_id),)).fetchone()
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "debit item id must be numeric") from exc
        if row is None:
            raise AppError(404, "FINANCE_DEBIT_ITEM_NOT_FOUND", "Vật phẩm nợ không tồn tại")
        return dict(row)

    def finance_wallets(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        if actor["role"] not in FINANCE_WALLET_READ_ROLES:
            raise AppError(403, "FORBIDDEN", "Ví CO không dành cho vai trò này")
        try:
            rows = list_wallets(self.db, {"q": params.get("q", ""), "status": params.get("status", "")})
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        page = max(1, int(params.get("page", 1) or 1)); page_size = min(100, max(1, int(params.get("page_size", 10) or 10)))
        total = len(rows); start = (page - 1) * page_size
        return {"items": rows[start:start + page_size], "total": total, "page": page, "page_size": page_size, "pages": (total + page_size - 1) // page_size}

    def finance_wallet_export(self, actor: sqlite3.Row, params: Dict[str, Any]) -> str:
        if actor["role"] not in FINANCE_WALLET_READ_ROLES:
            raise AppError(403, "FORBIDDEN", "Ví CO không dành cho vai trò này")
        try:
            return export_finance_wallets(list_wallets(self.db, {"q": params.get("q", ""), "status": params.get("status", "")}))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def finance_appointments(self, actor: sqlite3.Row, params: Dict[str, Any]) -> Dict[str, Any]:
        try:
            rows = self.appointment_store.list(
                role=actor["role"], query=str(params.get("q") or ""),
                from_date=str(params.get("date_from") or ""), to_date=str(params.get("date_to") or ""),
                appointment_type=str(params.get("appointment_type") or "Tất cả"),
                limit=int(params.get("page_size") or 10),
                offset=(max(1, int(params.get("page") or 1)) - 1) * min(100, max(1, int(params.get("page_size") or 10))),
            )
            count_args = []
            clauses = ["1=1"]
            if params.get("q"):
                needle = f"%{str(params['q']).strip()}%"
                clauses.append("(student_name LIKE ? OR parent_name LIKE ? OR reference_code LIKE ? OR contract_code LIKE ?)")
                count_args.extend([needle] * 4)
            if params.get("date_from"):
                clauses.append("appointment_date>=?"); count_args.append(params["date_from"])
            if params.get("date_to"):
                clauses.append("appointment_date<=?"); count_args.append(params["date_to"])
            if params.get("appointment_type") and params["appointment_type"] != "Tất cả":
                clauses.append("appointment_type=?"); count_args.append(params["appointment_type"])
            total = self.db.execute("SELECT COUNT(*) FROM finance_appointments WHERE " + " AND ".join(clauses), count_args).fetchone()[0]
            page_size = min(100, max(1, int(params.get("page_size") or 10)))
            return {"items": rows, "total": total, "page": max(1, int(params.get("page") or 1)), "page_size": page_size, "pages": (total + page_size - 1) // page_size}
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc

    def add_finance_appointment(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            row = self.appointment_store.create(
                role=actor["role"], student_name=str(payload.get("student_name") or ""),
                parent_name=str(payload.get("parent_name") or ""), appointment_date=self._date(payload.get("appointment_date"), "appointment_date"),
                reference_code=str(payload.get("reference_code") or payload.get("contract_code") or ""),
                amount=self._number(payload.get("amount", 0), "amount", minimum=0) or 0,
                note=str(payload.get("note") or ""), appointment_type=str(payload.get("appointment_type") or "Theo hóa đơn"),
                contract_code=str(payload.get("contract_code") or ""), created_by=actor["full_name"],
            )
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "CREATE", "finance_appointment", row["id"], {"reference_code": row["reference_code"]})
        return row

    def update_finance_appointment(self, actor: sqlite3.Row, appointment_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            row = self.appointment_store.update(int(appointment_id), role=actor["role"], **payload)
        except KeyError as exc:
            raise AppError(404, "FINANCE_APPOINTMENT_NOT_FOUND", str(exc)) from exc
        except PermissionError as exc:
            raise AppError(403, "FORBIDDEN", str(exc)) from exc
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
        self.audit(actor["id"], "UPDATE", "finance_appointment", row["id"], {"status": row["status"]})
        return row

    def export_finance_appointments(self, actor: sqlite3.Row, params: Dict[str, Any]) -> List[Dict[str, Any]]:
        page = self.finance_appointments(actor, {**params, "page": 1, "page_size": 100})
        items = page["items"]
        out = []
        for row in items:
            out.append({"Trạng thái": row["status"], "Học viên": row["student_name"], "Phụ huynh": row["parent_name"], "Ngày hẹn": row["appointment_date"], "Số tiền": row["amount"], "Ghi chú": row["note"], "Kiểu/Mã": f"{row['appointment_type']} / {row['reference_code']}", "Hợp đồng liên quan": row["contract_code"], "Công cụ": ""})
        return out

    def finance_revenues(self, actor: sqlite3.Row, query: str = "", status: str = "", center: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = "SELECT * FROM finance_revenues"
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(code LIKE ? OR name LIKE ? OR note LIKE ?)")
            params.extend([needle] * 3)
        if status:
            normalized = clean_text(status, 16).upper()
            if normalized not in {"ACTIVE", "INACTIVE"}:
                raise AppError(400, "VALIDATION_ERROR", "revenue status is invalid")
            filters.append("status=?")
            params.append(normalized)
        if center:
            filters.append("center LIKE ?")
            params.append("%" + clean_text(center, 120) + "%")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def finance_revenue_summary(
        self,
        actor: sqlite3.Row,
        date_from: str = "",
        date_to: str = "",
        center: str = "",
        branch: str = "",
        confirmation_status: str = "CONFIRMED",
    ) -> Dict[str, Any]:
        """Aggregate persisted bill payments for the revenue dashboard.

        Revenue definitions and bill payments are separate local entities.
        This summary therefore reads only payment rows with an invoice date;
        missing dates stay outside the period instead of being guessed.
        """
        require_role(actor, "ADMIN", "STAFF")
        start, end = self._date_range(date_from, date_to)
        normalized_status = clean_text(confirmation_status or "CONFIRMED", 16).upper()
        if normalized_status not in {"PENDING", "CONFIRMED", "REJECTED", "ALL"}:
            raise AppError(400, "VALIDATION_ERROR", "confirmation_status is invalid")
        filters: List[str] = ["invoice_date IS NOT NULL"]
        params: List[Any] = []
        if start:
            filters.append("invoice_date>=?")
            params.append(start)
        if end:
            filters.append("invoice_date<=?")
            params.append(end)
        if center:
            filters.append("center LIKE ?")
            params.append("%" + clean_text(center, 120) + "%")
        if branch:
            filters.append("branch LIKE ?")
            params.append("%" + clean_text(branch, 120) + "%")
        if normalized_status != "ALL":
            filters.append("confirmation_status=?")
            params.append(normalized_status)
        where = " AND ".join(filters)
        totals = self.db.execute(
            f"SELECT COUNT(*) AS bill_count, COALESCE(SUM(payment_amount),0) AS gross_amount, "
            f"COALESCE(SUM(CASE WHEN payment_amount IS NOT NULL THEN 1 ELSE 0 END),0) AS valued_bill_count "
            f"FROM finance_bills WHERE {where}",
            params,
        ).fetchone()
        grouped = self.db.execute(
            f"SELECT COALESCE(center,'') AS center, COALESCE(branch,'') AS branch, "
            f"COUNT(*) AS bill_count, COALESCE(SUM(payment_amount),0) AS gross_amount "
            f"FROM finance_bills WHERE {where} GROUP BY COALESCE(center,''), COALESCE(branch,'') "
            f"ORDER BY center,branch",
            params,
        ).fetchall()
        return {
            "period": {"date_from": start, "date_to": end},
            "confirmation_status": normalized_status,
            "filters": {"center": clean_text(center, 120), "branch": clean_text(branch, 120)},
            "totals": row_dict(totals) or {"bill_count": 0, "gross_amount": 0, "valued_bill_count": 0},
            "by_center_branch": rows_dict(grouped),
        }

    def _finance_revenue(self, actor: sqlite3.Row, revenue_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(revenue_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "finance revenue id must be numeric") from exc
        row = self.db.execute("SELECT * FROM finance_revenues WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "FINANCE_REVENUE_NOT_FOUND", "finance revenue not found")
        return row

    @staticmethod
    def _discount_type(value: Any) -> str:
        normalized = clean_text(value or "", 16).upper()
        if normalized not in {"", "FIXED", "PERCENT"}:
            raise AppError(400, "VALIDATION_ERROR", "discount_type is invalid")
        return normalized

    def add_finance_revenue(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        code = clean_text(payload.get("code"), 64).upper()
        name = clean_text(payload.get("name"), 240)
        status = clean_text(payload.get("status") or "ACTIVE", 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "code, name and a valid status are required")
        price = self._number(payload.get("price"), "price", minimum=0)
        discount_type = self._discount_type(payload.get("discount_type"))
        discount_value = self._number(payload.get("discount_value"), "discount_value", minimum=0)
        if discount_type == "PERCENT" and discount_value is not None and discount_value > 100:
            raise AppError(400, "VALIDATION_ERROR", "discount_value must be at most 100 for percent discounts")
        amount_due = self._number(payload.get("amount_due"), "amount_due", minimum=0)
        try:
            cur = self.db.execute(
                "INSERT INTO finance_revenues(code,name,status,price,discount_type,discount_value,amount_due,center,note,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)",
                (code, name, status, price, discount_type, discount_value, amount_due, clean_text(payload.get("center", ""), 120), clean_text(payload.get("note", ""), 1000), actor["id"]),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_REVENUE", "code must be unique") from exc
        self.audit(actor["id"], "CREATE", "finance_revenue", cur.lastrowid, {"code": code, "status": status})
        return row_dict(self.db.execute("SELECT * FROM finance_revenues WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def update_finance_revenue(self, actor: sqlite3.Row, revenue_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._finance_revenue(actor, revenue_id)
        code = clean_text(payload.get("code", current["code"]), 64).upper()
        name = clean_text(payload.get("name", current["name"]), 240)
        status = clean_text(payload.get("status", current["status"]), 16).upper()
        if not code or not name or status not in {"ACTIVE", "INACTIVE"}:
            raise AppError(400, "VALIDATION_ERROR", "code, name and a valid status are required")
        price = self._number(payload.get("price", current["price"]), "price", minimum=0)
        discount_type = self._discount_type(payload.get("discount_type", current["discount_type"]))
        discount_value = self._number(payload.get("discount_value", current["discount_value"]), "discount_value", minimum=0)
        if discount_type == "PERCENT" and discount_value is not None and discount_value > 100:
            raise AppError(400, "VALIDATION_ERROR", "discount_value must be at most 100 for percent discounts")
        amount_due = self._number(payload.get("amount_due", current["amount_due"]), "amount_due", minimum=0)
        try:
            self.db.execute(
                "UPDATE finance_revenues SET code=?,name=?,status=?,price=?,discount_type=?,discount_value=?,amount_due=?,center=?,note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (code, name, status, price, discount_type, discount_value, amount_due, clean_text(payload.get("center", current["center"]), 120), clean_text(payload.get("note", current["note"]), 1000), current["id"]),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_FINANCE_REVENUE", "code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "finance_revenue", current["id"], {"code": code, "status": status})
        return row_dict(self.db.execute("SELECT * FROM finance_revenues WHERE id=?", (current["id"],)).fetchone()) or {}

    def surveys(self, actor: sqlite3.Row, query: str = "", status: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = (
            "SELECT s.*,u.full_name AS created_by_name,COUNT(r.id) AS response_count "
            "FROM surveys s LEFT JOIN users u ON u.id=s.created_by "
            "LEFT JOIN survey_responses r ON r.survey_id=s.id"
        )
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(s.name LIKE ? OR s.description LIKE ?)")
            params.extend([needle, needle])
        if status:
            normalized = clean_text(status, 16).upper()
            if normalized not in {"DRAFT", "PUBLISHED", "CLOSED"}:
                raise AppError(400, "VALIDATION_ERROR", "survey status is invalid")
            filters.append("s.status=?")
            params.append(normalized)
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " GROUP BY s.id ORDER BY s.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def _survey(self, actor: sqlite3.Row, survey_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(survey_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "survey id must be numeric") from exc
        row = self.db.execute("SELECT * FROM surveys WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "SURVEY_NOT_FOUND", "survey not found")
        return row

    def survey_detail(self, actor: sqlite3.Row, survey_id: Any) -> Dict[str, Any]:
        survey = self._survey(actor, survey_id)
        pages = rows_dict(self.db.execute("SELECT * FROM survey_pages WHERE survey_id=? ORDER BY position,id", (survey["id"],)).fetchall())
        for page in pages:
            questions = rows_dict(self.db.execute("SELECT * FROM survey_questions WHERE page_id=? ORDER BY position,id", (page["id"],)).fetchall())
            for question in questions:
                try:
                    question["options"] = json.loads(question.pop("options_json") or "[]")
                except (TypeError, ValueError):
                    question["options"] = []
            page["questions"] = questions
        result = row_dict(survey) or {}
        creator = self.db.execute("SELECT full_name FROM users WHERE id=?", (survey["created_by"],)).fetchone()
        result["created_by_name"] = creator["full_name"] if creator else None
        result["pages"] = pages
        result["response_count"] = self.db.execute("SELECT COUNT(*) FROM survey_responses WHERE survey_id=?", (survey["id"],)).fetchone()[0]
        return result

    def add_survey(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        name = clean_text(payload.get("name"), 240)
        status = clean_text(payload.get("status") or "DRAFT", 16).upper()
        if not name or status not in {"DRAFT", "PUBLISHED", "CLOSED"}:
            raise AppError(400, "VALIDATION_ERROR", "name and a valid survey status are required")
        due_date = self._optional_date(payload.get("due_date"), "due_date")
        cur = self.db.execute("INSERT INTO surveys(name,due_date,created_by,status,description) VALUES(?,?,?,?,?)", (name, due_date, actor["id"], status, clean_text(payload.get("description", ""), 2000)))
        self.db.execute("INSERT INTO survey_pages(survey_id,title,description,position) VALUES(?,?,?,?)", (cur.lastrowid, "Trang 1", "", 0))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "survey", cur.lastrowid, {"status": status})
        return self.survey_detail(actor, cur.lastrowid)

    def update_survey(self, actor: sqlite3.Row, survey_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._survey(actor, survey_id)
        name = clean_text(payload.get("name", current["name"]), 240)
        status = clean_text(payload.get("status", current["status"]), 16).upper()
        if not name or status not in {"DRAFT", "PUBLISHED", "CLOSED"}:
            raise AppError(400, "VALIDATION_ERROR", "name and a valid survey status are required")
        due_date = self._optional_date(payload.get("due_date", current["due_date"]), "due_date")
        self.db.execute("UPDATE surveys SET name=?,due_date=?,status=?,description=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (name, due_date, status, clean_text(payload.get("description", current["description"]), 2000), current["id"]))
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "survey", current["id"], {"status": status})
        return self.survey_detail(actor, current["id"])

    def add_survey_page(self, actor: sqlite3.Row, survey_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        survey = self._survey(actor, survey_id)
        title = clean_text(payload.get("title", ""), 240)
        position = self._integer(payload.get("position", 0), "position", minimum=0)
        cur = self.db.execute("INSERT INTO survey_pages(survey_id,title,description,position) VALUES(?,?,?,?)", (survey["id"], title, clean_text(payload.get("description", ""), 2000), position))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "survey_page", cur.lastrowid, {"survey_id": survey["id"]})
        return self.survey_detail(actor, survey["id"])

    def update_survey_page(self, actor: sqlite3.Row, page_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(page_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "survey page id must be numeric") from exc
        current = self.db.execute("SELECT * FROM survey_pages WHERE id=?", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "SURVEY_PAGE_NOT_FOUND", "survey page not found")
        position = self._integer(payload.get("position", current["position"]), "position", minimum=0)
        self.db.execute("UPDATE survey_pages SET title=?,description=?,position=? WHERE id=?", (clean_text(payload.get("title", current["title"]), 240), clean_text(payload.get("description", current["description"]), 2000), position, current["id"]))
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "survey_page", current["id"], {"survey_id": current["survey_id"]})
        return self.survey_detail(actor, current["survey_id"])

    @staticmethod
    def _question_options(value: Any) -> str:
        if value in (None, ""):
            return "[]"
        if isinstance(value, str):
            try:
                parsed = json.loads(value)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "options must be a JSON array") from exc
        else:
            parsed = value
        if not isinstance(parsed, list) or any(not isinstance(item, str) for item in parsed):
            raise AppError(400, "VALIDATION_ERROR", "options must be an array of strings")
        return json.dumps([clean_text(item, 240) for item in parsed], ensure_ascii=False)

    def add_survey_question(self, actor: sqlite3.Row, page_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_page = int(page_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "survey page id must be numeric") from exc
        page = self.db.execute("SELECT * FROM survey_pages WHERE id=?", (parsed_page,)).fetchone()
        if page is None:
            raise AppError(404, "SURVEY_PAGE_NOT_FOUND", "survey page not found")
        kind = clean_text(payload.get("kind"), 16).upper()
        if kind not in {"INPUT", "CHECKBOX", "DROPDOWN", "COMMENT", "RATING", "IMAGE"}:
            raise AppError(400, "VALIDATION_ERROR", "question kind is invalid")
        label = clean_text(payload.get("label"), 500)
        if not label:
            raise AppError(400, "VALIDATION_ERROR", "question label is required")
        position = self._integer(payload.get("position", 0), "position", minimum=0)
        required = 1 if payload.get("required") in (True, 1, "1", "true", "TRUE") else 0
        options_json = self._question_options(payload.get("options", payload.get("options_json")))
        cur = self.db.execute("INSERT INTO survey_questions(page_id,kind,label,options_json,position,required) VALUES(?,?,?,?,?,?)", (page["id"], kind, label, options_json, position, required))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "survey_question", cur.lastrowid, {"page_id": page["id"], "kind": kind})
        return self.survey_detail(actor, page["survey_id"])

    def update_survey_question(self, actor: sqlite3.Row, question_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(question_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "survey question id must be numeric") from exc
        current = self.db.execute("SELECT q.*,p.survey_id FROM survey_questions q JOIN survey_pages p ON p.id=q.page_id WHERE q.id=?", (parsed_id,)).fetchone()
        if current is None:
            raise AppError(404, "SURVEY_QUESTION_NOT_FOUND", "survey question not found")
        kind = clean_text(payload.get("kind", current["kind"]), 16).upper()
        label = clean_text(payload.get("label", current["label"]), 500)
        if kind not in {"INPUT", "CHECKBOX", "DROPDOWN", "COMMENT", "RATING", "IMAGE"} or not label:
            raise AppError(400, "VALIDATION_ERROR", "question label and kind are required")
        position = self._integer(payload.get("position", current["position"]), "position", minimum=0)
        required = 1 if payload.get("required", current["required"]) in (True, 1, "1", "true", "TRUE") else 0
        options_json = self._question_options(payload.get("options", payload.get("options_json", current["options_json"])))
        self.db.execute("UPDATE survey_questions SET kind=?,label=?,options_json=?,position=?,required=? WHERE id=?", (kind, label, options_json, position, required, current["id"]))
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "survey_question", current["id"], {"page_id": current["page_id"], "kind": kind})
        return self.survey_detail(actor, current["survey_id"])

    def survey_responses(self, actor: sqlite3.Row, survey_id: Any) -> List[Dict[str, Any]]:
        survey = self._survey(actor, survey_id)
        rows = self.db.execute("SELECT id,survey_id,respondent_name,respondent_role,answers_json,submitted_at FROM survey_responses WHERE survey_id=? ORDER BY id DESC", (survey["id"],)).fetchall()
        result: List[Dict[str, Any]] = []
        for row in rows:
            item = row_dict(row) or {}
            try:
                item["answers"] = json.loads(item.pop("answers_json") or "{}")
            except (TypeError, ValueError):
                item["answers"] = {}
            result.append(item)
        return result

    def add_survey_response(self, actor: sqlite3.Row, survey_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        survey = self._survey(actor, survey_id)
        if survey["status"] == "CLOSED":
            raise AppError(409, "SURVEY_CLOSED", "survey is closed")
        respondent_name = clean_text(payload.get("respondent_name") or actor["full_name"], 160)
        respondent_role = clean_text(payload.get("respondent_role") or actor["role"], 40)
        answers = payload.get("answers", {})
        if not isinstance(answers, dict):
            raise AppError(400, "VALIDATION_ERROR", "answers must be an object")
        # Keep response keys bounded to the local builder's question IDs and
        # enforce the semantics exposed by the local builder controls.  The
        # reference private validation contract is still UNKNOWN; these are
        # explicit local invariants, not claims about the reference backend.
        detail = self.survey_detail(actor, survey["id"])
        questions = {
            str(question["id"]): question
            for page in detail["pages"]
            for question in page["questions"]
        }
        question_ids = set(questions)
        unknown = sorted(set(str(key) for key in answers) - question_ids)
        if unknown:
            raise AppError(400, "VALIDATION_ERROR", "answers contain unknown question ids")
        normalized_answers = {str(key): value for key, value in answers.items()}
        for question_id, question in questions.items():
            value = normalized_answers.get(question_id)
            blank = value is None or (isinstance(value, str) and not value.strip()) or (isinstance(value, list) and not value)
            if question["required"] and blank:
                raise AppError(400, "VALIDATION_ERROR", f"answer for question {question_id} is required")
            if blank:
                continue
            if question["kind"] == "RATING":
                try:
                    rating = float(value)
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", f"answer for question {question_id} must be a rating from 1 to 5") from exc
                if rating < 1 or rating > 5:
                    raise AppError(400, "VALIDATION_ERROR", f"answer for question {question_id} must be a rating from 1 to 5")
            if question["kind"] == "DROPDOWN" and question["options"] and value not in question["options"]:
                raise AppError(400, "VALIDATION_ERROR", f"answer for question {question_id} is not a valid option")
        cur = self.db.execute(
            "INSERT INTO survey_responses(survey_id,respondent_name,respondent_role,answers_json) VALUES(?,?,?,?)",
            (survey["id"], respondent_name, respondent_role, json.dumps(normalized_answers, ensure_ascii=False, sort_keys=True)),
        )
        self.db.execute("UPDATE surveys SET completed_count=completed_count+1,updated_at=CURRENT_TIMESTAMP WHERE id=?", (survey["id"],))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "survey_response", cur.lastrowid, {"survey_id": survey["id"]})
        return self.survey_detail(actor, survey["id"])

    def call_history(self, actor: sqlite3.Row, query: str = "", status: str = "", call_type: str = "", party_role: str = "", staff_name: str = "", date_from: str = "", date_to: str = "") -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        sql = "SELECT h.*,s.student_code AS linked_student_code,s.full_name AS linked_student_name,pc.customer_code AS linked_customer_code,pc.full_name AS linked_customer_name FROM call_history h LEFT JOIN students s ON s.id=h.student_id LEFT JOIN potential_customers pc ON pc.id=h.potential_customer_id"
        filters: List[str] = []
        params: List[Any] = []
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(h.phone LIKE ? OR h.full_name LIKE ? OR h.note LIKE ? OR h.recording_ref LIKE ? OR s.full_name LIKE ? OR pc.full_name LIKE ? OR s.student_code LIKE ? OR pc.customer_code LIKE ?)")
            params.extend([needle] * 8)
        for field, value in (("status", status), ("call_type", call_type), ("party_role", party_role), ("staff_name", staff_name)):
            if value:
                filters.append(f"h.{field} LIKE ?")
                params.append("%" + clean_text(value, 120) + "%")
        start, end = self._date_range(date_from, date_to)
        if start:
            filters.append("h.called_at>=?")
            params.append(start + " 00:00")
        if end:
            filters.append("h.called_at<=?")
            params.append(end + " 23:59")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY COALESCE(h.called_at, h.created_at) DESC, h.id DESC"
        return rows_dict(self.db.execute(sql, params).fetchall())

    def _call_links(self, payload: Dict[str, Any], current: Optional[sqlite3.Row] = None) -> Tuple[Optional[int], Optional[int]]:
        raw_student = payload.get("student_id", current["student_id"] if current is not None else None)
        raw_customer = payload.get("potential_customer_id", current["potential_customer_id"] if current is not None else None)
        student_id = None if raw_student in (None, "") else self._integer(raw_student, "student_id", minimum=1)
        customer_id = None if raw_customer in (None, "") else self._integer(raw_customer, "potential_customer_id", minimum=1)
        if student_id is not None and customer_id is not None:
            raise AppError(400, "VALIDATION_ERROR", "a call can link to a student or a potential customer, not both")
        if student_id is not None and self.db.execute("SELECT 1 FROM students WHERE id=?", (student_id,)).fetchone() is None:
            raise AppError(404, "STUDENT_NOT_FOUND", "linked student not found")
        if customer_id is not None and self.db.execute("SELECT 1 FROM potential_customers WHERE id=? AND deleted_at IS NULL", (customer_id,)).fetchone() is None:
            raise AppError(404, "POTENTIAL_CUSTOMER_NOT_FOUND", "linked potential customer not found")
        return student_id, customer_id

    def _call_record(self, actor: sqlite3.Row, call_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(call_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "call history id must be numeric") from exc
        row = self.db.execute("SELECT * FROM call_history WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "CALL_HISTORY_NOT_FOUND", "call history record not found")
        return row

    def add_call_record(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        full_name = clean_text(payload.get("full_name"), 160)
        if not full_name:
            raise AppError(400, "VALIDATION_ERROR", "full_name is required")
        called_at = clean_text(payload.get("called_at", ""), 32)
        if called_at:
            try:
                dt.datetime.strptime(called_at, "%Y-%m-%d %H:%M")
            except ValueError as exc:
                raise AppError(400, "VALIDATION_ERROR", "called_at must be YYYY-MM-DD HH:MM") from exc
        duration = self._integer(payload.get("duration_seconds"), "duration_seconds", minimum=0)
        student_id, customer_id = self._call_links(payload)
        cur = self.db.execute(
            "INSERT INTO call_history(student_id,potential_customer_id,phone,full_name,party_role,call_type,staff_name,note,status,duration_seconds,recording_ref,called_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (student_id, customer_id, clean_text(payload.get("phone", ""), 40), full_name, clean_text(payload.get("party_role", ""), 80),
             clean_text(payload.get("call_type", ""), 80), clean_text(payload.get("staff_name", actor["full_name"]), 160),
             clean_text(payload.get("note", ""), 2000), clean_text(payload.get("status", ""), 80), duration,
             clean_text(payload.get("recording_ref", ""), 240), called_at or None),
        )
        self.db.commit()
        self.audit(actor["id"], "CREATE", "call_history", cur.lastrowid, {"status": clean_text(payload.get("status", ""), 80)})
        return row_dict(self.db.execute("SELECT * FROM call_history WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def update_call_record(self, actor: sqlite3.Row, call_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._call_record(actor, call_id)
        full_name = clean_text(payload.get("full_name", current["full_name"]), 160)
        if not full_name:
            raise AppError(400, "VALIDATION_ERROR", "full_name is required")
        called_at = clean_text(payload.get("called_at", current["called_at"] or ""), 32)
        if called_at:
            try:
                dt.datetime.strptime(called_at, "%Y-%m-%d %H:%M")
            except ValueError as exc:
                raise AppError(400, "VALIDATION_ERROR", "called_at must be YYYY-MM-DD HH:MM") from exc
        duration = self._integer(payload.get("duration_seconds", current["duration_seconds"]), "duration_seconds", minimum=0)
        student_id, customer_id = self._call_links(payload, current)
        self.db.execute(
            "UPDATE call_history SET student_id=?,potential_customer_id=?,phone=?,full_name=?,party_role=?,call_type=?,staff_name=?,note=?,status=?,duration_seconds=?,recording_ref=?,called_at=? WHERE id=?",
            (student_id, customer_id, clean_text(payload.get("phone", current["phone"]), 40), full_name, clean_text(payload.get("party_role", current["party_role"]), 80),
             clean_text(payload.get("call_type", current["call_type"]), 80), clean_text(payload.get("staff_name", current["staff_name"]), 160),
             clean_text(payload.get("note", current["note"]), 2000), clean_text(payload.get("status", current["status"]), 80), duration,
             clean_text(payload.get("recording_ref", current["recording_ref"]), 240), called_at or None, current["id"]),
        )
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "call_history", current["id"], {"status": clean_text(payload.get("status", current["status"]), 80)})
        return row_dict(self.db.execute("SELECT * FROM call_history WHERE id=?", (current["id"],)).fetchone()) or {}

    def _customer_test(self, actor: sqlite3.Row, test_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(test_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "customer test id must be numeric") from exc
        row = self.db.execute("SELECT * FROM customer_tests WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "CUSTOMER_TEST_NOT_FOUND", "customer test not found")
        return row

    def update_customer_test(self, actor: sqlite3.Row, test_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._customer_test(actor, test_id)
        customer_name = clean_text(payload.get("customer_name", current["customer_name"]), 120)
        test_date = self._date(payload.get("test_date", current["test_date"]), "test_date")
        score = self._number(payload.get("score", current["score"]), "score", minimum=0, maximum=10)
        status = clean_text(payload.get("status") or ("SCORED" if score is not None else current["status"]), 16).upper()
        confirmation_status = clean_text(payload.get("confirmation_status", current["confirmation_status"]), 16).upper()
        if not customer_name or status not in {"BOOKED", "SCORED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "customer_name and a valid status are required")
        if confirmation_status not in {"", "CONFIRMED"}:
            raise AppError(400, "VALIDATION_ERROR", "confirmation_status is invalid")
        if status == "SCORED" and score is None:
            raise AppError(400, "VALIDATION_ERROR", "score is required when status is SCORED")
        self.db.execute(
            "UPDATE customer_tests SET customer_name=?,parent_name=?,test_date=?,score=?,sales_owner=?,note=?,status=?,confirmation_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
            (customer_name, clean_text(payload.get("parent_name", current["parent_name"]), 120), test_date, score,
             clean_text(payload.get("sales_owner", current["sales_owner"]), 120), clean_text(payload.get("note", current["note"]), 1000), status, confirmation_status, current["id"]),
        )
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "customer_test", current["id"], {"status": status, "score": score, "confirmation_status": confirmation_status})
        return row_dict(self.db.execute("SELECT * FROM customer_tests WHERE id=?", (current["id"],)).fetchone()) or {}

    def delete_customer_test(self, actor: sqlite3.Row, test_id: Any) -> Dict[str, Any]:
        current = self._customer_test(actor, test_id)
        self.db.execute("DELETE FROM customer_tests WHERE id=?", (current["id"],))
        self.db.commit()
        self.audit(actor["id"], "DELETE", "customer_test", current["id"], {})
        return {"id": current["id"], "deleted": True}

    def _pending_enrollment(self, actor: sqlite3.Row, enrollment_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(enrollment_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "pending enrollment id must be numeric") from exc
        row = self.db.execute("SELECT * FROM pending_enrollments WHERE id=?", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "PENDING_ENROLLMENT_NOT_FOUND", "pending enrollment not found")
        return row

    def update_pending_enrollment(self, actor: sqlite3.Row, enrollment_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._pending_enrollment(actor, enrollment_id)
        customer_name = clean_text(payload.get("customer_name", current["customer_name"]), 120)
        if not customer_name:
            raise AppError(400, "VALIDATION_ERROR", "customer_name is required")
        course_id = payload.get("course_id", current["course_id"])
        if course_id in (None, ""):
            course_id = None
        else:
            try:
                course_id = int(course_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
            if self.db.execute("SELECT 1 FROM courses WHERE id=? AND active=1", (course_id,)).fetchone() is None:
                raise AppError(404, "COURSE_NOT_FOUND", "course not found")
        status = clean_text(payload.get("status") or current["status"], 16).upper()
        if status not in {"WAITING", "ASSIGNED", "CANCELLED"}:
            raise AppError(400, "VALIDATION_ERROR", "status is invalid")
        self.db.execute(
            "UPDATE pending_enrollments SET customer_name=?,phone=?,course_id=?,preferred_day=?,preferred_session=?,status=?,notes=?,updated_at=? WHERE id=?",
            (customer_name, clean_text(payload.get("phone", current["phone"]), 40), course_id,
             clean_text(payload.get("preferred_day", current["preferred_day"]), 80), clean_text(payload.get("preferred_session", current["preferred_session"]), 80),
             status, clean_text(payload.get("notes", current["notes"]), 1000), dt.datetime.now(dt.timezone.utc).isoformat(timespec="microseconds"), current["id"]),
        )
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "pending_enrollment", current["id"], {"status": status})
        return row_dict(self.db.execute("SELECT * FROM pending_enrollments WHERE id=?", (current["id"],)).fetchone()) or {}

    def cancel_pending_enrollment(self, actor: sqlite3.Row, enrollment_id: Any) -> None:
        current = self._pending_enrollment(actor, enrollment_id)
        self.db.execute("UPDATE pending_enrollments SET status='CANCELLED',updated_at=? WHERE id=?", (dt.datetime.now(dt.timezone.utc).isoformat(timespec="microseconds"), current["id"]))
        self.db.commit()
        self.audit(actor["id"], "CANCEL", "pending_enrollment", current["id"], {})

    def delete_pending_enrollment(self, actor: sqlite3.Row, enrollment_id: Any, expected_updated_at: Any) -> Dict[str, Any]:
        current = self._pending_enrollment(actor, enrollment_id)
        token = require_delete_updated_at(current, expected_updated_at)
        with self.db:
            deleted = self.db.execute(
                "DELETE FROM pending_enrollments WHERE id=? AND updated_at=?", (current["id"], token),
            )
            if deleted.rowcount != 1:
                raise concurrency_conflict(current)
            self.audit(actor["id"], "DELETE", "pending_enrollment", current["id"], {}, commit=False)
        return {"id": current["id"], "deleted": True}

    def potential_customers(
        self,
        actor: sqlite3.Row,
        query: str = "",
        status: str = "",
        sale_owner: str = "",
        sale_assistant: str = "",
        source: str = "",
        scope: str = "",
    ) -> List[Dict[str, Any]]:
        """List all visible CRM prospects with the observed reference filters."""
        require_role(actor, "ADMIN", "STAFF")
        sql = "SELECT * FROM potential_customers"
        filters: List[str] = ["deleted_at IS NULL"]
        params: List[Any] = []
        scope = clean_text(scope, 24).lower()
        if scope not in {"", "sale"}:
            raise AppError(400, "VALIDATION_ERROR", "potential customer scope is invalid")
        scoped_ids = self.scoped_entity_ids(actor, "potential_customer")
        if scoped_ids is not None:
            if not scoped_ids:
                filters.append("1=0")
            else:
                marks = ",".join("?" for _ in scoped_ids)
                filters.append(f"id IN ({marks})")
                params.extend(sorted(scoped_ids))
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(customer_code LIKE ? OR full_name LIKE ? OR phone LIKE ? OR email LIKE ? OR interest LIKE ? OR note LIKE ?)")
            params.extend([needle] * 6)
        if status:
            status = clean_text(status, 24).upper()
            if status not in {"NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"}:
                raise AppError(400, "VALIDATION_ERROR", "potential customer status is invalid")
            filters.append("status=?")
            params.append(status)
        for field, value, limit in (("sale_owner", sale_owner, 120), ("sale_assistant", sale_assistant, 120), ("source", source, 120)):
            if value:
                filters.append(f"{field} LIKE ?")
                params.append("%" + clean_text(value, limit) + "%")
        if filters:
            sql += " WHERE " + " AND ".join(filters)
        sql += " ORDER BY id DESC"
        rows = rows_dict(self.db.execute(sql, params).fetchall())
        legacy_owner_lookup = self._legacy_sale_owner_lookup(self._crm_tenant_id(actor))
        for row in rows:
            if row.get("sale_owner_user_id") in (None, "") and row.get("sale_owner"):
                row["sale_owner_user_id"] = self._legacy_sale_owner_user_id(row["sale_owner"], legacy_owner_lookup)
        return rows

    def potential_customer_summary(self, actor: sqlite3.Row, scope: str = "") -> Dict[str, Any]:
        """Return visible-prospect status counts and local successful-care events.

        Each matching follow-up is counted once; one prospect can contribute
        multiple successful-care events.
        """
        require_role(actor, "ADMIN", "STAFF")
        scope = clean_text(scope, 24).lower()
        if scope not in {"", "sale"}:
            raise AppError(400, "VALIDATION_ERROR", "potential customer scope is invalid")
        filters = ["deleted_at IS NULL"]
        params: List[Any] = []
        scoped_ids = self.scoped_entity_ids(actor, "potential_customer")
        if scoped_ids is not None:
            if not scoped_ids:
                filters.append("1=0")
            else:
                marks = ",".join("?" for _ in scoped_ids)
                filters.append(f"id IN ({marks})")
                params.extend(sorted(scoped_ids))
        where = " AND ".join(filters)
        rows = self.db.execute(
            f"SELECT status,COUNT(*) AS count FROM potential_customers WHERE {where} GROUP BY status", params
        ).fetchall()
        total = int(self.db.execute(
            f"SELECT COUNT(*) FROM potential_customers WHERE {where}", params
        ).fetchone()[0])
        counts = {str(row["status"]): int(row["count"]) for row in rows}
        successful = int(self.db.execute(
            "SELECT COUNT(*) FROM potential_customer_followups "
            "WHERE outcome=? AND potential_customer_id IN ("
            f"SELECT id FROM potential_customers WHERE {where})",
            ("Chăm sóc thành công", *params),
        ).fetchone()[0])
        return {
            "total": total,
            "new": counts.get("NEW", 0),
            "contacted": counts.get("CONTACTED", 0),
            "successful": successful,
            "cancelled": counts.get("LOST", 0),
            "by_status": counts,
        }

    def _potential_customer(self, actor: sqlite3.Row, customer_id: Any) -> sqlite3.Row:
        require_role(actor, "ADMIN", "STAFF")
        try:
            parsed_id = int(customer_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "potential customer id must be numeric") from exc
        row = self.db.execute("SELECT * FROM potential_customers WHERE id=? AND deleted_at IS NULL", (parsed_id,)).fetchone()
        if row is None:
            raise AppError(404, "POTENTIAL_CUSTOMER_NOT_FOUND", "potential customer not found")
        self.require_entity_scope(actor, "potential_customer", parsed_id)
        return row

    @staticmethod
    def _crm_owner_token(value: Any) -> str:
        return " ".join(str(value or "").strip().split()).casefold()

    def _crm_tenant_id(self, actor: sqlite3.Row) -> Optional[int]:
        branch_actor = self.branch_actor(actor)
        return int(branch_actor.tenant_id) if branch_actor is not None else None

    def _active_sale_owner_users(self, tenant_id: Optional[int] = None) -> List[sqlite3.Row]:
        query = (
            "SELECT id,username,full_name,role,permissions_json FROM users "
            "WHERE role='STAFF' AND active=1"
        )
        params: tuple[Any, ...] = ()
        if tenant_id is not None:
            query += " AND EXISTS (SELECT 1 FROM bm_entity_scopes scope " \
                     "WHERE scope.entity='staff' AND scope.entity_id=users.id AND scope.tenant_id=?)"
            params = (int(tenant_id),)
        rows = self.db.execute(query + " ORDER BY full_name,id", params).fetchall()
        return [row for row in rows if "Nhân viên sale" in staff_permission_groups(row)]

    def crm_sale_owner_options(self, actor: sqlite3.Row) -> List[Dict[str, Any]]:
        require_role(actor, "ADMIN", "STAFF")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng")
        return [{"id": int(row["id"]), "full_name": str(row["full_name"] or ""), "username": str(row["username"] or "")}
                for row in self._active_sale_owner_users(self._crm_tenant_id(actor))]

    def _legacy_sale_owner_lookup(self, tenant_id: Optional[int] = None) -> Dict[str, Optional[int]]:
        candidates: Dict[str, set[int]] = {}
        for row in self._active_sale_owner_users(tenant_id):
            for label in (row["full_name"], row["username"]):
                token = self._crm_owner_token(label)
                if token:
                    candidates.setdefault(token, set()).add(int(row["id"]))
        return {token: next(iter(ids)) if len(ids) == 1 else None for token, ids in candidates.items()}

    def _legacy_sale_owner_user_id(
        self, owner_label: Any, lookup: Optional[Mapping[str, Optional[int]]] = None, *, tenant_id: Optional[int] = None,
    ) -> Optional[int]:
        """Resolve historical display names only when Unicode matching is unique."""
        owner = self._crm_owner_token(owner_label)
        if not owner:
            return None
        return (lookup if lookup is not None else self._legacy_sale_owner_lookup(tenant_id)).get(owner)

    def _sale_owner_user(self, value: Any, actor: Optional[sqlite3.Row] = None) -> Optional[sqlite3.Row]:
        if value in (None, ""):
            return None
        try:
            owner_id = int(value)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "sale_owner_user_id must identify an active staff account") from exc
        tenant_id = self._crm_tenant_id(actor) if actor is not None else None
        row = next((item for item in self._active_sale_owner_users(tenant_id) if int(item["id"]) == owner_id), None)
        if row is None:
            raise AppError(400, "VALIDATION_ERROR", "Tài khoản phụ trách phải là nhân viên sale đang hoạt động")
        return row

    def _require_potential_customer_owner(self, actor: sqlite3.Row, customer: Mapping[str, Any]) -> None:
        """Keep writes to assigned CRM prospects with their current owner.

        Reassignment is a separate CRM-manager operation. A manager does not
        gain care rights over another Sale's assigned prospect. Other staff
        may continue working an unassigned record, while an assigned record
        is writable only by its resolved Sale owner.
        Reads deliberately remain governed by the existing route and branch
        scope; this helper protects writes only.
        """
        if actor["role"] != "STAFF":
            return
        stored_owner_id = customer["sale_owner_user_id"] if "sale_owner_user_id" in customer.keys() else None
        tenant_id = self._crm_tenant_id(actor)
        owner_id = int(stored_owner_id) if stored_owner_id not in (None, "") else self._legacy_sale_owner_user_id(customer["sale_owner"], tenant_id=tenant_id)
        if stored_owner_id in (None, "") and not self._crm_owner_token(customer["sale_owner"]):
            return
        if owner_id is None or owner_id != int(actor["id"]):
            raise AppError(403, "PROSPECT_NOT_ASSIGNED", "Chỉ nhân viên sale đang phụ trách mới được chăm sóc khách hàng này")

    def _potential_customer_owner_for_create(self, actor: sqlite3.Row, payload: Mapping[str, Any]) -> Tuple[str, Optional[int]]:
        owner_user = self._sale_owner_user(payload.get("sale_owner_user_id"), actor)
        owner = clean_text(payload.get("sale_owner"), 120)
        if owner_user is not None:
            if owner and self._crm_owner_token(owner) not in {
                self._crm_owner_token(owner_user["full_name"]),
                self._crm_owner_token(owner_user["username"]),
            }:
                raise AppError(400, "VALIDATION_ERROR", "Tên và tài khoản nhân viên phụ trách không khớp")
            owner = clean_text(owner_user["full_name"], 120)
        elif owner:
            resolved = self._legacy_sale_owner_user_id(owner, tenant_id=self._crm_tenant_id(actor))
            if resolved is not None:
                owner_user = self._sale_owner_user(resolved, actor)
                owner = clean_text(owner_user["full_name"], 120)
            else:
                raise AppError(400, "VALIDATION_ERROR", "Hãy chọn nhân viên sale từ danh sách để lưu đúng tài khoản phụ trách")
        groups = staff_permission_groups(actor) if actor["role"] == "STAFF" else ()
        is_sale_only_for_assignment = actor["role"] == "STAFF" and "Nhân viên sale" in groups and "Quản lý khách hàng tiềm năng" not in groups
        if is_sale_only_for_assignment:
            if owner_user is not None and int(owner_user["id"]) != int(actor["id"]):
                raise AppError(403, "PROSPECT_NOT_ASSIGNED", "Nhân viên sale chỉ được tạo hồ sơ do mình phụ trách")
            if owner and owner_user is None and self._crm_owner_token(owner) not in {
                self._crm_owner_token(actor["full_name"]), self._crm_owner_token(actor["username"])
            }:
                raise AppError(403, "PROSPECT_NOT_ASSIGNED", "Nhân viên sale chỉ được tạo hồ sơ do mình phụ trách")
            owner_user = self._sale_owner_user(actor["id"], actor)
            owner = clean_text(actor["full_name"], 120) or clean_text(actor["username"], 120)
        return owner, int(owner_user["id"]) if owner_user is not None else None

    def potential_customer_detail(self, actor: sqlite3.Row, customer_id: Any) -> Dict[str, Any]:
        row = self._potential_customer(actor, customer_id)
        followups = self.db.execute(
            "SELECT f.*,u.full_name AS created_by_name FROM potential_customer_followups f "
            "JOIN users u ON u.id=f.created_by WHERE f.potential_customer_id=? ORDER BY f.id DESC",
            (row["id"],),
        ).fetchall()
        result = row_dict(row) or {}
        if result.get("sale_owner_user_id") in (None, "") and result.get("sale_owner"):
            result["sale_owner_user_id"] = self._legacy_sale_owner_user_id(
                result["sale_owner"], tenant_id=self._crm_tenant_id(actor),
            )
        result["followups"] = rows_dict(followups)
        return result

    def add_potential_customer(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        full_name = clean_text(payload.get("full_name"), 120)
        if not full_name:
            raise AppError(400, "VALIDATION_ERROR", "full_name is required")
        status = clean_text(payload.get("status") or "NEW", 24).upper()
        if status not in {"NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"}:
            raise AppError(400, "VALIDATION_ERROR", "potential customer status is invalid")
        requested_code = clean_text(payload.get("customer_code"), 32).upper()
        if requested_code:
            code = requested_code
        else:
            next_id = int(self.db.execute("SELECT COALESCE(MAX(id),0)+1 FROM potential_customers").fetchone()[0])
            code = f"KH-TIEM-{next_id:06d}"
        next_follow_up_at = follow_up_datetime(payload.get("next_follow_up_at"))
        date_of_birth = self._optional_date(payload.get("date_of_birth"), "date_of_birth")
        test_appointment = self._optional_date(payload.get("test_appointment"), "test_appointment")
        test_score = self._number(payload.get("test_score"), "test_score", minimum=0, maximum=10)
        sale_owner, sale_owner_user_id = self._potential_customer_owner_for_create(actor, payload)
        # CRM writes follow the selected branch contract. Never invent a
        # branch or silently fall back to the first branch in production.
        branch_id = self.resolve_branch_id(actor, payload.get("branch_id"))
        if branch_id is None:
            raise AppError(409, "BRANCH_REQUIRED", "select a branch before creating a potential customer")
        branch_row = self.db.execute(
            "SELECT name FROM bm_branches WHERE id=? AND status='active'", (branch_id,)
        ).fetchone()
        branch_label = clean_text(payload.get("branch"), 120) or (str(branch_row["name"]) if branch_row else "")
        try:
            cur = self.db.execute(
                "INSERT INTO potential_customers(customer_code,full_name,phone,email,parent_name,parent_phone,parent_email,source,status,sale_owner,sale_owner_user_id,sale_assistant,interest,note,date_of_birth,branch,tag,care_course,interested_course,test_appointment,test_score,trial_status,care_progress,last_contact_at,next_follow_up_at,branch_id) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (code, full_name, clean_text(payload.get("phone", ""), 40), clean_text(payload.get("email", ""), 254).lower(),
                 clean_text(payload.get("parent_name", ""), 120), clean_text(payload.get("parent_phone", ""), 40), clean_text(payload.get("parent_email", ""), 254).lower(),
                 clean_text(payload.get("source", ""), 120), status, sale_owner, sale_owner_user_id,
                 clean_text(payload.get("sale_assistant", ""), 120), clean_text(payload.get("interest", ""), 240),
                 clean_text(payload.get("note", ""), 1000), date_of_birth,
                 branch_label, clean_text(payload.get("tag", ""), 120),
                 clean_text(payload.get("care_course", ""), 160), clean_text(payload.get("interested_course", payload.get("interest", "")), 160),
                 test_appointment, test_score, clean_text(payload.get("trial_status", ""), 80), clean_text(payload.get("care_progress", ""), 80),
                 clean_text(payload.get("last_contact_at", ""), 40) or None, next_follow_up_at, branch_id),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_POTENTIAL_CUSTOMER", "customer code must be unique") from exc
        if branch_id is not None:
            branch_actor = self.branch_actor(actor)
            self.branch_store.map_entity(entity="potential_customer", entity_id=int(cur.lastrowid), tenant_id=branch_actor.tenant_id, branch_id=branch_id, commit=False)
        self.audit(actor["id"], "CREATE", "potential_customer", cur.lastrowid, {"customer_code": code, "status": status})
        self.db.commit()
        return self.potential_customer_detail(actor, cur.lastrowid)

    def update_potential_customer(self, actor: sqlite3.Row, customer_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._potential_customer(actor, customer_id)
        self._require_potential_customer_owner(actor, current)
        current_owner_id = current["sale_owner_user_id"]
        if current_owner_id in (None, ""):
            current_owner_id = self._legacy_sale_owner_user_id(current["sale_owner"], tenant_id=self._crm_tenant_id(actor))
        requested_owner = clean_text(payload.get("sale_owner", current["sale_owner"]), 120)
        requested_owner_id = current_owner_id
        if "sale_owner_user_id" in payload:
            requested_owner_row = self._sale_owner_user(payload.get("sale_owner_user_id"), actor)
            requested_owner_id = int(requested_owner_row["id"]) if requested_owner_row is not None else None
        if (
            self._crm_owner_token(requested_owner) != self._crm_owner_token(current["sale_owner"])
            or requested_owner_id != (int(current_owner_id) if current_owner_id not in (None, "") else None)
        ):
            raise AppError(403, "FORBIDDEN", "Đổi nhân viên phụ trách bằng thao tác Chuyển khách hàng")
        if actor["role"] == "STAFF" and "Quản lý khách hàng tiềm năng" not in staff_permission_groups(actor):
            requested_branch_label = clean_text(payload.get("branch", current["branch"]), 120)
            raw_branch_id = payload.get("branch_id", current["branch_id"])
            try:
                requested_branch_id = int(raw_branch_id) if raw_branch_id not in (None, "") else None
            except (TypeError, ValueError):
                requested_branch_id = None
            if (
                requested_branch_label != str(current["branch"] or "")
                or requested_branch_id != current["branch_id"]
            ):
                raise AppError(403, "FORBIDDEN", "only CRM managers can reassign a prospect")
        # UI forms mark full replacement explicitly; narrow legacy payloads
        # remain merge-safe PATCH-style writes for compatibility.
        version_token, updated_token = check_optimistic_conflict(current, payload, required_fields=("full_name", "customer_code", "status"))
        full_name = clean_text(payload.get("full_name", current["full_name"]), 120)
        code = clean_text(payload.get("customer_code", current["customer_code"]), 32).upper()
        status = clean_text(payload.get("status", current["status"]), 24).upper()
        if not full_name or not code or status not in {"NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"}:
            raise AppError(400, "VALIDATION_ERROR", "full_name, customer_code and a valid status are required")
        next_follow_up_at = follow_up_datetime(payload.get("next_follow_up_at", current["next_follow_up_at"] or ""))
        date_of_birth = self._optional_date(payload.get("date_of_birth", current["date_of_birth"] or ""), "date_of_birth")
        test_appointment = self._optional_date(payload.get("test_appointment", current["test_appointment"] or ""), "test_appointment")
        test_score = self._number(payload.get("test_score", current["test_score"]), "test_score", minimum=0, maximum=10)
        next_branch_id = self.resolve_branch_id(actor, payload.get("branch_id", current["branch_id"]))
        if next_branch_id is None:
            raise AppError(409, "BRANCH_REQUIRED", "select a branch before saving a potential customer")
        branch_row = self.db.execute(
            "SELECT name FROM bm_branches WHERE id=? AND status='active'", (next_branch_id,)
        ).fetchone()
        branch_label = clean_text(payload.get("branch"), 120) or (str(branch_row["name"]) if branch_row else str(current["branch"] or ""))
        try:
            params = [
                code, full_name, clean_text(payload.get("phone", current["phone"]), 40), clean_text(payload.get("email", current["email"]), 254).lower(),
                clean_text(payload.get("parent_name", current["parent_name"]), 120), clean_text(payload.get("parent_phone", current["parent_phone"]), 40), clean_text(payload.get("parent_email", current["parent_email"]), 254).lower(),
                clean_text(payload.get("source", current["source"]), 120), status, clean_text(payload.get("sale_owner", current["sale_owner"]), 120),
                clean_text(payload.get("sale_assistant", current["sale_assistant"]), 120), clean_text(payload.get("interest", current["interest"]), 240),
                clean_text(payload.get("note", current["note"]), 1000), date_of_birth, branch_label, clean_text(payload.get("tag", current["tag"]), 120),
                clean_text(payload.get("care_course", current["care_course"]), 160), clean_text(payload.get("interested_course", current["interested_course"] or current["interest"]), 160),
                test_appointment, test_score, clean_text(payload.get("trial_status", current["trial_status"]), 80), clean_text(payload.get("care_progress", current["care_progress"]), 80),
                clean_text(payload.get("last_contact_at", current["last_contact_at"] or ""), 40) or None, next_follow_up_at, next_branch_id, current["id"]
            ]
            predicate = "id=?"
            if version_token is not None:
                predicate += " AND version=?"; params.append(version_token)
            elif updated_token is not None:
                predicate += " AND updated_at=?"; params.append(updated_token)
            cur = self.db.execute(
                "UPDATE potential_customers SET customer_code=?,full_name=?,phone=?,email=?,parent_name=?,parent_phone=?,parent_email=?,source=?,status=?,sale_owner=?,sale_assistant=?,interest=?,note=?,date_of_birth=?,branch=?,tag=?,care_course=?,interested_course=?,test_appointment=?,test_score=?,trial_status=?,care_progress=?,last_contact_at=?,next_follow_up_at=?,branch_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE " + predicate,
                params,
            )
            if cur.rowcount != 1:
                raise concurrency_conflict(self._potential_customer(actor, current["id"]))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_POTENTIAL_CUSTOMER", "customer code must be unique") from exc
        self.audit(actor["id"], "UPDATE", "potential_customer", current["id"], {"status": status, "customer_code": code})
        branch_actor = self.branch_actor(actor)
        if branch_actor is not None:
            self.branch_store.map_entity(
                entity="potential_customer", entity_id=current["id"],
                tenant_id=branch_actor.tenant_id, branch_id=next_branch_id,
            )
        return self.potential_customer_detail(actor, current["id"])

    def bulk_transfer_potential_customers(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Reassign selected prospects and branch scope as one transaction.

        Prospect care-history rows remain attached because this updates the
        existing prospect records in place and never replaces their IDs.
        """
        require_role(actor, "ADMIN", "STAFF")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Quản lý khách hàng tiềm năng")
        if not isinstance(payload, dict):
            raise AppError(400, "VALIDATION_ERROR", "request body must be an object")
        unknown = sorted(set(payload) - {"ids", "sale_owner", "sale_owner_user_id", "branch_id"})
        if unknown:
            raise AppError(400, "VALIDATION_ERROR", "unknown fields: " + ", ".join(unknown))
        raw_ids = payload.get("ids")
        if not isinstance(raw_ids, list) or not raw_ids or len(raw_ids) > 900:
            raise AppError(400, "VALIDATION_ERROR", "select between 1 and 900 prospects")
        ids: List[int] = []
        for value in raw_ids:
            if isinstance(value, bool) or not re.fullmatch(r"[1-9]\d*", str(value)):
                raise AppError(400, "VALIDATION_ERROR", "prospect ids must be positive integers")
            ids.append(int(value))
        if len(set(ids)) != len(ids):
            raise AppError(400, "VALIDATION_ERROR", "prospect ids must be unique")
        owner_user = self._sale_owner_user(payload.get("sale_owner_user_id"), actor)
        owner = clean_text(payload.get("sale_owner"), 120)
        if owner_user is None and owner:
            owner_id = self._legacy_sale_owner_user_id(owner, tenant_id=self._crm_tenant_id(actor))
            if owner_id is not None:
                owner_user = self._sale_owner_user(owner_id, actor)
        if owner_user is None:
            raise AppError(400, "VALIDATION_ERROR", "Hãy chọn nhân viên sale từ danh sách để chuyển hồ sơ")
        if owner and self._crm_owner_token(owner) not in {
            self._crm_owner_token(owner_user["full_name"]), self._crm_owner_token(owner_user["username"])
        }:
            raise AppError(400, "VALIDATION_ERROR", "Tên và tài khoản nhân viên phụ trách không khớp")
        owner = clean_text(owner_user["full_name"], 120)
        owner_user_id = int(owner_user["id"])

        requested_branch = payload.get("branch_id")
        if requested_branch not in (None, ""):
            if isinstance(requested_branch, bool) or not re.fullmatch(r"[1-9]\d*", str(requested_branch)):
                raise AppError(400, "VALIDATION_ERROR", "branch_id must be a positive integer")
            requested_branch = int(requested_branch)
        else:
            requested_branch = None

        nested_transaction = self.db.in_transaction
        savepoint = "bulk_transfer_potential_customers"
        if nested_transaction:
            self.db.execute(f"SAVEPOINT {savepoint}")
        else:
            self.db.execute("BEGIN IMMEDIATE")
        try:
            branch_id = None
            branch_name = None
            if requested_branch is not None:
                branch_id = self.resolve_branch_id(actor, requested_branch)
                branch = self.db.execute(
                    "SELECT name FROM bm_branches WHERE id=? AND status='active'",
                    (branch_id,),
                ).fetchone()
                if branch is None:
                    raise AppError(409, "BRANCH_REQUIRED", "select an active branch before transferring prospects")
                branch_name = str(branch["name"])

            placeholders = ",".join("?" for _ in ids)
            current_rows = self.db.execute(
                f"SELECT id,sale_owner,sale_owner_user_id,branch,branch_id FROM potential_customers "
                f"WHERE deleted_at IS NULL AND id IN ({placeholders})",
                ids,
            ).fetchall()
            by_id = {int(row["id"]): row for row in current_rows}
            missing = [item for item in ids if item not in by_id]
            if missing:
                raise AppError(404, "POTENTIAL_CUSTOMER_NOT_FOUND", "one or more selected prospects are unavailable; nothing was changed")

            branch_actor = self.branch_actor(actor) if branch_id is not None else None
            for customer_id in ids:
                current = by_id[customer_id]
                self.require_entity_scope(actor, "potential_customer", customer_id)
                if branch_id is None:
                    self.db.execute(
                        "UPDATE potential_customers SET sale_owner=?,sale_owner_user_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP "
                        "WHERE id=? AND deleted_at IS NULL",
                        (owner, owner_user_id, customer_id),
                    )
                else:
                    self.db.execute(
                        "UPDATE potential_customers SET sale_owner=?,sale_owner_user_id=?,branch=?,branch_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP "
                        "WHERE id=? AND deleted_at IS NULL",
                        (owner, owner_user_id, branch_name, branch_id, customer_id),
                    )
                    if branch_actor is not None:
                        self.branch_store.map_entity(
                            entity="potential_customer", entity_id=customer_id,
                            tenant_id=branch_actor.tenant_id, branch_id=branch_id, commit=False,
                        )
                self.audit(actor["id"], "BULK_TRANSFER", "potential_customer", customer_id, {
                    "from_sale_owner": str(current["sale_owner"] or ""),
                    "from_sale_owner_user_id": current["sale_owner_user_id"],
                    "to_sale_owner": owner,
                    "to_sale_owner_user_id": owner_user_id,
                    "from_branch_id": current["branch_id"],
                    "to_branch_id": branch_id if branch_id is not None else current["branch_id"],
                }, commit=False)

            if nested_transaction:
                self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            else:
                self.db.commit()
        except Exception:
            if nested_transaction:
                self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
                self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            else:
                self.db.rollback()
            raise
        return {
            "count": len(ids),
            "ids": ids,
            "sale_owner": owner,
            "sale_owner_user_id": owner_user_id,
            "branch_id": branch_id,
            "branch": branch_name,
            "care_history_retained": True,
        }

    def delete_potential_customer(self, actor: sqlite3.Row, customer_id: Any) -> Dict[str, Any]:
        """Soft-delete an active prospect while preserving its care history."""
        current = self._potential_customer(actor, customer_id)
        self._require_potential_customer_owner(actor, current)
        self.db.execute(
            "UPDATE potential_customers SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL",
            (current["id"],),
        )
        self.audit(actor["id"], "DELETE", "potential_customer", current["id"], {"soft": True})
        self.db.commit()
        return {"id": current["id"], "deleted": True}

    def add_potential_followup(self, actor: sqlite3.Row, customer_id: Any, payload: Dict[str, Any]) -> Dict[str, Any]:
        current = self._potential_customer(actor, customer_id)
        self._require_potential_customer_owner(actor, current)
        action_type = clean_text(payload.get("action_type"), 24).upper()
        if action_type not in {"CALL", "MESSAGE", "NOTE", "APPOINTMENT"}:
            raise AppError(400, "VALIDATION_ERROR", "action_type is invalid")
        note = clean_text(payload.get("note", ""), 1000)
        if not note:
            raise AppError(400, "VALIDATION_ERROR", "follow-up note is required")
        next_follow_up_at = follow_up_datetime(payload.get("next_follow_up_at"))
        cur = self.db.execute(
            "INSERT INTO potential_customer_followups(potential_customer_id,action_type,outcome,note,next_follow_up_at,created_by) VALUES(?,?,?,?,?,?)",
            (current["id"], action_type, clean_text(payload.get("outcome", ""), 240), note,
             next_follow_up_at, actor["id"]),
        )
        self.db.execute(
            "UPDATE potential_customers SET last_contact_at=CURRENT_TIMESTAMP,next_follow_up_at=?,status=CASE WHEN status='NEW' THEN 'CONTACTED' ELSE status END,updated_at=CURRENT_TIMESTAMP WHERE id=?",
            (next_follow_up_at, current["id"]),
        )
        self.db.commit()
        self.audit(actor["id"], "FOLLOW_UP", "potential_customer", current["id"], {"action_type": action_type, "followup_id": cur.lastrowid})
        return self.potential_customer_detail(actor, current["id"])

    def care_appointments(
        self,
        actor: sqlite3.Row,
        query: str = "",
        action_type: str = "",
        sale_owner: str = "",
        date_from: str = "",
        date_to: str = "",
        appointment_status: str = "",
        scope: str = "",
    ) -> List[Dict[str, Any]]:
        """Return scheduled CRM care follow-ups.

        The reference exposes a separate care-appointment menu, while its
        private contract is not available in the current browser evidence.
        This local contract intentionally derives the screen only from the
        persisted ``next_follow_up_at`` value on an existing care record.
        It never invents a status or a reference API field.
        """
        require_role(actor, "ADMIN", "STAFF")
        scope = clean_text(scope, 16).lower()
        if scope not in {"", "crm", "sale"}:
            raise AppError(400, "VALIDATION_ERROR", "care appointment scope is invalid")
        start, end = self._date_range(date_from, date_to)
        sql = (
            "SELECT f.id,f.potential_customer_id,f.action_type,f.outcome,f.note,"
            "f.next_follow_up_at,f.created_at,f.created_by,"
            "p.customer_code,p.full_name,p.phone,p.email,p.source,p.status AS customer_status,"
            "p.sale_owner,p.sale_assistant,u.full_name AS created_by_name "
            "FROM potential_customer_followups f "
            "JOIN potential_customers p ON p.id=f.potential_customer_id "
            "JOIN users u ON u.id=f.created_by "
            "WHERE p.deleted_at IS NULL AND f.next_follow_up_at IS NOT NULL AND TRIM(f.next_follow_up_at) <> ''"
        )
        filters: List[str] = []
        params: List[Any] = []
        if scope == "sale":
            # Appointment ownership is broader than the 21-row Sale list
            # lens. Include every persisted prospect assigned to a sale so a
            # newly scheduled appointment is immediately visible; the list
            # page keeps its separate deterministic operational lens.
            filters.append("TRIM(p.sale_owner) <> ''")
        if query:
            needle = "%" + clean_text(query, 160) + "%"
            filters.append("(p.customer_code LIKE ? OR p.full_name LIKE ? OR p.phone LIKE ? OR p.email LIKE ? OR f.note LIKE ? OR f.outcome LIKE ?)")
            params.extend([needle] * 6)
        if action_type:
            action_type = clean_text(action_type, 24).upper()
            if action_type not in {"CALL", "MESSAGE", "NOTE", "APPOINTMENT"}:
                raise AppError(400, "VALIDATION_ERROR", "care appointment action_type is invalid")
            filters.append("f.action_type=?")
            params.append(action_type)
        if sale_owner:
            filters.append("p.sale_owner LIKE ?")
            params.append("%" + clean_text(sale_owner, 120) + "%")
        if start:
            filters.append("substr(f.next_follow_up_at,1,10)>=?")
            params.append(start)
        if end:
            filters.append("substr(f.next_follow_up_at,1,10)<=?")
            params.append(end)
        if filters:
            sql += " AND " + " AND ".join(filters)
        sql += " ORDER BY f.next_follow_up_at ASC, f.id DESC"
        rows = rows_dict(self.db.execute(sql, params).fetchall())

        # The reference exposes a user-facing appointment status while the
        # private API field is unavailable. Keep the local contract explicit:
        # status derives from the persisted follow-up outcome and never from a
        # fabricated zero/default.  Empty or booking outcomes remain pending;
        # only explicit completion/cancellation language changes the state.
        status_aliases = {
            "PENDING": "APPOINTMENT_PENDING",
            "CHUA XU LY": "APPOINTMENT_PENDING",
            "BOOKED": "APPOINTMENT_PENDING",
            "SCHEDULED": "APPOINTMENT_PENDING",
            "PROCESSED": "APPOINTMENT_PROCESSED",
            "DONE": "APPOINTMENT_PROCESSED",
            "COMPLETED": "APPOINTMENT_PROCESSED",
            "DA XU LY": "APPOINTMENT_PROCESSED",
            "ĐÃ XỬ LÝ": "APPOINTMENT_PROCESSED",
            "CANCELLED": "APPOINTMENT_CANCELLED",
            "CANCELED": "APPOINTMENT_CANCELLED",
            "HUY": "APPOINTMENT_CANCELLED",
            "DA HUY CUOC HEN": "APPOINTMENT_CANCELLED",
            "ĐÃ HỦY CUỘC HẸN": "APPOINTMENT_CANCELLED",
            "CHƯA XỬ LÝ": "APPOINTMENT_PENDING",
        }
        action_labels = {
            "CALL": "Gọi",
            "MESSAGE": "Nhắn tin",
            "APPOINTMENT": "Gặp trực tiếp",
            "NOTE": "Ghi chú",
        }
        requested_status = clean_text(appointment_status, 32).upper()
        if requested_status:
            if requested_status in {"PENDING", "CHUA XU LY"}:
                requested_status = "APPOINTMENT_PENDING"
            elif requested_status in {"PROCESSED", "DONE", "DA XU LY"}:
                requested_status = "APPOINTMENT_PROCESSED"
            elif requested_status in {"CANCELLED", "CANCELED", "HUY", "DA HUY CUOC HEN"}:
                requested_status = "APPOINTMENT_CANCELLED"
            if requested_status not in {"APPOINTMENT_PENDING", "APPOINTMENT_PROCESSED", "APPOINTMENT_CANCELLED"}:
                raise AppError(400, "VALIDATION_ERROR", "care appointment status is invalid")
        enriched: List[Dict[str, Any]] = []
        for row in rows:
            outcome = clean_text(row.get("outcome", ""), 240).strip().upper()
            derived_status = status_aliases.get(outcome, "APPOINTMENT_PENDING")
            row["appointment_status"] = derived_status
            row["appointment_status_label"] = {
                "APPOINTMENT_PENDING": "Chưa xử lý",
                "APPOINTMENT_PROCESSED": "Đã xử lý",
                "APPOINTMENT_CANCELLED": "Đã hủy cuộc hẹn",
            }[derived_status]
            row["action_label"] = action_labels.get(str(row.get("action_type") or "").upper(), "—")
            row["student_name"] = row.get("full_name") or ""
            row["sale_name"] = row.get("sale_owner") or ""
            row["appointment_date"] = row.get("next_follow_up_at") or ""
            if requested_status and derived_status != requested_status:
                continue
            enriched.append(row)
        return enriched

    def _class_for_actor(self, actor: sqlite3.Row, class_id: Any) -> sqlite3.Row:
        try:
            parsed_id = int(class_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class_id is required") from exc
        classroom = self.db.execute("SELECT * FROM classes WHERE id=?", (parsed_id,)).fetchone()
        if classroom is None:
            raise AppError(404, "CLASS_NOT_FOUND", "class not found")
        if actor["role"] == "TEACHER" and not self._teacher_branch_visible(actor, parsed_id):
            raise AppError(404, "CLASS_NOT_FOUND", "class not found in the teacher's branch")
        if actor["role"] == "TEACHER" and classroom["teacher_id"] != actor["id"]:
            assigned = self.db.execute(
                "SELECT 1 FROM timetable_sessions assigned WHERE assigned.class_id=? "
                "AND assigned.status<>'CANCELLED' AND " + self._teacher_session_filter_sql("assigned") + " LIMIT 1",
                (parsed_id, *self._teacher_filter_params(int(actor["id"]))),
            ).fetchone()
            if assigned is None:
                raise AppError(403, "FORBIDDEN", "Bạn không có quyền truy cập lớp học này")
        # Branch managers must pass the same entity-scope gate on detail and
        # timetable actions as they do on list/create routes.  A numeric class
        # ID is never a scope grant.
        self.require_entity_scope(actor, "class", parsed_id)
        return classroom

    def _teacher_can_attend_class_on_date(self, teacher_id: int, class_id: int, session_date: str) -> bool:
        row = self.db.execute(
            "SELECT c.teacher_id, EXISTS (SELECT 1 FROM timetable_sessions t "
            "WHERE t.class_id=c.id AND t.session_date=? AND " + self._teacher_session_filter_sql("t") + " "
            "AND t.status<>'CANCELLED') AS assigned_session "
            "FROM classes c WHERE c.id=? AND " + self._teacher_branch_match_sql("c.id"),
            (session_date, *self._teacher_filter_params(teacher_id), class_id, teacher_id, teacher_id),
        ).fetchone()
        return bool(row and (row["teacher_id"] == teacher_id or row["assigned_session"]))

    def _teacher_branch_visible(self, actor: sqlite3.Row, class_id: int) -> bool:
        if actor["role"] != "TEACHER":
            return True
        return self.db.execute(
            "SELECT 1 FROM classes c WHERE c.id=? AND " + self._teacher_branch_match_sql("c.id"),
            (int(class_id), int(actor["id"]), int(actor["id"])),
        ).fetchone() is not None

    def _class_for_attendance_actor(self, actor: sqlite3.Row, class_id: Any, session_date: Any) -> sqlite3.Row:
        """Resolve a class only when the teacher is assigned to this class/date."""
        if actor["role"] != "TEACHER":
            return self._class_for_actor(actor, class_id)
        try:
            parsed_id = int(class_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class_id is required") from exc
        classroom = self.db.execute("SELECT * FROM classes WHERE id=?", (parsed_id,)).fetchone()
        if classroom is None:
            raise AppError(404, "CLASS_NOT_FOUND", "class not found")
        if not self._teacher_branch_visible(actor, parsed_id):
            raise AppError(404, "CLASS_NOT_FOUND", "class not found in the teacher's branch")
        self.require_entity_scope(actor, "class", parsed_id)
        date = self._date(session_date, "session_date")
        if not self._teacher_can_attend_class_on_date(int(actor["id"]), parsed_id, date):
            raise AppError(403, "FORBIDDEN", "Bạn chưa được phân công lớp này vào ngày đã chọn.")
        return classroom

    @staticmethod
    def _class_url_key(class_url: Any) -> str:
        """Extract a stable class key from the observed ClassUrl field."""
        raw = str(class_url or "").strip()
        if not raw:
            raise AppError(400, "VALIDATION_ERROR", "ClassUrl là bắt buộc")
        parsed = urlparse(raw if "://" in raw else "https://local.invalid/" + raw.lstrip("/"))
        path = parsed.path.rstrip("/")
        key = path.rsplit("/", 1)[-1] if path else ""
        if not key or key.lower() in {"index", "class"}:
            key = parse_qs(parsed.query).get("code", [""])[0]
        key = clean_text(key, 80)
        if not key:
            raise AppError(400, "VALIDATION_ERROR", "ClassUrl không hợp lệ")
        return key

    def _class_for_url(self, actor: sqlite3.Row, class_url: Any) -> sqlite3.Row:
        key = self._class_url_key(class_url)
        row = self.db.execute(
            "SELECT id FROM classes WHERE code=? COLLATE NOCASE OR CAST(id AS TEXT)=? LIMIT 1",
            (key, key),
        ).fetchone()
        if row is None:
            raise AppError(404, "CLASS_NOT_FOUND", "Không tìm thấy lớp học từ ClassUrl")
        return self._class_for_actor(actor, row["id"])

    def restore_cancelled_session(self, actor: sqlite3.Row, payload: Mapping[str, Any]) -> Dict[str, Any]:
        """Restore one cancelled TEST session addressed by ClassUrl/date."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        classroom = self._class_for_url(actor, payload.get("class_url") or payload.get("ClassUrl"))
        session_date = self._date(payload.get("cancelled_session_date") or payload.get("TimeTableDate"), "cancelled_session_date")
        row = self.db.execute(
            "SELECT * FROM timetable_sessions WHERE class_id=? AND session_date=? AND status='CANCELLED' ORDER BY id LIMIT 1",
            (classroom["id"], session_date),
        ).fetchone()
        if row is None:
            raise AppError(404, "CANCELLED_SESSION_NOT_FOUND", "Không có buổi học đã hủy trong ngày đã chọn")
        self._assert_timetable_conflict(
            class_id=int(classroom["id"]), teacher_id=row["teacher_id"],
            assistant_teacher_id=row["assistant_teacher_id"],
            teacher_assignments=self._read_session_teacher_assignments(row),
            classroom_id=row["classroom_id"], room=row["room"],
            session_date=row["session_date"], start_time=row["start_time"], end_time=row["end_time"],
            exclude_id=int(row["id"]),
        )
        self.db.execute(
            "UPDATE timetable_sessions SET status='SCHEDULED',updated_at=CURRENT_TIMESTAMP WHERE id=?",
            (row["id"],),
        )
        self.audit(actor["id"], "RESTORE_CANCELLED", "timetable_session", row["id"], {"class_id": classroom["id"], "session_date": session_date})
        self.db.commit()
        return self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (row["id"],)).fetchone())

    def change_class_start_date(self, actor: sqlite3.Row, payload: Mapping[str, Any]) -> Dict[str, Any]:
        """Move a class start date and all of its scheduled sessions atomically."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        classroom = self._class_for_url(actor, payload.get("class_url") or payload.get("ClassUrl"))
        new_start = self._date(payload.get("new_start_date") or payload.get("TimeTableDate"), "new_start_date")
        old_start = classroom["start_date"]
        if not old_start:
            raise AppError(409, "CLASS_START_DATE_MISSING", "Lớp học chưa có ngày bắt đầu")
        old_start_date = dt.date.fromisoformat(old_start)
        new_start_date = dt.date.fromisoformat(new_start)
        delta = new_start_date - old_start_date
        if delta.days == 0:
            return self.class_detail(classroom["id"], actor)
        sessions = self.db.execute(
            "SELECT * FROM timetable_sessions WHERE class_id=? ORDER BY session_date,id",
            (classroom["id"],),
        ).fetchall()
        shifted: List[Tuple[int, str]] = []
        for row in sessions:
            shifted_date = (dt.date.fromisoformat(row["session_date"]) + delta).isoformat()
            if row["status"] != "CANCELLED":
                self._assert_timetable_conflict(
                    class_id=int(classroom["id"]), teacher_id=row["teacher_id"],
                    assistant_teacher_id=row["assistant_teacher_id"],
                    teacher_assignments=self._read_session_teacher_assignments(row),
                    classroom_id=row["classroom_id"], room=row["room"],
                    session_date=shifted_date, start_time=row["start_time"], end_time=row["end_time"],
                    exclude_id=int(row["id"]),
                )
            shifted.append((int(row["id"]), shifted_date))
        new_end = classroom["end_date"]
        if new_end:
            new_end = (dt.date.fromisoformat(new_end) + delta).isoformat()
        savepoint = "change_class_start_date"
        self.db.execute(f"SAVEPOINT {savepoint}")
        try:
            self.db.execute("UPDATE classes SET start_date=?,end_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (new_start, new_end, classroom["id"]))
            # Move rows through unique temporary dates first.  A class can
            # legitimately have multiple sessions at the same clock time on
            # different days; updating them one-by-one would trip the unique
            # (class,date,start_time) constraint when target dates overlap a
            # row that is still on its old date.
            for index, (session_id, _shifted_date) in enumerate(shifted, start=1):
                temporary_date = (dt.date(1900, 1, 1) + dt.timedelta(days=index)).isoformat()
                self.db.execute("UPDATE timetable_sessions SET session_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (temporary_date, session_id))
            for session_id, shifted_date in shifted:
                self.db.execute("UPDATE timetable_sessions SET session_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (shifted_date, session_id))
            self.audit(actor["id"], "CHANGE_START_DATE", "class", classroom["id"], {"from": old_start, "to": new_start, "shifted_sessions": len(shifted)}, commit=False)
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.commit()
        except Exception:
            self.db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            self.db.execute(f"RELEASE SAVEPOINT {savepoint}")
            self.db.rollback()
            raise
        return self.class_detail(classroom["id"], actor)

    def _enrolled_student(self, class_id: int, student_id: Any) -> sqlite3.Row:
        try:
            parsed_id = int(student_id)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "student_id is required") from exc
        row = self.db.execute(
            "SELECT s.* FROM students s JOIN enrollments e ON e.student_id=s.id "
            "WHERE e.class_id=? AND e.student_id=? AND e.status='ENROLLED'",
            (class_id, parsed_id),
        ).fetchone()
        if row is None:
            raise AppError(400, "NOT_ENROLLED", "student is not enrolled in this class")
        return row

    @staticmethod
    def _date(value: Any, field: str) -> str:
        # Date inputs are protocol values, not free text. Do not truncate an
        # overlong value before validation: silently turning
        # ``2026-11-01-extra`` into a valid date would persist a different
        # value from the one the caller submitted.
        value = "" if value is None else str(value).strip()
        if len(value) != 10:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be YYYY-MM-DD")
        try:
            dt.date.fromisoformat(value)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be YYYY-MM-DD") from exc
        return value

    @staticmethod
    def _optional_date(value: Any, field: str) -> Optional[str]:
        if value in (None, ""):
            return None
        return CenterEduService._date(value, field)

    def _date_range(self, date_from: Any = "", date_to: Any = "") -> Tuple[Optional[str], Optional[str]]:
        start = self._date(date_from, "date_from") if date_from else None
        end = self._date(date_to, "date_to") if date_to else None
        if start and end and start > end:
            raise AppError(400, "VALIDATION_ERROR", "date_from must be before or equal to date_to")
        return start, end

    @staticmethod
    def _time(value: Any, field: str) -> str:
        # Keep the same strict HH:MM contract on every write path. Truncating
        # before parsing could accept a malformed suffix and store a value the
        # caller did not actually submit.
        value = "" if value is None else str(value).strip()
        if len(value) != 5:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be HH:MM")
        try:
            dt.time.fromisoformat(value)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be HH:MM") from exc
        return value

    @staticmethod
    def _number(value: Any, field: str, *, minimum: Optional[float] = None, maximum: Optional[float] = None) -> Optional[float]:
        if value in (None, ""):
            return None
        try:
            number = float(value)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be numeric") from exc
        if not math.isfinite(number):
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be finite")
        if minimum is not None and number < minimum:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be at least {minimum:g}")
        if maximum is not None and number > maximum:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be at most {maximum:g}")
        return number

    @staticmethod
    def _integer(value: Any, field: str, *, minimum: Optional[int] = None, maximum: Optional[int] = None) -> Optional[int]:
        if value in (None, ""):
            return None
        if isinstance(value, bool):
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an integer")
        try:
            number = int(value)
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an integer") from exc
        if isinstance(value, float) and not value.is_integer():
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be an integer")
        if minimum is not None and number < minimum:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be at least {minimum}")
        if maximum is not None and number > maximum:
            raise AppError(400, "VALIDATION_ERROR", f"{field} must be at most {maximum}")
        return number

    def _assert_timetable_conflict(
        self,
        *,
        class_id: int,
        teacher_id: Optional[int],
        assistant_teacher_id: Optional[int] = None,
        teacher_assignments: Optional[List[Dict[str, Any]]] = None,
        room: str,
        classroom_id: Optional[int] = None,
        session_date: str,
        start_time: str,
        end_time: str,
        exclude_id: Optional[int] = None,
    ) -> None:
        """Fail closed on overlapping active class, teacher, or room bookings."""
        requested_assignments = teacher_assignments
        if requested_assignments is None:
            requested_assignments = [
                {"teacher_id": int(value), "start_time": start_time, "end_time": end_time}
                for value in (teacher_id, assistant_teacher_id) if value is not None
            ]
        candidates = self.db.execute(
            "SELECT id,class_id,teacher_id,assistant_teacher_id,classroom_id,room,start_time,end_time FROM timetable_sessions "
            "WHERE session_date=? AND status <> 'CANCELLED' "
            "AND start_time < ? AND end_time > ?",
            (session_date, end_time, start_time),
        ).fetchall()
        normalized_room = clean_text(room, 80).casefold()
        for candidate in candidates:
            if exclude_id is not None and int(candidate["id"]) == int(exclude_id):
                continue
            if int(candidate["class_id"]) == int(class_id):
                raise AppError(409, "DUPLICATE_TIMETABLE", "Lớp học đã có buổi học trùng thời gian")
            candidate_assignments = rows_dict(self.db.execute(
                "SELECT teacher_id,start_time,end_time FROM timetable_session_teachers WHERE session_id=?",
                (candidate["id"],),
            ).fetchall())
            if not candidate_assignments:
                candidate_assignments = [
                    {"teacher_id": int(value), "start_time": candidate["start_time"], "end_time": candidate["end_time"]}
                    for value in (candidate["teacher_id"], candidate["assistant_teacher_id"]) if value is not None
                ]
            for requested in requested_assignments:
                for booked in candidate_assignments:
                    if int(requested["teacher_id"]) == int(booked["teacher_id"]) and requested["start_time"] < booked["end_time"] and requested["end_time"] > booked["start_time"]:
                        raise AppError(409, "TEACHER_SCHEDULE_CONFLICT", "Giáo viên đã có buổi học trùng thời gian")
            candidate_classroom_id = candidate["classroom_id"]
            same_room = False
            if classroom_id is not None and candidate_classroom_id is not None:
                same_room = int(classroom_id) == int(candidate_classroom_id)
            else:
                # Older sessions have no stable room reference. Compare their
                # saved label conservatively so a new ID-bound booking cannot
                # overlap an ambiguous legacy booking with the same label.
                candidate_room = clean_text(candidate["room"], 80).casefold()
                same_room = bool(normalized_room and candidate_room and candidate_room == normalized_room)
            if same_room:
                raise AppError(409, "ROOM_SCHEDULE_CONFLICT", "Phòng học đã có buổi học trùng thời gian")

    def add_timetable(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER", "BRANCH_MANAGER")
        classroom = self._class_for_actor(actor, payload.get("class_id"))
        slot = self._session_slot_for_timetable(payload.get("session_slot_id"))
        session_date = self._date(payload.get("session_date"), "session_date")
        start_time = self._time(payload.get("start_time", slot["start_time"] if slot else None), "start_time")
        end_time = self._time(payload.get("end_time", slot["end_time"] if slot else None), "end_time")
        if end_time <= start_time:
            raise AppError(400, "VALIDATION_ERROR", "end_time must be after start_time")
        fallback_room = "" if "classroom_id" in payload else classroom["room"]
        room_id, room = self._resolve_classroom_assignment(payload.get("classroom_id"), payload.get("room", fallback_room))
        teacher_id = classroom["teacher_id"]
        assistant_teacher_id = payload.get("assistant_teacher_id")
        if "teacher_assignments" in payload or assistant_teacher_id not in (None, ""):
            if actor["role"] == "TEACHER":
                raise AppError(403, "FORBIDDEN", "teachers cannot assign timetable teachers")
            if actor["role"] == "STAFF":
                require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        assignments = self._validated_session_teacher_assignments(
            payload.get("teacher_assignments"), start_time=start_time, end_time=end_time,
            actor=actor, class_id=classroom["id"], primary_teacher_id=teacher_id,
            assistant_teacher_id=assistant_teacher_id,
        )
        teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "PRIMARY"), None)
        assistant_teacher_id = next((item["teacher_id"] for item in assignments if item["assignment_type"] == "ASSISTANT"), None)
        session_note = payload.get("note", "")
        if not isinstance(session_note, str) or len(session_note) > 2000:
            raise AppError(400, "VALIDATION_ERROR", "Ghi chú buổi học không hợp lệ")
        next_number = int(self.db.execute(
            "SELECT COALESCE(MAX(session_number),0)+1 FROM timetable_sessions WHERE class_id=?",
            (classroom["id"],),
        ).fetchone()[0])
        requested_number = payload.get("session_number")
        if requested_number not in (None, ""):
            try:
                next_number = int(requested_number)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "session_number must be positive") from exc
            if next_number < 1 or str(requested_number).strip() != str(next_number):
                raise AppError(400, "VALIDATION_ERROR", "session_number must be positive")
            cancelled = self.db.execute(
                "SELECT 1 FROM timetable_sessions WHERE class_id=? AND session_number=? AND status='CANCELLED' LIMIT 1",
                (classroom["id"], next_number),
            ).fetchone()
            active = self.db.execute(
                "SELECT 1 FROM timetable_sessions WHERE class_id=? AND session_number=? AND status!='CANCELLED' LIMIT 1",
                (classroom["id"], next_number),
            ).fetchone()
            if cancelled is None or active is not None:
                raise AppError(409, "SESSION_NUMBER_UNAVAILABLE", "lesson number is not available for replacement")
        self._assert_timetable_conflict(
            class_id=int(classroom["id"]), teacher_id=teacher_id,
            assistant_teacher_id=assistant_teacher_id,
            teacher_assignments=assignments,
            classroom_id=room_id, room=room,
            session_date=session_date, start_time=start_time, end_time=end_time,
        )
        try:
            cur = self.db.execute(
                "INSERT INTO timetable_sessions(class_id,session_number,session_slot_id,classroom_id,session_date,start_time,end_time,room,teacher_id,assistant_teacher_id,note) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (classroom["id"], next_number, slot["id"] if slot else None, room_id, session_date, start_time, end_time, room, teacher_id, assistant_teacher_id, session_note.strip()),
            )
            self._replace_session_teacher_assignments(int(cur.lastrowid), assignments)
            self._sync_class_end_date(int(classroom["id"]))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_TIMETABLE", "a session already exists at this class/date/time") from exc
        self.audit(actor["id"], "CREATE", "timetable_session", cur.lastrowid, {"class_id": classroom["id"], "session_date": session_date})
        return self._project_timetable_session(self.db.execute("SELECT * FROM timetable_sessions WHERE id=?", (cur.lastrowid,)).fetchone())

    def upsert_evaluation(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        session_date = self._date(payload.get("session_date"), "session_date")
        score = self._number(payload.get("score"), "score", minimum=0, maximum=10)
        status = clean_text(payload.get("status", "DRAFT"), 16).upper()
        if status not in {"DRAFT", "PUBLISHED"}:
            raise AppError(400, "VALIDATION_ERROR", "status must be DRAFT or PUBLISHED")
        note = clean_text(payload.get("note", ""), 500)
        try:
            self.db.execute("BEGIN IMMEDIATE")
            classroom = self._class_for_actor(actor, payload.get("class_id"))
            student = self._enrolled_student(classroom["id"], payload.get("student_id"))
            existing = self.db.execute(
                "SELECT id,status FROM evaluations WHERE class_id=? AND student_id=? AND session_date=?",
                (classroom["id"], student["id"], session_date),
            ).fetchone()
            if existing and existing["status"] == "PUBLISHED" and not self._can_manage_published_evaluation(actor):
                raise AppError(403, "PUBLISHED_EVALUATION_LOCKED", "Đánh giá đã công bố chỉ Quản lý mới được chỉnh sửa")
            self.db.execute(
                "INSERT INTO evaluations(class_id,student_id,session_date,status,score,note,marked_by) VALUES(?,?,?,?,?,?,?) "
                "ON CONFLICT(class_id,student_id,session_date) DO UPDATE SET status=excluded.status,score=excluded.score,note=excluded.note,marked_by=excluded.marked_by,updated_at=CURRENT_TIMESTAMP",
                (classroom["id"], student["id"], session_date, status, score, note, actor["id"]),
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        row = self.db.execute("SELECT * FROM evaluations WHERE class_id=? AND student_id=? AND session_date=?", (classroom["id"], student["id"], session_date)).fetchone()
        self.audit(actor["id"], "UPSERT", "evaluation", row["id"] if row else None, {"class_id": classroom["id"], "student_id": student["id"], "session_date": session_date, "status": status})
        return row_dict(row) or {}

    def add_test(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        classroom = self._class_for_actor(actor, payload.get("class_id"))
        name = clean_text(payload.get("name"), 160)
        test_date = self._date(payload.get("test_date"), "test_date")
        max_score = self._number(payload.get("max_score", 10), "max_score", minimum=0.01)
        if not name:
            raise AppError(400, "VALIDATION_ERROR", "name is required")
        cur = self.db.execute("INSERT INTO tests(class_id,name,test_date,max_score) VALUES(?,?,?,?)", (classroom["id"], name, test_date, max_score))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "test", cur.lastrowid, {"class_id": classroom["id"], "name": name})
        return row_dict(self.db.execute("SELECT * FROM tests WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def upsert_test_result(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            test_id = int(payload.get("test_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "test_id is required") from exc
        test = self.db.execute("SELECT * FROM tests WHERE id=?", (test_id,)).fetchone()
        if test is None:
            raise AppError(404, "TEST_NOT_FOUND", "test not found")
        self._class_for_actor(actor, test["class_id"])
        student = self._enrolled_student(test["class_id"], payload.get("student_id"))
        score = self._number(payload.get("score"), "score", minimum=0, maximum=float(test["max_score"]))
        note = clean_text(payload.get("note", ""), 500)
        self.db.execute(
            "INSERT INTO test_results(test_id,student_id,score,note,marked_by) VALUES(?,?,?,?,?) "
            "ON CONFLICT(test_id,student_id) DO UPDATE SET score=excluded.score,note=excluded.note,marked_by=excluded.marked_by,updated_at=CURRENT_TIMESTAMP",
            (test_id, student["id"], score, note, actor["id"]),
        )
        self.db.commit()
        row = self.db.execute("SELECT * FROM test_results WHERE test_id=? AND student_id=?", (test_id, student["id"])).fetchone()
        self.audit(actor["id"], "UPSERT", "test_result", row["id"] if row else None, {"test_id": test_id, "student_id": student["id"]})
        return row_dict(row) or {}

    def add_homework(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        classroom = self._class_for_actor(actor, payload.get("class_id"))
        title = clean_text(payload.get("title"), 160)
        due_date = self._date(payload.get("due_date"), "due_date")
        status = clean_text(payload.get("status", "OPEN"), 16).upper()
        if not title or status not in {"DRAFT", "OPEN", "CLOSED"}:
            raise AppError(400, "VALIDATION_ERROR", "title and a valid status are required")
        description = clean_text(payload.get("description", ""), 2000)
        cur = self.db.execute("INSERT INTO homework(class_id,title,description,due_date,status,created_by) VALUES(?,?,?,?,?,?)", (classroom["id"], title, description, due_date, status, actor["id"]))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "homework", cur.lastrowid, {"class_id": classroom["id"], "title": title})
        return row_dict(self.db.execute("SELECT * FROM homework WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def add_trial_registration(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        lead_id = payload.get("potential_customer_id")
        lead = self._potential_customer(actor, lead_id) if lead_id not in (None, "") else None
        if lead is not None:
            self._require_potential_customer_owner(actor, lead)
        full_name = clean_text(payload.get("full_name"), 120)
        trial_date = self._date(payload.get("trial_date"), "trial_date")
        if not full_name:
            raise AppError(400, "VALIDATION_ERROR", "full_name is required")
        guardian = clean_text(payload.get("guardian_name", ""), 120)
        phone = clean_text(payload.get("phone", ""), 40)
        notes = clean_text(payload.get("notes", ""), 1000)
        cur = self.db.execute("INSERT INTO trial_registrations(full_name,guardian_name,phone,trial_date,notes) VALUES(?,?,?,?,?)", (full_name, guardian, phone, trial_date, notes))
        if lead is not None:
            self.db.execute("UPDATE potential_customers SET trial_status='Đã đăng ký học thử',version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?", (lead["id"],))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "trial_registration", cur.lastrowid, {"trial_date": trial_date, "potential_customer_id": lead["id"] if lead is not None else None})
        return row_dict(self.db.execute("SELECT * FROM trial_registrations WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def set_enrollment_confirmation(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        try:
            confirmation_id = int(payload.get("id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "id is required") from exc
        status = clean_text(payload.get("status"), 16).upper()
        if status not in {"PENDING", "APPROVED", "REJECTED"}:
            raise AppError(400, "VALIDATION_ERROR", "status is invalid")
        row = self.db.execute("SELECT * FROM enrollment_confirmations WHERE id=?", (confirmation_id,)).fetchone()
        if row is None:
            raise AppError(404, "CONFIRMATION_NOT_FOUND", "enrollment confirmation not found")
        confirmed_at = now() if status == "APPROVED" else None
        self.db.execute("UPDATE enrollment_confirmations SET status=?,confirmed_by=?,confirmed_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (status, actor["id"] if status == "APPROVED" else None, confirmed_at, confirmation_id))
        self.db.commit()
        self.audit(actor["id"], "UPDATE", "enrollment_confirmation", confirmation_id, {"status": status})
        return row_dict(self.db.execute("SELECT * FROM enrollment_confirmations WHERE id=?", (confirmation_id,)).fetchone()) or {}

    def add_customer_test(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        lead_id = payload.get("potential_customer_id")
        lead = self._potential_customer(actor, lead_id) if lead_id not in (None, "") else None
        if lead is not None:
            self._require_potential_customer_owner(actor, lead)
        customer_name = clean_text(payload.get("customer_name"), 120)
        test_date = self._date(payload.get("test_date"), "test_date")
        if not customer_name:
            raise AppError(400, "VALIDATION_ERROR", "customer_name is required")
        score = self._number(payload.get("score"), "score", minimum=0, maximum=10)
        cur = self.db.execute("INSERT INTO customer_tests(customer_name,parent_name,test_date,score,sales_owner,note,status) VALUES(?,?,?,?,?,?,?)", (customer_name, clean_text(payload.get("parent_name", ""), 120), test_date, score, clean_text(payload.get("sales_owner", ""), 120), clean_text(payload.get("note", ""), 1000), "SCORED" if score is not None else "BOOKED"))
        if lead is not None:
            self.db.execute("UPDATE potential_customers SET test_appointment=?,test_score=COALESCE(?,test_score),version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=?", (test_date, score, lead["id"]))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "customer_test", cur.lastrowid, {"test_date": test_date, "potential_customer_id": lead["id"] if lead is not None else None})
        return row_dict(self.db.execute("SELECT * FROM customer_tests WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def add_pending_enrollment(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        customer_name = clean_text(payload.get("customer_name"), 120)
        if not customer_name:
            raise AppError(400, "VALIDATION_ERROR", "customer_name is required")
        course_id = payload.get("course_id")
        if course_id in (None, ""):
            course_id = None
        else:
            try:
                course_id = int(course_id)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
            if self.db.execute("SELECT 1 FROM courses WHERE id=? AND active=1", (course_id,)).fetchone() is None:
                raise AppError(404, "COURSE_NOT_FOUND", "course not found")
        cur = self.db.execute("INSERT INTO pending_enrollments(customer_name,phone,course_id,preferred_day,preferred_session,notes) VALUES(?,?,?,?,?,?)", (customer_name, clean_text(payload.get("phone", ""), 40), course_id, clean_text(payload.get("preferred_day", ""), 80), clean_text(payload.get("preferred_session", ""), 80), clean_text(payload.get("notes", ""), 1000)))
        self.db.commit()
        self.audit(actor["id"], "CREATE", "pending_enrollment", cur.lastrowid, {})
        return row_dict(self.db.execute("SELECT * FROM pending_enrollments WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def add_student(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        selected_branch = self.resolve_branch_id(actor, payload.get("branch_id"))
        if selected_branch is None:
            raise AppError(409, "BRANCH_REQUIRED", "create a branch before creating a student")
        full_name = clean_text(payload.get("full_name"), 120)
        email = clean_text(payload.get("email"), 254).lower()
        code = clean_text(payload.get("student_code"), 32).upper()
        phone = clean_text(payload.get("phone", ""), 40)
        if not full_name or not email or not code or "@" not in email:
            raise AppError(400, "VALIDATION_ERROR", "full_name, student_code and valid email are required")
        try:
            cur = self.db.execute("""
                INSERT INTO students(student_code,identifier,full_name,english_name,email,phone,username,sales_rep,date_of_birth,gender,class_codes,
                    parent1_code,parent1_name,parent1_phone,parent1_email,parent1_username,parent2_code,parent2_name,parent2_phone,parent2_email,parent2_username,
                    expected_start_date,expected_sessions,province,ward,address,school,class_name,birth_place,referral_source,enrollment_year,note)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, self._student_values(payload, code, full_name, email, phone))
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            raise AppError(409, "DUPLICATE_STUDENT", "student_code must be unique") from exc
        if selected_branch is not None:
            self.branch_store.map_entity(entity="student", entity_id=int(cur.lastrowid), tenant_id=self.branch_actor(actor).tenant_id, branch_id=selected_branch)
        self.audit(actor["id"], "CREATE", "student", cur.lastrowid, {"student_code": code})
        return row_dict(self.db.execute("SELECT * FROM students WHERE id=?", (cur.lastrowid,)).fetchone()) or {}

    def _student_values(self, payload: Dict[str, Any], code: str, full_name: str, email: str, phone: str) -> Tuple[Any, ...]:
        """Normalize the observed upload/create fields; private reference semantics remain inferred."""
        dob = self._optional_date(payload.get("date_of_birth"), "date_of_birth")
        expected_start = self._optional_date(payload.get("expected_start_date"), "expected_start_date")
        expected_sessions = self._integer(payload.get("expected_sessions"), "expected_sessions", minimum=0)
        enrollment_year = self._integer(payload.get("enrollment_year"), "enrollment_year", minimum=1900, maximum=2500)
        return (
            code, clean_text(payload.get("identifier", ""), 80), full_name,
            clean_text(payload.get("english_name", ""), 120), email, phone,
            clean_text(payload.get("username", ""), 120), clean_text(payload.get("sales_rep", ""), 120), dob,
            clean_text(payload.get("gender", ""), 24), clean_text(payload.get("class_codes", ""), 240),
            clean_text(payload.get("parent1_code", ""), 80), clean_text(payload.get("parent1_name", ""), 120),
            clean_text(payload.get("parent1_phone", ""), 40), clean_text(payload.get("parent1_email", ""), 254).lower(),
            clean_text(payload.get("parent1_username", ""), 120), clean_text(payload.get("parent2_code", ""), 80),
            clean_text(payload.get("parent2_name", ""), 120), clean_text(payload.get("parent2_phone", ""), 40),
            clean_text(payload.get("parent2_email", ""), 254).lower(), clean_text(payload.get("parent2_username", ""), 120),
            expected_start, expected_sessions, clean_text(payload.get("province", ""), 120),
            clean_text(payload.get("ward", ""), 120), clean_text(payload.get("address", ""), 240),
            clean_text(payload.get("school", ""), 160), clean_text(payload.get("class_name", ""), 160),
            clean_text(payload.get("birth_place", ""), 120), clean_text(payload.get("referral_source", ""), 120),
            enrollment_year, clean_text(payload.get("note", ""), 1000),
        )

    @staticmethod
    def _student_import_date(value: Any, field: str) -> Optional[str]:
        """Accept the observed Vietnamese upload date spelling without changing
        the stricter ISO contract used by the rest of the API."""
        if value in (None, ""):
            return None
        raw = str(value).strip()
        if len(raw) == 10 and raw[2] == "/" and raw[5] == "/":
            try:
                return dt.datetime.strptime(raw, "%d/%m/%Y").date().isoformat()
            except ValueError as exc:
                raise AppError(400, "VALIDATION_ERROR", f"{field} must be YYYY-MM-DD or DD/MM/YYYY") from exc
        return CenterEduService._optional_date(raw, field)

    def _student_import_row(self, row: Dict[str, Any], index: int) -> Tuple[Dict[str, Any], Tuple[Any, ...]]:
        """Validate one CSV row without writing it. Returns normalized payload
        plus the insert tuple used by both preview and atomic commit."""
        normalized = dict(row)
        normalized["date_of_birth"] = self._student_import_date(row.get("date_of_birth"), f"row {index} date_of_birth")
        normalized["expected_start_date"] = self._student_import_date(row.get("expected_start_date"), f"row {index} expected_start_date")
        code = clean_text(row.get("student_code"), 32).upper()
        full_name = clean_text(row.get("full_name"), 120)
        email = clean_text(row.get("email"), 254).lower()
        phone = clean_text(row.get("phone", ""), 40)
        if not code or not full_name or "@" not in email:
            raise AppError(400, "VALIDATION_ERROR", f"row {index}: student_code, full_name and valid email are required")
        normalized.update({"student_code": code, "full_name": full_name, "email": email, "phone": phone})
        return normalized, self._student_values(normalized, code, full_name, email, phone)

    def _read_student_import(self, text: Any) -> Tuple[List[str], List[Dict[str, Any]]]:
        if not isinstance(text, str) or len(text.encode("utf-8")) > 2_000_000:
            raise AppError(413, "PAYLOAD_TOO_LARGE", "student CSV upload is too large")
        reader = csv.DictReader(io.StringIO(text))
        required = {"student_code", "full_name", "email"}
        headers = [str(header or "").strip() for header in (reader.fieldnames or [])]
        if not headers or not required.issubset(set(headers)):
            raise AppError(400, "INVALID_CSV", "CSV requires student_code, full_name and email columns")
        rows = [dict(row) for row in reader]
        if not rows:
            raise AppError(400, "INVALID_CSV", "CSV must contain at least one student row")
        return headers, rows

    def preview_student_import(self, actor: sqlite3.Row, text: Any, branch_id: Any = None) -> Dict[str, Any]:
        """Validate and normalize a student upload without changing state."""
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        self.resolve_branch_id(actor, branch_id)
        headers, rows = self._read_student_import(text)
        preview_rows: List[Dict[str, Any]] = []
        errors: List[Dict[str, Any]] = []
        seen_codes: set[str] = set()
        for index, row in enumerate(rows, start=2):
            try:
                normalized, _values = self._student_import_row(row, index)
                code = normalized["student_code"]
                if code in seen_codes:
                    raise AppError(400, "DUPLICATE_STUDENT", f"row {index}: student_code is duplicated in this file")
                if self.db.execute("SELECT 1 FROM students WHERE student_code=?", (code,)).fetchone():
                    raise AppError(409, "DUPLICATE_STUDENT", f"row {index}: student_code already exists")
                seen_codes.add(code)
                preview_rows.append({key: normalized.get(key, "") for key in headers if key != "No."})
            except AppError as exc:
                errors.append({"row": index, "code": exc.code, "message": exc.message})
        return {
            "headers": headers,
            "rows": preview_rows,
            "count": len(rows),
            "valid_count": len(preview_rows),
            "errors": errors,
            "contract": "INFERRED_FROM_OBSERVED_UPLOAD_SURFACE",
            "mutation": False,
        }

    def import_students(self, actor: sqlite3.Row, text: str, branch_id: Any = None) -> Dict[str, Any]:
        """Preview/commit inferred student CSV contract atomically.

        This is a new-system contract derived from the observed 30-column upload
        surface. It never claims compatibility with the reference private API.
        """
        require_role(actor, "ADMIN", "STAFF", "BRANCH_MANAGER")
        selected_branch = self.resolve_branch_id(actor, branch_id)
        _headers, rows = self._read_student_import(text)
        self.db.execute("SAVEPOINT student_csv_import")
        created: List[Dict[str, Any]] = []
        try:
            for index, row in enumerate(rows, start=2):
                normalized, values = self._student_import_row(row, index)
                code = normalized["student_code"]
                cur = self.db.execute("""
                    INSERT INTO students(student_code,identifier,full_name,english_name,email,phone,username,sales_rep,date_of_birth,gender,class_codes,
                        parent1_code,parent1_name,parent1_phone,parent1_email,parent1_username,parent2_code,parent2_name,parent2_phone,parent2_email,parent2_username,
                        expected_start_date,expected_sessions,province,ward,address,school,class_name,birth_place,referral_source,enrollment_year,note)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, values)
                student = row_dict(self.db.execute("SELECT * FROM students WHERE id=?", (cur.lastrowid,)).fetchone()) or {}
                created.append(student)
                if selected_branch is not None:
                    self.branch_store.map_entity(
                        entity="student", entity_id=int(cur.lastrowid),
                        tenant_id=self.branch_actor(actor).tenant_id,
                        branch_id=selected_branch, commit=False,
                    )
            self.db.execute("RELEASE SAVEPOINT student_csv_import")
            self.db.commit()
        except Exception:
            self.db.execute("ROLLBACK TO SAVEPOINT student_csv_import")
            self.db.execute("RELEASE SAVEPOINT student_csv_import")
            self.db.rollback()
            raise
        for student in created:
            self.audit(actor["id"], "CREATE", "student", student["id"], {"student_code": student["student_code"], "source": "csv"})
        return {"created": created, "count": len(created), "contract": "INFERRED_FROM_OBSERVED_UPLOAD_SURFACE"}

    def add_course(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF")
        name = clean_text(payload.get("name"), 160)
        code = clean_text(payload.get("code") or name, 32).upper()
        level = clean_text(payload.get("level", "General"), 80)
        description = clean_text(payload.get("description", ""), 1000)
        sessions_count = self._integer(payload.get("sessions_count"), "sessions_count", minimum=0)
        hours = self._number(payload.get("hours"), "hours", minimum=0)
        fee_method = clean_text(payload.get("fee_method", ""), 32)
        fee = self._number(payload.get("fee"), "fee", minimum=0)
        daily_evaluation = clean_text(payload.get("daily_evaluation", ""), 160)
        unit = clean_text(payload.get("unit", ""), 80)
        subject = clean_text(payload.get("subject", ""), 120)
        active = self._course_active(payload)
        if not code or not name:
            raise AppError(400, "VALIDATION_ERROR", "code and name are required")
        try:
            cur = self.db.execute(
                "INSERT INTO courses(code,name,level,description,sessions_count,hours,fee_method,fee,daily_evaluation,unit,subject,active) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (code, name, level, description, sessions_count, hours, fee_method, fee, daily_evaluation, unit, subject, active),
            )
            self.db.commit()
        except sqlite3.IntegrityError as exc:
            self.db.rollback()
            raise AppError(409, "DUPLICATE_COURSE", "course code must be unique") from exc
        self.audit(actor["id"], "CREATE", "course", cur.lastrowid, {"code": code})
        return self.course(cur.lastrowid)

    def mark_attendance(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        try:
            class_id = int(payload.get("class_id"))
            student_id = int(payload.get("student_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class_id and student_id are required") from exc
        date = self._date(payload.get("session_date"), "session_date")
        status = clean_text(payload.get("status"), 16).upper()
        note = clean_text(payload.get("note", ""), 500)
        if status not in {"PRESENT", "ABSENT", "LATE", "EXCUSED"}:
            raise AppError(400, "VALIDATION_ERROR", "session_date and a valid status are required")
        self._class_for_attendance_actor(actor, class_id, date)
        if self.db.execute("SELECT 1 FROM enrollments WHERE class_id=? AND student_id=? AND status='ENROLLED'", (class_id, student_id)).fetchone() is None:
            raise AppError(400, "NOT_ENROLLED", "student is not enrolled in this class")
        prior = self.db.execute(
            "SELECT homework_completion,homework_status FROM attendance WHERE class_id=? AND student_id=? AND session_date=?",
            (class_id, student_id, date),
        ).fetchone()
        completion_to_status = {"": "NOT_MARKED", "NONE": "NOT_DONE", "PARTIAL": "PARTIAL", "COMPLETE": "COMPLETED"}
        status_to_completion = {value: key for key, value in completion_to_status.items()}
        if "homework_completion" in payload:
            homework_completion = clean_text(payload["homework_completion"], 16).upper()
            if homework_completion not in completion_to_status:
                raise AppError(400, "VALIDATION_ERROR", "homework_completion must be blank, NONE, PARTIAL or COMPLETE")
        elif "homework_status" in payload:
            homework_status = clean_text(payload["homework_status"], 20).upper()
            if homework_status not in status_to_completion:
                raise AppError(400, "VALIDATION_ERROR", "homework_status is invalid")
            homework_completion = status_to_completion[homework_status]
        else:
            homework_completion = prior["homework_completion"] if prior else ""
        homework_status = completion_to_status[homework_completion]
        if "homework_status" in payload:
            requested_status = clean_text(payload["homework_status"], 20).upper()
            if requested_status not in status_to_completion or status_to_completion[requested_status] != homework_completion:
                raise AppError(400, "VALIDATION_ERROR", "homework fields do not agree")
        self.db.execute(
            "INSERT INTO attendance(class_id,student_id,session_date,status,homework_completion,homework_status,note,marked_by) VALUES(?,?,?,?,?,?,?,?) "
            "ON CONFLICT(class_id,student_id,session_date) DO UPDATE SET status=excluded.status,homework_completion=excluded.homework_completion,homework_status=excluded.homework_status,note=excluded.note,marked_by=excluded.marked_by,"
            "departure_status=CASE WHEN excluded.status IN ('PRESENT','LATE') THEN attendance.departure_status ELSE 'UNKNOWN' END,"
            "departure_marked_by=CASE WHEN excluded.status IN ('PRESENT','LATE') THEN attendance.departure_marked_by ELSE NULL END,"
            "departure_marked_at=CASE WHEN excluded.status IN ('PRESENT','LATE') THEN attendance.departure_marked_at ELSE NULL END,"
            "updated_at=CURRENT_TIMESTAMP",
            (class_id, student_id, date, status, homework_completion, homework_status, note, actor["id"]),
        )
        self.db.commit()
        row = self.db.execute("SELECT * FROM attendance WHERE class_id=? AND student_id=? AND session_date=?", (class_id, student_id, date)).fetchone()
        self.audit(actor["id"], "UPSERT", "attendance", row["id"] if row else None, {"class_id": class_id, "student_id": student_id, "session_date": date, "status": status})
        return row_dict(row) or {}

    def mark_attendance_departure(self, actor: sqlite3.Row, payload: Dict[str, Any]) -> Dict[str, Any]:
        require_role(actor, "ADMIN", "STAFF", "TEACHER")
        if actor["role"] == "STAFF":
            require_staff_group(actor, "Quản lý đào tạo", "Đào tạo không ghi danh")
        try:
            class_id = int(payload.get("class_id"))
            timetable_id = int(payload.get("timetable_id"))
            student_id = int(payload.get("student_id"))
        except (TypeError, ValueError) as exc:
            raise AppError(400, "VALIDATION_ERROR", "class_id, timetable_id and student_id are required") from exc
        if min(class_id, timetable_id, student_id) < 1:
            raise AppError(400, "VALIDATION_ERROR", "class_id, timetable_id and student_id must be positive")
        departure_status = clean_text(payload.get("departure_status"), 16).upper()
        if departure_status not in {"UNKNOWN", "RETURNED"}:
            raise AppError(400, "VALIDATION_ERROR", "departure_status must be UNKNOWN or RETURNED")
        if actor["role"] != "TEACHER":
            self._class_for_actor(actor, class_id)
        session = self.db.execute(
            "SELECT id,class_id,session_date,status FROM timetable_sessions WHERE id=? AND class_id=?",
            (timetable_id, class_id),
        ).fetchone()
        if session is None:
            raise AppError(404, "TIMETABLE_NOT_FOUND", "Buổi học không thuộc lớp đã chọn")
        if session["status"] == "CANCELLED":
            raise AppError(409, "SESSION_CANCELLED", "Buổi học đã bị hủy")
        self._class_for_attendance_actor(actor, class_id, session["session_date"])
        attendance = self.db.execute(
            "SELECT a.id,a.status FROM attendance a JOIN enrollments e "
            "ON e.class_id=a.class_id AND e.student_id=a.student_id AND e.status='ENROLLED' "
            "WHERE a.class_id=? AND a.student_id=? AND a.session_date=?",
            (class_id, student_id, session["session_date"]),
        ).fetchone()
        if attendance is None or attendance["status"] not in {"PRESENT", "LATE"}:
            raise AppError(409, "ATTENDANCE_NOT_ELIGIBLE", "Chỉ học viên đã điểm danh đến mới được điểm danh về")
        self.db.execute(
            "UPDATE attendance SET departure_status=?,departure_marked_by=?,"
            "departure_marked_at=CASE WHEN ?='RETURNED' THEN CURRENT_TIMESTAMP ELSE NULL END,"
            "updated_at=CURRENT_TIMESTAMP WHERE id=?",
            (departure_status, actor["id"] if departure_status == "RETURNED" else None, departure_status, attendance["id"]),
        )
        self.db.commit()
        row = self.db.execute(
            "SELECT a.id,a.class_id,a.student_id,a.session_date,a.status,a.departure_status,"
            "a.departure_marked_by,a.departure_marked_at,s.student_code,s.full_name,c.code AS class_code "
            "FROM attendance a JOIN students s ON s.id=a.student_id JOIN classes c ON c.id=a.class_id WHERE a.id=?",
            (attendance["id"],),
        ).fetchone()
        self.audit(actor["id"], "UPDATE", "attendance_departure", attendance["id"], {
            "class_id": class_id, "timetable_id": timetable_id, "departure_status": departure_status,
        })
        return row_dict(row) or {}


def clean_text(value: Any, max_len: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        value = str(value)
    return " ".join(value.strip().split())[:max_len]


def validated_avatar_data(value: Any) -> str:
    if value in (None, ""):
        return ""
    if not isinstance(value, str):
        raise AppError(400, "VALIDATION_ERROR", "Ảnh đại diện không hợp lệ")
    match = re.fullmatch(r"data:(image/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)", value)
    if not match:
        raise AppError(400, "VALIDATION_ERROR", "Ảnh đại diện phải là PNG, JPEG, GIF hoặc WebP")
    try:
        decoded = base64.b64decode(match.group(2), validate=True)
    except (ValueError, binascii.Error) as exc:
        raise AppError(400, "VALIDATION_ERROR", "Ảnh đại diện không hợp lệ") from exc
    if not decoded or len(decoded) > 512 * 1024:
        raise AppError(413, "PAYLOAD_TOO_LARGE", "Ảnh đại diện tối đa 512 KB")
    mime = match.group(1)
    valid_signature = {
        "image/png": decoded.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/jpeg": decoded.startswith(b"\xff\xd8\xff"),
        "image/gif": decoded.startswith((b"GIF87a", b"GIF89a")),
        "image/webp": decoded.startswith(b"RIFF") and decoded[8:12] == b"WEBP",
    }
    if not valid_signature[mime]:
        raise AppError(400, "VALIDATION_ERROR", "Ảnh đại diện không khớp định dạng MIME")
    return value


def strict_class_name(value: Any, *, required: bool = False) -> str:
    """Normalize a class name without coercing or silently truncating input.

    Existing callers may omit a class name while assembling a partial local
    workflow. Once the wire explicitly carries ``name`` (including an empty
    string), the API must reject it instead of persisting a blank value.
    """
    if not isinstance(value, str):
        raise AppError(400, "VALIDATION_ERROR", "Tên lớp phải là văn bản")
    name = " ".join(value.strip().split())
    if required and not name:
        raise AppError(400, "VALIDATION_ERROR", "Tên lớp là bắt buộc")
    if len(name) > 160:
        raise AppError(400, "VALIDATION_ERROR", "Tên lớp không được dài quá 160 ký tự")
    return name


def public_user(user: sqlite3.Row) -> Dict[str, Any]:
    result = {"id": user["id"], "username": user["username"], "email": user["email"], "full_name": user["full_name"], "role": user["role"], "phone": user["phone"], "date_of_birth": user["date_of_birth"], "gender": user["gender"], "nationality": user["nationality"], "english_name": user["english_name"], "address": user["address"], "skype": user["skype"], "facebook": user["facebook"], "zalo": user["zalo"], "note": user["note"], "avatar_data": user["avatar_data"]}
    if user["role"] == "PARENT":
        result["parent_id"] = user["parent_id"]
    result["permission_groups"] = list(staff_permission_groups(user))
    return result


def staff_permission_groups(user: sqlite3.Row) -> tuple[str, ...]:
    if user["role"] != "STAFF":
        return ()
    try:
        value = json.loads(user["permissions_json"] or "[]")
    except (TypeError, ValueError):
        return ()
    if not isinstance(value, list):
        return ()
    return tuple(item for item in value if isinstance(item, str) and item in STAFF_PERMISSION_GROUPS)


def require_staff_group(user: sqlite3.Row, *groups: str) -> None:
    if user["role"] == "STAFF" and not set(staff_permission_groups(user)).intersection(groups):
        raise AppError(403, "FORBIDDEN", "permission group is not allowed for this action")


def require_staff_finance_api(user: sqlite3.Row, path: str, *, write: bool = False) -> None:
    """Allow draft invoice preparation and approval through distinct staff groups."""
    if user["role"] != "STAFF":
        return
    groups = set(staff_permission_groups(user))
    if "Quản lý tài chính" in groups:
        return
    if path == "/api/finance/bill-classes" and not write and "Nhân viên sale" in groups:
        return
    if path == "/api/finance/bills" and write and "Nhân viên sale" in groups:
        return
    if re.fullmatch(r"/api/finance/bills/[0-9]+/confirm", path) and write and "Giám đốc trung tâm" in groups:
        return
    if "Giám đốc trung tâm" in groups and not write and (
        path == "/api/finance/bills" or re.fullmatch(r"/api/finance/bills/[0-9]+", path)
    ):
        return
    shared = ("bills", "contracts", "contract", "contract-catalog", "contract-discounts", "appointments")
    if path.startswith("/api/finance/"):
        resource = path[len("/api/finance/"):].split("/", 1)[0]
        if resource in shared and "Nhân viên sale" in groups:
            if write and resource in {"bills", "contracts", "contract"}:
                raise AppError(403, "FORBIDDEN", "finance permission group is required for financial writes")
            return
        raise AppError(403, "FORBIDDEN", "finance permission group is required")
    if path.startswith("/api/export/finance-"):
        resource = path[len("/api/export/finance-"):].split("/", 1)[0]
        if resource in {"bills", "contracts", "appointments"} and "Nhân viên sale" in staff_permission_groups(user):
            return
        raise AppError(403, "FORBIDDEN", "finance permission group is required")


_STAFF_READ_GROUPS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("/api/staff", ("Quản lý trung tâm",)),
    ("/api/teachers", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/parents", ("Quản lý trung tâm",)),
    # Sale retains the existing full student read selected by the owner. A
    # teacher-capable account is converted to TEACHER before this check and
    # receives only students in its assigned classes and branch.
    ("/api/students", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng", "Quản lý trung tâm", "Quản lý đào tạo", "Giáo viên")),
    ("/api/courses", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/classrooms", ("Quản lý trung tâm", "Quản lý đào tạo", "Giáo viên")),
    ("/api/session-slots", ("Quản lý trung tâm", "Quản lý đào tạo", "Giáo viên")),
    ("/api/attendance", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/timetable", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/evaluations", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/tests", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/test-results", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/homework", ("Quản lý đào tạo", "Đào tạo không ghi danh", "Giáo viên")),
    ("/api/crm/filter-options", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/crm/sale-owners", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng")),
    ("/api/potential-customers/bulk-transfer", ("Quản lý khách hàng tiềm năng",)),
    ("/api/potential-customers", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng")),
    ("/api/trial-registrations", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/customer-tests", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/pending-enrollments", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/call-history", ("Nhân viên sale", "Hỗ trợ khách hàng")),
    ("/api/callcenter/history", ("Nhân viên sale", "Hỗ trợ khách hàng")),
)


def _teacher_scoped_api(method: str, path: str, resource_route: str = "") -> bool:
    """HTTP surfaces that already implement teacher assignment scoping."""
    if method == "GET":
        if path == "/api/generated/screens" and resource_route == "/training/absent-v2":
            return True
        patterns = (
            r"/api/dashboard",
            # The shared bell endpoint returns tenant-wide categories for
            # STAFF but an intentionally empty safe projection for TEACHER.
            # Run it as the teacher role so a teacher-capable staff account
            # cannot see center-wide enrollment, contract, or invoice alerts.
            r"/api/notifications",
            r"/api/classes(?:/[^/]+(?:/(?:students|sessions|modal-(?:close|cancel)))?)?",
            r"/api/students(?:/[^/]+(?:/classes)?)?",
            r"/api/courses",
            r"/api/courses/[^/]+(?:/(?:classes|tests|skills|assignments|syllabus|syllabus/document|lectures|lectures/\d+/file))?",
            r"/api/classrooms",
            r"/api/session-slots",
            r"/api/attendance(?:/departure)?",
            r"/api/reports/attendance",
            r"/api/report-engine",
            r"/api/reports/catalog",
            r"/api/timetable(?:/week|/\d+(?:/students)?)?",
            r"/api/evaluations",
            r"/api/tests(?:/\d+/results)?",
            r"/api/homework(?:/(?:sessions|submissions|comments|submissions/\d+/attachment))?",
        )
    elif method == "POST":
        patterns = (
            r"/api/attendance(?:/departure)?",
            r"/api/timetable(?:/\d+(?:/(?:cancel|reschedule))?)?",
            r"/api/evaluations",
            r"/api/tests",
            r"/api/test-results",
            r"/api/homework(?:/(?:score|comments))?",
        )
    else:
        return False
    return any(re.fullmatch(pattern, path) for pattern in patterns)


def _staff_teacher_only(user: sqlite3.Row) -> bool:
    groups = set(staff_permission_groups(user))
    return user["role"] == "STAFF" and groups == {"Giáo viên"}


def _effective_teacher_api_user(
    user: sqlite3.Row,
    method: str,
    path: str,
    *,
    resource_route: str = "",
) -> sqlite3.Row | Dict[str, Any]:
    """Reuse TEACHER's existing service checks without changing the account row."""
    groups = set(staff_permission_groups(user)) if user["role"] == "STAFF" else set()
    if "Giáo viên" not in groups:
        return user
    if _teacher_scoped_api(method, path, resource_route):
        # Training managers keep their existing wider training grant. For the
        # teacher-only capability, all other staff groups remain independent.
        if groups & {"Quản lý đào tạo", "Đào tạo không ghi danh"}:
            return user
        # Several existing CRM groups are explicitly allowed to read student
        # records. Keep that grant when a staff member also teaches; the
        # teacher scope still applies to class, session, and roster APIs.
        if method == "GET" and re.fullmatch(r"/api/students(?:/[^/]+(?:/classes)?)?", path) and groups & {
            "Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng", "Quản lý trung tâm",
        }:
            return user
        scoped = dict(user)
        scoped["source_role"] = "STAFF"
        scoped["role"] = "TEACHER"
        return scoped
    safe_shared = {
        ("GET", "/api/branch-manager/scope"), ("GET", "/api/screen-specs"),
        ("GET", "/api/_modules"), ("POST", "/api/profile"),
        ("POST", "/api/auth/change-password"), ("POST", "/api/auth/logout"),
    }
    if _staff_teacher_only(user) and (method, path) not in safe_shared:
        raise AppError(403, "FORBIDDEN", "Giáo viên chỉ được dùng các chức năng đào tạo đã phân công")
    return user


def require_staff_read_api(user: sqlite3.Row, path: str) -> None:
    """Keep CRM and follow-up PII reads aligned with the visible staff groups."""
    if user["role"] != "STAFF":
        return
    # Sales can use the existing enrollment roster lookup while helping a
    # prospect choose a class. The service deliberately omits parent contact
    # fields for STAFF, and the general class catalog/detail endpoints remain
    # restricted to training groups.
    if re.fullmatch(r"/api/classes/\d+/students", path):
        require_staff_group(user, "Nhân viên sale", "Quản lý đào tạo", "Đào tạo không ghi danh")
        return
    for prefix, groups in _STAFF_READ_GROUPS:
        if path == prefix or path.startswith(prefix + "/"):
            require_staff_group(user, *groups)
            return


_STAFF_WRITE_GROUPS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("/api/finance/bills", ("Quản lý tài chính",)),
    ("/api/finance/contracts", ("Quản lý tài chính",)),
    ("/api/finance/contract-catalog", ("Quản lý tài chính",)),
    ("/api/finance/contract-discounts", ("Quản lý tài chính",)),
    ("/api/app-registrations", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/students", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/teachers", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/parents", ("Quản lý trung tâm",)),
    ("/api/staff", ("Quản lý trung tâm",)),
    ("/api/courses", ("Quản lý đào tạo",)),
    ("/api/course-skills", ("Quản lý đào tạo",)),
    ("/api/course-assignments", ("Quản lý đào tạo",)),
    ("/api/classrooms", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/session-slots", ("Quản lý trung tâm", "Quản lý đào tạo")),
    ("/api/classes", ("Quản lý đào tạo",)),
    ("/api/attendance", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/timetable", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/evaluations", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/tests", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/test-results", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/homework", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/enrollment-confirmations", ("Quản lý đào tạo", "Đào tạo không ghi danh")),
    ("/api/trial-registrations", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/customer-tests", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/pending-enrollments", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Quản lý đào tạo")),
    ("/api/surveys", ("Quản lý trung tâm", "Hỗ trợ khách hàng")),
    ("/api/survey-pages", ("Quản lý trung tâm", "Hỗ trợ khách hàng")),
    ("/api/survey-questions", ("Quản lý trung tâm", "Hỗ trợ khách hàng")),
    ("/api/call-history", ("Nhân viên sale", "Hỗ trợ khách hàng")),
    ("/api/potential-customers/bulk-transfer", ("Quản lý khách hàng tiềm năng",)),
    ("/api/potential-customers", ("Nhân viên sale", "Quản lý khách hàng tiềm năng", "Hỗ trợ khách hàng")),
    ("/api/sale", ("Nhân viên sale",)),
)


def require_staff_write_api(user: sqlite3.Row, path: str) -> None:
    if user["role"] != "STAFF":
        return
    groups = set(staff_permission_groups(user))
    if path == "/api/finance/bills" and "Nhân viên sale" in groups:
        return
    if re.fullmatch(r"/api/finance/bills/[0-9]+/confirm", path) and groups & {"Quản lý tài chính", "Giám đốc trung tâm"}:
        return
    for prefix, groups in _STAFF_WRITE_GROUPS:
        if path == prefix or path.startswith(prefix + "/"):
            require_staff_group(user, *groups)
            return


def require_role(user: sqlite3.Row, *roles: str) -> None:
    if user["role"] not in roles:
        raise AppError(403, "FORBIDDEN", "role is not allowed for this action")


class RequestHandler(BaseHTTPRequestHandler):
    server_version = "CenterEdu/1.0"
    sys_version = ""

    @property
    def service(self) -> CenterEduService:
        return self.server.service  # type: ignore[attr-defined]

    def log_message(self, fmt: str, *args: Any) -> None:
        if os.environ.get("CENTER_EDU_ACCESS_LOG", "0") == "1":
            super().log_message(fmt, *args)

    def send_json(self, status: int, value: Dict[str, Any], *, headers: Optional[Dict[str, str]] = None) -> None:
        # Rich-demo fixture wording stays in SQLite for stable joins/tests;
        # customer-facing JSON strips it at the presentation boundary.
        body = json.dumps(sanitize_customer_payload(value), ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        for key, val in (headers or {}).items():
            self.send_header(key, val)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            return

    def send_csv(self, filename: str, rows: List[Dict[str, Any]]) -> None:
        fields: List[str] = []
        for row in rows:
            for key in row:
                if key not in fields:
                    fields.append(key)
        output = io.StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=fields or ["message"])
        writer.writeheader()
        if rows:
            writer.writerows({key: row.get(key, "") for key in fields} for row in rows)
        else:
            writer.writerow({"message": "No data"})
        body = output.getvalue().encode("utf-8-sig")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            return

    def send_csv_text(self, filename: str, content: str) -> None:
        """Send a preformatted UTF-8 CSV owned by a domain exporter."""
        body = content.encode("utf-8-sig")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_security_headers()
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            return

    def error(self, exc: AppError) -> None:
        error: Dict[str, Any] = {"code": exc.code, "message": exc.message}
        if exc.details:
            error["details"] = exc.details
        self.send_json(exc.status, {"ok": False, "error": error})

    def send_security_headers(self) -> None:
        # Keep the local shell self-contained: the product serves its own
        # static bundle and talks only to its same-origin JSON API. Inline
        # styles are retained for the small dashboard spacing helper.
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")

    def read_json(self) -> Dict[str, Any]:
        try:
            raw_length = self.headers.get("Content-Length", "0")
            try:
                length = int(raw_length)
            except (TypeError, ValueError) as exc:
                raise AppError(400, "INVALID_CONTENT_LENGTH", "Content-Length must be an integer") from exc
            if length < 0:
                raise AppError(400, "INVALID_CONTENT_LENGTH", "Content-Length must not be negative")
            request_path = urlparse(self.path).path.rstrip("/")
            bounded_course_lecture = re.fullmatch(r"/api/courses/[^/]+/lectures(?:/\d+|/import(?:/preview)?)?", request_path)
            bounded_course_file = bounded_course_lecture or re.fullmatch(r"/api/courses/[^/]+/syllabus/document", request_path)
            bounded_homework_file = request_path == "/api/homework/submit"
            bounded_absence_file = re.fullmatch(r"/api/training/absence/\d+/comment", request_path)
            limit = 8_000_000 if bounded_course_lecture else 7_100_000 if bounded_course_file or bounded_homework_file or bounded_absence_file else 1_000_000
            if length > limit:
                raise AppError(413, "PAYLOAD_TOO_LARGE", "request body is too large")
            raw = self.rfile.read(length) if length else b"{}"
            value = json.loads(raw.decode("utf-8"))
            if not isinstance(value, dict):
                raise ValueError
            return value
        except AppError:
            raise
        except (ValueError, UnicodeDecodeError) as exc:
            raise AppError(400, "INVALID_JSON", "request body must be a JSON object") from exc

    def cookie_token(self) -> str:
        cookies = SimpleCookie(self.headers.get("Cookie", ""))
        morsel = cookies.get("center_session")
        return morsel.value if morsel else ""

    def current_user(self, *, required: bool = True, enforce_app_access: bool = True) -> Tuple[Optional[sqlite3.Row], Optional[sqlite3.Row]]:
        token = self.cookie_token()
        session = self.service.session(token)
        if not session:
            if required:
                raise AppError(401, "AUTH_REQUIRED", "login is required")
            return None, None
        user = self.service.authenticated_user(session)
        if enforce_app_access and user is not None and user["role"] == "STUDENT":
            self.service.assert_student_app_access(user)
        return user, session

    def check_csrf(self, session: sqlite3.Row) -> None:
        if not hmac.compare_digest(self.headers.get("X-CSRF-Token", ""), session["csrf_token"]):
            raise AppError(403, "CSRF_REQUIRED", "X-CSRF-Token is required")

    @staticmethod
    def require_report_route(user: sqlite3.Row, route: str) -> None:
        if not route_allowed(user["role"], route, staff_permission_groups(user)):
            raise AppError(403, "ROLE_FORBIDDEN", "report is not available for this role")

    def do_GET(self) -> None:
        with self.service.db_lock:
            self._do_GET()

    def _do_GET(self) -> None:
        try:
            parsed = urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            if path.startswith("/change_language/"):
                language = path.rsplit("/", 1)[-1]
                if language not in {"vi", "en"}:
                    raise AppError(404, "LANGUAGE_NOT_SUPPORTED", "supported languages are vi and en")
                target = parse_qs(parsed.query).get("next", ["/"])[0]
                if not target.startswith("/") or target.startswith("//") or "\\" in target or any(ord(char) < 32 for char in target):
                    target = "/"
                self.send_response(303)
                self.send_header("Location", target)
                self.send_header("Set-Cookie", "center_edu_language=" + language + "; Path=/; Max-Age=31536000; SameSite=Lax")
                self.send_header("Content-Length", "0")
                self.send_header("Cache-Control", "no-store")
                self.send_security_headers()
                self.end_headers()
                return
            if path == "/api/health":
                self.send_json(200, {"ok": True, "service": "center-edu-rebuild", "database": "sqlite", "time": now()})
                return
            if path == "/api/brand":
                self.send_json(200, {"ok": True, "data": self.service.public_center_brand()}, headers={"Cache-Control": "no-store"})
                return
            if path == "/api/auth/me":
                user, session = self.current_user(required=False)
                if not user or not session:
                    self.send_json(200, {"ok": True, "authenticated": False})
                else:
                    self.send_json(200, {"ok": True, "authenticated": True, "user": public_user(user), "policy": sanitized_policy(user["role"], staff_permission_groups(user)), "csrf_token": session["csrf_token"], "expires_at": session["expires_at"]})
                return
            if re.fullmatch(r"/get_form_register/[0-9]+", path):
                self.service.public_registration_form(path.rsplit("/", 1)[1])
                self.serve_static("public-registration.html")
                return
            if re.fullmatch(r"/api/public/registration-forms/[0-9]+", path):
                self.send_json(200, {"ok": True, "data": self.service.public_registration_form(path.rsplit("/", 1)[1])})
                return
            if not path.startswith("/api/"):
                # Every reference menu item is a history API route.  Serve the
                # authenticated SPA shell for extensionless deep links so a
                # refresh at /finance/bill/index (or any future screen) keeps
                # the URL and lets the client render its evidence-derived
                # screen. Static assets still resolve by their real filename.
                if path == "/" or "." not in Path(path).name:
                    self.serve_static("index.html")
                else:
                    self.serve_static(path.lstrip("/"))
                return
            user, _ = self.current_user()
            resource_route = parse_qs(parsed.query).get("route", [""])[0]
            user = _effective_teacher_api_user(user, "GET", path, resource_route=resource_route)
            if user["role"] == "PARENT":
                if path == "/api/parent/children":
                    self.send_json(200, {"ok": True, "data": self.service.parent_children(user)})
                    return
                match = re.fullmatch(r"/api/parent/children/(\d+)/dashboard", path)
                if match:
                    self.send_json(200, {"ok": True, "data": self.service.parent_child_dashboard(user, match.group(1))})
                    return
                raise AppError(403, "FORBIDDEN", "This account can only access its linked student portal")
            require_staff_finance_api(user, path)
            require_staff_read_api(user, path)
            if path == "/api/_modules":
                self.send_json(200, {"ok": True, "data": self.service.frontend_module_names()})
                return
            if path == "/api/branch-manager/scope":
                self.send_json(200, {"ok": True, "data": self.service.branch_scope(user)})
                return
            if path == "/api/branch-manager/branches":
                self.send_json(200, {"ok": True, "data": self.service.branch_admin_list(user)})
                return
            if path == "/api/branch-manager/records":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.branch_records(
                    user, params.get("q", [""])[0], params.get("branch_id", [None])[0]
                )})
                return
            if path.startswith("/api/branch-manager/records/"):
                record_id = path.rsplit("/", 1)[1]
                if not record_id.isdigit():
                    raise AppError(404, "NOT_FOUND", "branch record not found")
                actor = self.service.branch_actor(user)
                if actor is None:
                    raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
                try:
                    self.send_json(200, {"ok": True, "data": self.service.branch_store.read(actor, int(record_id))})
                except ScopeDenied as exc:
                    raise AppError(404, "NOT_FOUND", "branch record not found") from exc
                return
            if path == "/api/branch-manager/export":
                params = parse_qs(parsed.query)
                actor = self.service.branch_actor(user)
                if actor is None:
                    raise AppError(403, "FORBIDDEN", "branch scope is unavailable")
                try:
                    branch_id = int(params.get("branch_id", [""])[0]) if params.get("branch_id", [""])[0] else None
                    content = self.service.branch_store.export_csv(actor, branch_id=branch_id)
                except ScopeDenied as exc:
                    raise AppError(403, "SCOPE_DENIED", str(exc)) from exc
                self.send_csv_text("branch-records.csv", content)
                return
            if path == "/api/screen-specs":
                route = parse_qs(parsed.query).get("route", [""])[0]
                if route and not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.screen_specs(user, route)})
                return
            if path == "/api/generated/screens":
                screen_params = parse_qs(parsed.query)
                route = screen_params.get("route", [""])[0]
                if not route:
                    raise AppError(400, "VALIDATION_ERROR", "route is required")
                if not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                filters = {}
                if route == "/cso/customer-care":
                    for key in ("status", "class_name", "staff_name", "care_round", "action", "action_search", "result", "result_search", "purpose", "purpose_search", "date_from", "date_to", "page_size"):
                        values = screen_params.get(key, [])
                        if not values:
                            continue
                        filters[key] = values[0].split(",") if key in {"action", "result", "purpose"} else values[0]
                self.send_json(200, {"ok": True, "data": self.service.generated_screen(user, route, screen_params.get("q", [""])[0], filters=filters)})
                return
            absence_history = re.fullmatch(r"/api/training/absence/(\d+)/history", path)
            if absence_history:
                if not route_allowed(user["role"], "/training/absent-v2", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.training_absence_history(user, absence_history.group(1))})
                return
            absence_attachment = re.fullmatch(r"/api/training/absence/(\d+)/attachments/(\d+)", path)
            if absence_attachment:
                if not route_allowed(user["role"], "/training/absent-v2", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {
                    "ok": True,
                    "data": self.service.training_absence_attachment(user, *absence_attachment.groups()),
                })
                return
            if path == "/api/export/generated-screen":
                export_params = parse_qs(parsed.query)
                if export_params.get("route", [""])[0] == "/callcenter/get-statistic":
                    require_role(user, "ADMIN", "STAFF")
                    filters = {key: export_params.get(key, [""])[0] for key in ("direction", "date_from", "date_to")}
                    from modules.center_lane import export_csv as export_call_statistic_csv
                    try:
                        content = export_call_statistic_csv(self.service.db, "/callcenter/get-statistic", filters, role=user["role"])
                    except ValueError as exc:
                        raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                    if filters.get("direction") == "outbound": content = content.replace("Nhân viên nghe", "Nhân viên gọi", 1)
                    self.send_csv_text("call-statistics.csv", content.lstrip("\ufeff"))
                    return
                route = parse_qs(parsed.query).get("route", [""])[0]
                if not route:
                    raise AppError(400, "VALIDATION_ERROR", "route is required")
                if not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                filters = {}
                if route == "/cso/customer-care":
                    for key in ("status", "class_name", "staff_name", "care_round", "action", "action_search", "result", "result_search", "purpose", "purpose_search", "date_from", "date_to", "page_size"):
                        values = export_params.get(key, [])
                        if not values:
                            continue
                        filters[key] = values[0].split(",") if key in {"action", "result", "purpose"} else values[0]
                rows = self.service.export_generated_screen(user, route, export_params.get("q", [""])[0], filters=filters)
                self.send_csv("generated-screen.csv", rows)
                return
            if path == "/api/dashboard":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.dashboard(
                    user,
                    params.get("date", [""])[0],
                    params.get("q", [""])[0],
                )})
            elif path == "/api/dashboard/finance":
                if not route_allowed(user["role"], "/dashboard/finance", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.finance_dashboard(user)})
            elif path == "/api/notifications":
                # Header bell icon — 10 notification-category tabs matching demo layout.
                # Each tab returns a count + latest items from real DB tables where data exists.
                db = self.service.db
                params = parse_qs(parsed.query)
                tab = params.get("tab", ["Thông báo"])[0]
                NOTIF_TABS = [
                    "Thông báo", "Sự kiện", "Xin nghỉ", "Hỗ trợ KH", "Lịch hẹn trễ",
                    "Ghi danh mới", "Nhận KH", "Hợp đồng", "Hóa đơn", "Ghi danh",
                    "Lớp sắp KT", "Bình luận", "HV hết hạn bảo lưu"
                ]
                if tab not in NOTIF_TABS:
                    raise AppError(400, "VALIDATION_ERROR", "notification tab is invalid")
                # The legacy notification queries below are tenant-wide. Do
                # not expose them to teacher, student or branch-scoped users.
                if user["role"] not in {"ADMIN", "STAFF"}:
                    self.send_json(200, {"ok": True, "data": {"tab": tab, "tabs": NOTIF_TABS, "total": 0, "items": []}})
                    return
                items = []
                total = 0
                try:
                    if tab == "Ghi danh mới":
                        rows = db.execute("SELECT customer_name,phone,created_at FROM pending_enrollments ORDER BY id DESC LIMIT 20").fetchall()
                        items = [{"title": dict(r).get("customer_name", ""), "sub": dict(r).get("phone", ""), "time": str(dict(r).get("created_at") or "")} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM pending_enrollments").fetchone()[0]
                    elif tab == "Ghi danh":
                        rows = db.execute(
                            "SELECT s.full_name AS student_name,c.name AS class_name,e.enrolled_at "
                            "FROM enrollments e JOIN students s ON s.id=e.student_id "
                            "JOIN classes c ON c.id=e.class_id WHERE e.status='ENROLLED' "
                            "ORDER BY e.id DESC LIMIT 20"
                        ).fetchall()
                        items = [{"title": r["student_name"], "sub": r["class_name"], "time": r["enrolled_at"]} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM enrollments WHERE status='ENROLLED'").fetchone()[0]
                    elif tab == "Lịch hẹn trễ":
                        rows = db.execute("SELECT student_name,appointment_date,amount FROM finance_appointments WHERE status=? AND appointment_date<date('now','+7 hours') ORDER BY appointment_date LIMIT 20", ("Chưa xử lý",)).fetchall() if db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='finance_appointments'").fetchone() else []
                        items = [{"title": dict(r).get("student_name", ""), "sub": dict(r).get("appointment_date", ""), "time": str(dict(r).get("amount") or "")} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM finance_appointments WHERE status=? AND appointment_date<date('now','+7 hours')", ("Chưa xử lý",)).fetchone()[0] if rows else 0
                    elif tab == "Hợp đồng":
                        rows = db.execute("SELECT f.contract_code,COALESCE(s.full_name,f.package_name,'') AS subject,f.created_at FROM finance_contracts f LEFT JOIN students s ON s.id=f.student_id ORDER BY f.id DESC LIMIT 20").fetchall() if db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='finance_contracts'").fetchone() else []
                        items = [{"title": dict(r).get("contract_code", ""), "sub": dict(r).get("subject", ""), "time": str(dict(r).get("created_at") or "")} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM finance_contracts").fetchone()[0] if rows else 0
                    elif tab == "Hóa đơn":
                        rows = db.execute("SELECT invoice_code,customer_name,created_at FROM finance_bills ORDER BY id DESC LIMIT 20").fetchall() if db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='finance_bills'").fetchone() else []
                        items = [{"title": dict(r).get("invoice_code", ""), "sub": dict(r).get("customer_name", ""), "time": str(dict(r).get("created_at") or "")} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM finance_bills").fetchone()[0] if rows else 0
                    elif tab == "Hỗ trợ KH":
                        rows = db.execute("SELECT title,customer_name,created_at FROM support_tickets ORDER BY id DESC LIMIT 20").fetchall() if db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='support_tickets'").fetchone() else []
                        items = [{"title": dict(r).get("title", ""), "sub": dict(r).get("customer_name", ""), "time": str(dict(r).get("created_at") or "")} for r in rows]
                        total = db.execute("SELECT COUNT(*) FROM support_tickets").fetchone()[0] if rows else 0
                    elif tab == "Lớp sắp KT":
                        # A class end date does not prove an upcoming test.
                        pass
                    elif tab == "HV hết hạn bảo lưu":
                        # Paused status alone does not prove an expired reserve.
                        pass
                    else:
                        items = []
                        total = 0
                except sqlite3.Error as exc:
                    raise AppError(500, "NOTIFICATION_QUERY_FAILED", "notifications could not be loaded") from exc
                self.send_json(200, {"ok": True, "data": {"tab": tab, "tabs": NOTIF_TABS, "total": total, "items": items}})
            elif path == "/api/appointments-upcoming":
                # Header calendar icon — upcoming appointments for the dating badge.
                db = self.service.db
                items = []
                try:
                    tbl = db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='finance_appointments'").fetchone()
                    if tbl:
                        rows = db.execute(
                            "SELECT id,student_name,parent_name,appointment_date,amount,status FROM finance_appointments WHERE status=? ORDER BY appointment_date LIMIT 30",
                            ("Chưa xử lý",),
                        ).fetchall()
                        items = [{"id": dict(r).get("id"), "name": dict(r).get("student_name") or dict(r).get("parent_name") or "—", "date": str(dict(r).get("appointment_date") or ""), "amount": dict(r).get("amount") or 0, "status": dict(r).get("status") or ""} for r in rows]
                except Exception:
                    items = []
                self.send_json(200, {"ok": True, "data": {"total": len(items), "items": items}})
            elif path == "/api/students":
                params = parse_qs(parsed.query)
                # Select2/native controls expose Vietnamese placeholder labels
                # when no option is selected.  Treat those labels as empty
                # filters at the HTTP boundary as a defense-in-depth guard.
                year_filter = params.get("year", [""])[0]
                school_filter = params.get("school", [""])[0]
                if year_filter == "Chọn năm":
                    year_filter = ""
                if school_filter == "Chọn trường học":
                    school_filter = ""
                self.send_json(200, {"ok": True, "data": self.service.students(
                    user, params.get("q", [""])[0], params.get("parent", [""])[0],
                    params.get("status", [""])[0], params.get("class_code", [""])[0],
                    params.get("referral_source", [""])[0], year_filter, school_filter,
                    params.get("branch_id", [None])[0]
                )})
            elif path == "/api/app-registrations":
                self.send_json(200, {"ok": True, "data": self.service.app_registrations(user, parse_qs(parsed.query).get("branch_id", [None])[0])})
            elif re.fullmatch(r"/api/app-registrations/[^/]+", path):
                self.send_json(200, {"ok": True, "data": self.service.app_registration_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/students/template":
                # Template is deliberately local and evidence-scoped. It does
                # not expose private reference data or claim private API parity.
                self.send_csv("students-template.csv", [{field: "" for field in STUDENT_IMPORT_FIELDS}])
            elif re.fullmatch(r"/api/students/[^/]+/classes", path):
                self.send_json(200, {"ok": True, "data": self.service.student_enrolled_classes(user, path.split("/")[3])})
            elif path.startswith("/api/students/"):
                self.send_json(200, {"ok": True, "data": self.service.student_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/teachers":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.teachers(user, params.get("q", [""])[0], params.get("nationality", [""])[0], params.get("status", [""])[0], params.get("branch_id", [None])[0])})
            elif path.startswith("/api/teachers/"):
                self.send_json(200, {"ok": True, "data": self.service.teacher_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/parents":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.parents(
                    user,
                    params.get("q", [""])[0],
                    params.get("status", [""])[0],
                    params.get("branch_id", [None])[0],
                    params.get("source_type", [""])[0],
                    params.get("source", [""])[0],
                    params.get("student_count", [""])[0],
                )})
            elif path.startswith("/api/parents/"):
                self.send_json(200, {"ok": True, "data": self.service.parent_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/staff-options":
                self.send_json(200, {"ok": True, "data": self.service.staff_options(user)})
            elif path == "/api/staff":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.staff(user, params.get("q", [""])[0], params.get("status", [""])[0])})
            elif path.startswith("/api/staff/"):
                try:
                    staff_id = int(path.rsplit("/", 1)[1])
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "staff id must be numeric") from exc
                row = next((item for item in self.service.staff(user) if int(item["id"]) == staff_id), None)
                if row is None:
                    raise AppError(404, "STAFF_NOT_FOUND", "staff not found")
                self.send_json(200, {"ok": True, "data": row})
            elif path == "/api/classrooms":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.classrooms(
                    user, params.get("q", [""])[0], params.get("status", [""])[0]
                )})
            elif path.startswith("/api/classrooms/"):
                self.send_json(200, {"ok": True, "data": self.service.classroom_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/session-slots":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.session_slots(
                    user, params.get("q", [""])[0], params.get("status", [""])[0]
                )})
            elif path.startswith("/api/session-slots/"):
                self.send_json(200, {"ok": True, "data": self.service.session_slot_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/courses":
                query = parse_qs(parsed.query).get("q", [""])[0]
                self.send_json(200, {"ok": True, "data": self.service.courses(query, user)})
            elif re.fullmatch(r"/api/courses/[^/]+/syllabus", path):
                self.send_json(200, {"ok": True, "data": self.service.course_syllabus(user, path.split("/")[3])})
            elif re.fullmatch(r"/api/courses/[^/]+/syllabus/document", path):
                self.send_json(200, {"ok": True, "data": self.service.course_syllabus_document(user, path.split("/")[3])})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures", path):
                self.send_json(200, {"ok": True, "data": self.service.course_lecture_plans(user, path.split("/")[3])})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures/\d+/file", path):
                parts = path.split("/")
                attachment_id = parse_qs(parsed.query).get("attachment_id", [None])[0]
                self.send_json(200, {"ok": True, "data": self.service.course_lecture_file(user, parts[3], parts[5], attachment_id)})
            elif path.startswith("/api/courses/") and path.endswith("/classes"):
                course_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.course_classes(user, course_id)})
            elif path.startswith("/api/courses/") and path.endswith("/tests"):
                course_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.course_tests(user, course_id)})
            elif re.fullmatch(r"/api/courses/[^/]+/skills", path):
                self.send_json(200, {"ok": True, "data": self.service.course_skills(user, path.split("/")[-2])})
            elif re.fullmatch(r"/api/courses/[^/]+/assignments", path):
                self.send_json(200, {"ok": True, "data": self.service.course_assignments(user, path.split("/")[-2])})
            elif path.startswith("/api/courses/"):
                self.send_json(200, {"ok": True, "data": self.service.course(path.rsplit("/", 1)[1], user)})
            elif path == "/api/classes":
                params = parse_qs(parsed.query)
                raw_course = params.get("course_id", [None])[0]
                if raw_course in (None, ""):
                    course_id = None
                else:
                    try:
                        course_id = int(raw_course)
                    except (TypeError, ValueError) as exc:
                        raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
                    if course_id < 1:
                        raise AppError(400, "VALIDATION_ERROR", "course_id must be positive")
                self.send_json(200, {"ok": True, "data": self.service.classes(
                    user,
                    params.get("q", [""])[0],
                    params.get("status", [""])[0],
                    course_id,
                    params.get("start_from", [""])[0],
                    params.get("start_to", [""])[0],
                    params.get("manager", [""])[0],
                    params.get("teacher", [""])[0],
                    params.get("branch_id", [None])[0],
                )})
            elif re.fullmatch(r"/api/classes/[^/]+/students", path):
                class_id = path.split("/")[3]
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.class_students(
                    user, class_id, params.get("status", [""])[0], params.get("session_date", [""])[0]
                )})
            elif re.fullmatch(r"/api/classes/[^/]+/sessions", path):
                class_id = path.split("/")[3]
                self.send_json(200, {"ok": True, "data": self.service.class_sessions(user, class_id)})
            elif re.fullmatch(r"/api/classes/[^/]+/modal-(close|cancel)", path):
                action = path.rsplit("/", 1)[1].split("-", 1)[1]
                class_id = path.split("/")[3]
                self.send_json(200, {"ok": True, "data": {"class": self.service.class_detail(class_id, user), "action": action}})
            elif path.startswith("/api/classes/"):
                self.send_json(200, {"ok": True, "data": self.service.class_detail(path.rsplit("/", 1)[1], user)})
            elif path == "/api/attendance/departure":
                params = parse_qs(parsed.query)
                class_id = params.get("class_id", [""])[0]
                timetable_id = params.get("timetable_id", [""])[0]
                self.send_json(200, {"ok": True, "data": self.service.attendance_departure(user, class_id, timetable_id)})
            elif path == "/api/attendance":
                params = parse_qs(parsed.query)
                raw = params.get("class_id", [None])[0]
                if raw in (None, ""):
                    class_id = None
                else:
                    try:
                        class_id = int(raw)
                    except (TypeError, ValueError) as exc:
                        raise AppError(400, "VALIDATION_ERROR", "class_id must be numeric") from exc
                    if class_id < 1:
                        raise AppError(400, "VALIDATION_ERROR", "class_id must be positive")
                self.send_json(200, {"ok": True, "data": self.service.attendance(
                    user,
                    class_id,
                    params.get("status", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                    params.get("homework_status", [""])[0],
                )})
            elif path == "/api/reports/attendance":
                self.require_report_route(user, "/report/training/attendance")
                self.send_json(200, {"ok": True, "data": self.service.report_attendance(user)})
            elif path == "/api/report-engine":
                params = parse_qs(parsed.query)
                route = params.get("route", ["/report/training/attendance"])[0]
                # Preserve the existing branch-manager class report, whose
                # rows are filtered by branch immediately below. Other roles
                # and report routes use the shared route policy.
                branch_scoped_class_report = (
                    user["role"] == "BRANCH_MANAGER"
                    and route == "/report/training/class/v2"
                )
                if not branch_scoped_class_report:
                    self.require_report_route(user, route)
                data = self.service.report_engine(user, route, params.get("q", [""])[0], params.get("date_from", [""])[0], params.get("date_to", [""])[0], params.get("class_id", [""])[0], params.get("teacher", [""])[0])
                if self.service.is_branch_manager(user):
                    data["rows"] = self.service.scope_report_rows(user, data.get("source_entity", ""), data.get("rows", []))
                    data["data_status"] = "OBSERVED" if data["rows"] else "NO_DATA"
                self.send_json(200, {"ok": True, "data": data})
            elif path == "/api/timetable":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.timetable(
                    user,
                    params.get("date", [None])[0],
                    params.get("teacher", [""])[0],
                    params.get("course", [""])[0],
                    params.get("class_code", [""])[0],
                    params.get("room", [""])[0],
                    params.get("time", [""])[0],
                    params.get("status", [""])[0],
                    params.get("classroom_id", [None])[0],
                    params.get("legacy_room", [""])[0],
                )})
            elif path == "/api/timetable/week":
                week_start = parse_qs(parsed.query).get("start", [""])[0]
                self.send_json(200, {"ok": True, "data": self.service.timetable_week(user, week_start)})
            elif path.startswith("/api/timetable/") and path.count("/") == 3:
                session_id = path.rsplit("/", 1)[1]
                self.send_json(200, {"ok": True, "data": self.service.timetable_detail(user, session_id)})
            elif path.startswith("/api/timetable/") and path.endswith("/students"):
                session_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.timetable_students(user, session_id)})
            elif path == "/api/evaluations":
                params = parse_qs(parsed.query)
                if params.get("session_id"):
                    self.send_json(200, {"ok": True, "data": self.service.evaluation_session(
                        user, params.get("class_id", [""])[0], params.get("session_id", [""])[0]
                    )})
                else:
                    self.send_json(200, {"ok": True, "data": self.service.evaluations(
                        user,
                        params.get("class", [""])[0],
                        params.get("status", [""])[0],
                        params.get("date_from", [""])[0],
                        params.get("date_to", [""])[0],
                    )})
            elif path == "/api/tests":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.tests(
                    user,
                    params.get("class", [""])[0],
                    params.get("status", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                )})
            elif path.startswith("/api/tests/") and path.endswith("/results"):
                test_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.test_results(user, test_id)})
            elif path == "/api/homework/sessions":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.homework_sessions(
                    user, params.get("class_id", [""])[0],
                )})
            elif path == "/api/homework/submissions":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.homework_submission_rows(
                    user,
                    params.get("session_id", [""])[0],
                    params.get("student_status", [""])[0],
                    params.get("submission_status", [""])[0],
                    params.get("q", [""])[0],
                )})
            elif path == "/api/homework/comments":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.homework_comments(
                    user, params.get("session_id", [""])[0], params.get("student_id", [""])[0],
                )})
            elif re.fullmatch(r"/api/homework/submissions/\d+/attachment", path):
                submission_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.homework_submission_file(user, submission_id)})
            elif path == "/api/homework":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.homework(
                    user,
                    params.get("class", [""])[0],
                    params.get("status", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                )})
            elif path == "/api/trial-registrations":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.trial_registrations(
                    user,
                    params.get("status", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                )})
            elif path == "/api/crm/filter-options":
                self.send_json(200, {"ok": True, "data": self.service.crm_filter_options(user)})
            elif path == "/api/crm/sale-owners":
                self.send_json(200, {"ok": True, "data": self.service.crm_sale_owner_options(user)})
            elif path == "/api/enrollment-confirmations":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.enrollment_confirmations(
                    user, params.get("status", [""])[0], params.get("class", [""])[0],
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0]
                )})
            elif path.startswith("/api/enrollment-confirmations/"):
                self.send_json(200, {"ok": True, "data": self.service.enrollment_confirmation(user, path.rsplit("/", 1)[1])})
            elif path == "/api/customer-tests":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.customer_tests(
                    user,
                    params.get("q", [""])[0],
                    params.get("status", [""])[0],
                    params.get("sales_owner", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                )})
            elif path.startswith("/api/customer-tests/"):
                test_id = path.rsplit("/", 1)[1]
                self.send_json(200, {"ok": True, "data": row_dict(self.service._customer_test(user, test_id)) or {}})
            elif path == "/api/pending-enrollments":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.pending_enrollments(
                    user,
                    params.get("status", [""])[0],
                    params.get("course", [""])[0],
                    params.get("preferred_day", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                )})
            elif path.startswith("/api/pending-enrollments/"):
                enrollment_id = path.rsplit("/", 1)[1]
                self.send_json(200, {"ok": True, "data": row_dict(self.service._pending_enrollment(user, enrollment_id)) or {}})
            elif path == "/api/finance/contracts":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_contracts(
                    user, params.get("q", [""])[0], params.get("payment_status", [""])[0],
                    params.get("contract_status", [""])[0], params.get("sales_owner", [""])[0],
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0],
                    params.get("expiry_from", [""])[0], params.get("expiry_to", [""])[0],
                    params.get("course_id", [""])[0], params.get("branch", [""])[0],
                    params.get("creator", [""])[0], params.get("discount", [""])[0],
                    params.get("expired_date_status", [""])[0],
                    params.get("status_learning", [""])[0], params.get("discount_id", [""])[0],
                )})
            elif path == "/api/finance/bill-classes":
                self.send_json(200, {"ok": True, "data": self.service.finance_bill_classes(user)})
            elif path == "/api/finance/contracts/summary":
                params = parse_qs(parsed.query)
                keys = ("q", "payment_status", "contract_status", "sales_owner", "date_from", "date_to", "expiry_from", "expiry_to", "course_id", "branch", "creator", "discount", "expired_date_status", "status_learning", "discount_id")
                values = {key: params.get(key, [""])[0] for key in keys}
                self.send_json(200, {"ok": True, "data": self.service.finance_contract_summary(user, **values)})
            elif path == "/api/finance/contract-discounts":
                self.send_json(200, {"ok": True, "data": self.service.finance_contract_discounts(user)})
            elif path == "/api/finance/contract/upload/template":
                # The finance_contract module owns the local CSV contract;
                # this coordinator branch supplies the authenticated HTTP
                # boundary without duplicating its parser or schema.
                store = getattr(self.service, "finance_contract_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance contract module is unavailable")
                self.send_csv_text("finance-contract-template.csv", store.template_csv().lstrip("\ufeff"))
            elif path == "/api/finance/contract/get_extension_contract":
                store = getattr(self.service, "finance_contract_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance contract module is unavailable")
                params = parse_qs(parsed.query)
                try:
                    data = store.get_extension_contract(
                        role=user["role"],
                        class_id=params.get("class_id", [None])[0],
                        query=params.get("q", [""])[0],
                    )
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                self.send_json(200, {"ok": True, "data": data})
            elif path == "/api/reports/catalog":
                self.send_json(200, {"ok": True, "data": self.service.report_export_catalog()})
            elif path == "/api/reports/run":
                params = parse_qs(parsed.query)
                route = params.get("route", [""])[0]
                if not route:
                    raise AppError(400, "VALIDATION_ERROR", "route is required")
                self.require_report_route(user, route)
                filters = {key: values[0] for key, values in params.items() if key not in {"route", "group_by", "limit"}}
                # Keep the configuration-driven report adapter subject to the
                # same actor scope as the legacy report-engine endpoint. These
                # internal transport fields never render as user filters.
                filters["_actor_role"] = user["role"]
                filters["_actor_id"] = user["id"]
                self.send_json(200, {"ok": True, "data": self.service.report_engine_v2.run(route, filters=filters, group_by=params.get("group_by", [""])[0] or None, limit=int(params.get("limit", ["100"])[0]))})
            elif path == "/api/reports/export":
                params = parse_qs(parsed.query)
                route = params.get("route", [""])[0]
                if not route:
                    raise AppError(400, "VALIDATION_ERROR", "route is required")
                self.require_report_route(user, route)
                if not self.service.report_export_enabled(route):
                    raise AppError(403, "EXPORT_DISABLED", "Excel export is disabled for this report")
                filters = {key: values[0] for key, values in params.items() if key not in {"route", "group_by"}}
                filters["_actor_role"] = user["role"]
                filters["_actor_id"] = user["id"]
                csv_text = self.service.report_engine_v2.export_csv(route, filters=filters, group_by=params.get("group_by", [""])[0] or None)
                self.send_csv_text("report.csv", csv_text)
            elif path == "/api/finance/contract-catalog":
                self.send_json(200, {"ok": True, "data": self.service.finance_contract_catalog(user)})
            elif path == "/api/finance/transfers":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_transfers(user, params.get("q", [""])[0], params.get("status", [""])[0])})
            elif path == "/api/finance/history-move-student":
                store = getattr(self.service, "finance_history_move_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance history move module is unavailable")
                params = parse_qs(parsed.query)
                try:
                    data = store.list(
                        {"q": params.get("q", [""])[0], "status": params.get("status", [""])[0]},
                        role=user["role"], page=int(params.get("page", ["1"])[0]), page_size=int(params.get("page_size", ["10"])[0]),
                    )
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                self.send_json(200, {"ok": True, "data": data})
            elif path == "/api/finance/spends":
                params = parse_qs(parsed.query)
                filters = {
                    key: params.get(key, [""])[0]
                    for key in ("center_id", "category", "q", "from_date", "to_date")
                    if params.get(key, [""])[0]
                }
                filters["page"] = params.get("page", ["1"])[0]
                filters["page_size"] = params.get("page_size", ["10"])[0]
                self.send_json(200, {"ok": True, "data": self.service.finance_spends(user, filters)})
            elif path in ("/api/finance/appointments", "/api/sale/appointments"):
                params = parse_qs(parsed.query)
                filters = {"q": params.get("q", [""])[0], "date_from": params.get("date_from", [""])[0], "date_to": params.get("date_to", [""])[0], "appointment_type": params.get("appointment_type", [""])[0], "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0]}
                self.send_json(200, {"ok": True, "data": self.service.finance_appointments(user, filters)})
            elif path.startswith("/api/finance/appointments/"):
                row = self.service.db.execute("SELECT * FROM finance_appointments WHERE id=?", (int(path.rsplit("/", 1)[1]),)).fetchone()
                if row is None:
                    raise AppError(404, "FINANCE_APPOINTMENT_NOT_FOUND", "finance appointment not found")
                self.send_json(200, {"ok": True, "data": dict(row)})
            elif path.startswith("/api/finance/spends/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_spend(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/assessments":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_assessments(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                    "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0],
                })})
            elif path.startswith("/api/finance/assessments/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_assessment(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/reserves":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_reserves(user, {
                    "q": params.get("q", [""])[0], "mode": params.get("mode", [""])[0],
                    "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0],
                })})
            elif path.startswith("/api/finance/reserves/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_reserve(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/point-rules":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_points(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                    "center_id": params.get("center_id", [""])[0],
                    "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0],
                })})
            elif path.startswith("/api/finance/point-rules/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_point(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/item-categories":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_item_categories(user, {
                    "q": params.get("q", [""])[0],
                })})
            elif path == "/api/finance/items":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_items(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                })})
            elif path.startswith("/api/finance/items/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_item(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/item-exports":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_item_exports(user, {
                    key: params.get(key, [""])[0]
                    for key in ("item_id", "q", "customer_name", "status", "reason", "date_from", "date_to", "date")
                })})
            elif path == "/api/finance/item-inbounds":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_item_inbounds(user, {
                    key: params.get(key, [""])[0]
                    for key in ("item_id", "q", "creator_id", "reason", "date_from", "date_to", "date")
                })})
            elif path == "/api/finance/debit-items":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_debit_items(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", ["Tất cả"])[0],
                    "from_date": params.get("from_date", [""])[0], "to_date": params.get("to_date", [""])[0],
                    "item_name": params.get("item_name", ["Tất cả"])[0],
                    "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0],
                })})
            elif path.startswith("/api/finance/debit-items/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_debit_item(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/wallets":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_wallets(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                    "page": params.get("page", ["1"])[0], "page_size": params.get("page_size", ["10"])[0],
                })})
            elif path.startswith("/api/finance/contracts/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_contract_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/bills":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_bills(
                    user, params.get("q", [""])[0], params.get("confirmation_status", [""])[0],
                    params.get("center", [""])[0], params.get("branch", [""])[0], params.get("employee", [""])[0],
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0], params.get("creator", [""])[0],
                )})
            elif path.startswith("/api/finance/bills/"):
                self.send_json(200, {"ok": True, "data": self.service.finance_bill_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/finance/revenues":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_revenues(
                    user, params.get("q", [""])[0], params.get("status", [""])[0], params.get("center", [""])[0]
                )})
            elif path == "/api/finance/revenue-summary":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.finance_revenue_summary(
                    user,
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0],
                    params.get("center", [""])[0], params.get("branch", [""])[0],
                    params.get("confirmation_status", ["CONFIRMED"])[0],
                )})
            elif path.startswith("/api/finance/revenues/"):
                self.send_json(200, {"ok": True, "data": row_dict(self.service._finance_revenue(user, path.rsplit("/", 1)[1])) or {}})
            elif path == "/api/surveys":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.surveys(user, params.get("q", [""])[0], params.get("status", [""])[0])})
            elif path.startswith("/api/surveys/"):
                if path.endswith("/responses"):
                    self.send_json(200, {"ok": True, "data": self.service.survey_responses(user, path.split("/")[-2])})
                else:
                    self.send_json(200, {"ok": True, "data": self.service.survey_detail(user, path.rsplit("/", 1)[1])})
            elif path in ("/api/call-history", "/api/callcenter/history"):
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.call_history(
                    user, params.get("q", [""])[0], params.get("status", [""])[0], params.get("call_type", [""])[0],
                    params.get("party_role", [""])[0], params.get("staff_name", [""])[0], params.get("date_from", [""])[0], params.get("date_to", [""])[0],
                )})
            elif path == "/api/potential-customers":
                params = parse_qs(parsed.query)
                scope = params.get("scope", [""])[0]
                self.send_json(200, {"ok": True, "data": self.service.potential_customers(
                    user, params.get("q", [""])[0], params.get("status", [""])[0],
                    params.get("sale_owner", [""])[0], params.get("sale_assistant", [""])[0],
                    params.get("source", [""])[0], scope,
                ), "summary": self.service.potential_customer_summary(user, scope)})
            elif path == "/api/care-appointments":
                params = parse_qs(parsed.query)
                self.send_json(200, {"ok": True, "data": self.service.care_appointments(
                    user,
                    params.get("q", [""])[0],
                    params.get("action_type", [""])[0],
                    params.get("sale_owner", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                    params.get("status", [""])[0],
                    params.get("scope", [""])[0],
                )})
            elif path.startswith("/api/potential-customers/") and path.endswith("/followups"):
                self.send_json(200, {"ok": True, "data": self.service.potential_customer_detail(user, path.split("/")[-2])["followups"]})
            elif path.startswith("/api/potential-customers/"):
                self.send_json(200, {"ok": True, "data": self.service.potential_customer_detail(user, path.rsplit("/", 1)[1])})
            elif path == "/api/audit":
                require_role(user, "ADMIN", "STAFF")
                rows = self.service.db.execute("SELECT * FROM audit_events ORDER BY id DESC LIMIT 100").fetchall()
                self.send_json(200, {"ok": True, "data": rows_dict(rows)})
            elif path == "/api/export/courses":
                self.send_csv("courses.csv", self.service.courses(parse_qs(parsed.query).get("q", [""])[0], user))
            elif path == "/api/export/classrooms":
                params = parse_qs(parsed.query)
                self.send_csv("classrooms.csv", self.service.classrooms(
                    user, params.get("q", [""])[0], params.get("status", [""])[0]
                ))
            elif path == "/api/export/session-slots":
                params = parse_qs(parsed.query)
                self.send_csv("session-slots.csv", self.service.session_slots(
                    user, params.get("q", [""])[0], params.get("status", [""])[0]
                ))
            elif path == "/api/export/students":
                params = parse_qs(parsed.query)
                self.send_csv("students.csv", self.service.students(
                    user, params.get("q", [""])[0], params.get("parent", [""])[0],
                    params.get("status", [""])[0], params.get("class_code", [""])[0],
                    params.get("referral_source", [""])[0], params.get("year", [""])[0],
                    params.get("school", [""])[0], params.get("branch_id", [None])[0]
                ))
            elif path == "/api/export/teachers":
                params = parse_qs(parsed.query)
                self.send_csv("teachers.csv", self.service.teachers(
                    user, params.get("q", [""])[0], params.get("nationality", [""])[0], params.get("status", [""])[0], params.get("branch_id", [None])[0]
                ))
            elif path == "/api/export/staff":
                params = parse_qs(parsed.query)
                self.send_csv("staff.csv", self.service.staff(
                    user, params.get("q", [""])[0], params.get("status", [""])[0]
                ))
            elif path == "/api/export/classes":
                params = parse_qs(parsed.query)
                raw_course = params.get("course_id", [None])[0]
                if raw_course in (None, ""):
                    course_id = None
                else:
                    try:
                        course_id = int(raw_course)
                    except (TypeError, ValueError) as exc:
                        raise AppError(400, "VALIDATION_ERROR", "course_id must be numeric") from exc
                    if course_id < 1:
                        raise AppError(400, "VALIDATION_ERROR", "course_id must be positive")
                self.send_csv("classes.csv", self.service.classes(
                    user,
                    params.get("q", [""])[0],
                    params.get("status", [""])[0],
                    course_id,
                    params.get("start_from", [""])[0],
                    params.get("start_to", [""])[0],
                    params.get("manager", [""])[0],
                    params.get("teacher", [""])[0],
                    params.get("branch_id", [None])[0],
                ))
            elif path == "/api/export/class-students":
                params = parse_qs(parsed.query)
                class_id = params.get("class_id", [None])[0]
                if class_id in (None, ""):
                    raise AppError(400, "VALIDATION_ERROR", "class_id is required")
                payload = self.service.class_students(user, class_id, params.get("status", [""])[0])
                self.send_csv("class-students.csv", payload["rows"])
            elif path == "/api/export/timetable":
                params = parse_qs(parsed.query)
                self.send_csv("timetable.csv", self.service.timetable(
                    user,
                    params.get("date", [None])[0],
                    params.get("teacher", [""])[0],
                    params.get("course", [""])[0],
                    params.get("class_code", [""])[0],
                    params.get("room", [""])[0],
                    params.get("time", [""])[0],
                    params.get("status", [""])[0],
                    params.get("classroom_id", [None])[0],
                    params.get("legacy_room", [""])[0],
                ))
            elif path == "/api/export/pending-enrollments":
                params = parse_qs(parsed.query)
                self.send_csv("pending-enrollments.csv", self.service.pending_enrollments(
                    user,
                    params.get("status", [""])[0],
                    params.get("course", [""])[0],
                    params.get("preferred_day", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                ))
            elif path == "/api/export/customer-tests":
                params = parse_qs(parsed.query)
                self.send_csv("customer-tests.csv", self.service.customer_tests(
                    user,
                    params.get("q", [""])[0],
                    params.get("status", [""])[0],
                    params.get("sales_owner", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                ))
            elif path == "/api/export/potential-customers":
                params = parse_qs(parsed.query)
                self.send_csv("potential-customers.csv", self.service.potential_customers(
                    user, params.get("q", [""])[0], params.get("status", [""])[0],
                    params.get("sale_owner", [""])[0], params.get("sale_assistant", [""])[0],
                    params.get("source", [""])[0], params.get("scope", [""])[0],
                ))
            elif path == "/api/export/care-appointments":
                params = parse_qs(parsed.query)
                self.send_csv("care-appointments.csv", self.service.care_appointments(
                    user,
                    params.get("q", [""])[0],
                    params.get("action_type", [""])[0],
                    params.get("sale_owner", [""])[0],
                    params.get("date_from", [""])[0],
                    params.get("date_to", [""])[0],
                    params.get("status", [""])[0],
                    params.get("scope", [""])[0],
                ))
            elif path == "/api/export/finance-bills":
                params = parse_qs(parsed.query)
                self.send_csv("finance-bills.csv", self.service.finance_bills(
                    user, params.get("q", [""])[0], params.get("confirmation_status", [""])[0],
                    params.get("center", [""])[0], params.get("branch", [""])[0], params.get("employee", [""])[0],
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0], params.get("creator", [""])[0],
                ))
            elif path == "/api/export/finance-contracts":
                params = parse_qs(parsed.query)
                self.send_csv("finance-contracts.csv", self.service.finance_contracts(
                    user, params.get("q", [""])[0], params.get("payment_status", [""])[0],
                    params.get("contract_status", [""])[0], params.get("sales_owner", [""])[0],
                    params.get("date_from", [""])[0], params.get("date_to", [""])[0],
                    params.get("expiry_from", [""])[0], params.get("expiry_to", [""])[0],
                    params.get("course_id", [""])[0], params.get("branch", [""])[0],
                    params.get("creator", [""])[0], params.get("discount", [""])[0],
                    params.get("expired_date_status", [""])[0],
                    params.get("status_learning", [""])[0], params.get("discount_id", [""])[0],
                ))
            elif path == "/api/export/finance-transfers":
                params = parse_qs(parsed.query)
                self.send_csv("finance-transfers.csv", self.service.finance_transfers(user, params.get("q", [""])[0], params.get("status", [""])[0]))
            elif path == "/api/export/finance-history-move-student":
                store = getattr(self.service, "finance_history_move_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance history move module is unavailable")
                params = parse_qs(parsed.query)
                try:
                    csv_text = store.export_csv(
                        {"q": params.get("q", [""])[0], "status": params.get("status", [""])[0]},
                        role=user["role"],
                    )
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                self.send_csv_text("finance-history-move-student.csv", csv_text)
            elif path == "/api/export/finance-spends":
                params = parse_qs(parsed.query)
                filters = {
                    key: params.get(key, [""])[0]
                    for key in ("center_id", "category", "q", "from_date", "to_date")
                    if params.get(key, [""])[0]
                }
                self.send_csv("finance-spends.csv", self.service.finance_spend_export(user, filters))
            elif path == "/api/export/finance-assessments":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-assessments.csv", self.service.finance_assessment_export(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                }))
            elif path == "/api/export/finance-reserves":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-reserves.csv", self.service.finance_reserve_export(user, {
                    "q": params.get("q", [""])[0], "mode": params.get("mode", [""])[0],
                }))
            elif path == "/api/export/finance-point-rules":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-point-rules.csv", self.service.finance_point_export(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                    "center_id": params.get("center_id", [""])[0],
                }))
            elif path == "/api/export/finance-items":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-items.csv", self.service.finance_item_export(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                }).lstrip("\ufeff"))
            elif path == "/api/export/finance-debit-items":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-debit-items.csv", self.service.finance_debit_item_export(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", ["Tất cả"])[0],
                    "from_date": params.get("from_date", [""])[0], "to_date": params.get("to_date", [""])[0],
                    "item_name": params.get("item_name", ["Tất cả"])[0],
                }))
            elif path == "/api/export/finance-wallets":
                params = parse_qs(parsed.query)
                self.send_csv_text("finance-wallets.csv", self.service.finance_wallet_export(user, {
                    "q": params.get("q", [""])[0], "status": params.get("status", [""])[0],
                }))
            elif path in ("/api/export/finance-appointments", "/api/export/sale-appointments"):
                params = parse_qs(parsed.query)
                filters = {key: params.get(key, [""])[0] for key in ("q", "date_from", "date_to", "appointment_type") if params.get(key, [""])[0]}
                self.send_csv("finance-appointments.csv", self.service.export_finance_appointments(user, filters))
            elif path == "/api/export/finance-revenues":
                params = parse_qs(parsed.query)
                self.send_csv("finance-revenues.csv", self.service.finance_revenues(
                    user, params.get("q", [""])[0], params.get("status", [""])[0], params.get("center", [""])[0]
                ))
            elif path == "/api/export/surveys":
                params = parse_qs(parsed.query)
                self.send_csv("surveys.csv", self.service.surveys(user, params.get("q", [""])[0], params.get("status", [""])[0]))
            elif path == "/api/export/call-history":
                params = parse_qs(parsed.query)
                self.send_csv("call-history.csv", self.service.call_history(
                    user, params.get("q", [""])[0], params.get("status", [""])[0], params.get("call_type", [""])[0],
                    params.get("party_role", [""])[0], params.get("staff_name", [""])[0], params.get("date_from", [""])[0], params.get("date_to", [""])[0],
                ))
            elif path == "/api/export/report-engine":
                params = parse_qs(parsed.query)
                route = params.get("route", ["/report/training/attendance"])[0]
                self.require_report_route(user, route)
                if not self.service.report_export_enabled(route):
                    raise AppError(403, "EXPORT_DISABLED", "Excel export is disabled for this report")
                report = self.service.report_engine(user, route, params.get("q", [""])[0], params.get("date_from", [""])[0], params.get("date_to", [""])[0], params.get("class_id", [""])[0], params.get("teacher", [""])[0])
                if report["rows"]:
                    self.send_csv("report.csv", report["rows"])
                else:
                    # Preserve the legacy endpoint's CSV metadata contract
                    # without inventing a report record.  The structured v2
                    # endpoint carries the actual ``data_status=NO_DATA``.
                    self.send_csv_text("report.csv", "status\r\n")
            else:
                raise AppError(404, "NOT_FOUND", "route not found")
        except AppError as exc:
            self.error(exc)
        except PermissionError as exc:
            # Domain adapters use PermissionError for role/policy denials.
            # Keep the HTTP contract structured; never let the exception drop
            # the connection or expose a traceback to the client.
            self.error(AppError(403, "FORBIDDEN", str(exc)))
        except KeyError as exc:
            # Report definitions are data-driven. Unknown report routes must
            # become a structured 404, never an uncaught socket hangup.
            self.error(AppError(404, "NOT_FOUND", str(exc)))
        except ValueError as exc:
            self.error(AppError(400, "REQUEST_ERROR", str(exc)))
        except sqlite3.Error:
            self.error(AppError(500, "STORAGE_ERROR", "storage operation failed"))

    def do_POST(self) -> None:
        with self.service.db_lock:
            self._do_POST()

    def _do_POST(self) -> None:
        try:
            parsed = urlparse(self.path)
            path = parsed.path.rstrip("/") or "/"
            payload = self.read_json()
            if path == "/api/auth/login":
                login = clean_text(payload.get("login"), 254)
                password = payload.get("password")
                if not isinstance(password, str) or not login:
                    raise AppError(400, "VALIDATION_ERROR", "login and password are required")
                user = self.service.user_by_login(login)
                if user is not None:
                    if not password_matches(password, user["password_hash"]):
                        raise AppError(401, "INVALID_CREDENTIALS", "invalid login or password")
                    self.service.assert_student_app_access(user)
                    token, csrf, expiry = self.service.create_session(user["id"])
                    self.service.audit(user["id"], "LOGIN", "session", None, {})
                else:
                    parent = self.service.parent_by_login(login)
                    if parent is None or not password_matches(password, parent["password_hash"]):
                        raise AppError(401, "INVALID_CREDENTIALS", "invalid login or password")
                    user = self.service.parent_user(parent["id"])
                    if user is None:
                        raise AppError(401, "INVALID_CREDENTIALS", "invalid login or password")
                    token, csrf, expiry = self.service.create_parent_session(int(parent["id"]))
                    self.service.audit(None, "LOGIN", "parent_session", parent["id"], {"parent_id": int(parent["id"])})
                secure = "; Secure" if cookie_secure_enabled() else ""
                cookie = "center_session={}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}{}".format(token, SESSION_TTL, secure)
                self.send_json(200, {"ok": True, "user": public_user(user), "policy": sanitized_policy(user["role"], staff_permission_groups(user)), "csrf_token": csrf, "expires_at": expiry}, headers={"Set-Cookie": cookie})
                return
            if re.fullmatch(r"/api/public/registration-forms/[0-9]+/submissions", path):
                form_id = path.split("/")[-2]
                self.send_json(201, {"ok": True, "data": self.service.submit_registration_form(form_id, payload)})
                return
            if path == "/api/auth/logout":
                _, session = self.current_user(required=False, enforce_app_access=False)
                if session is not None:
                    self.check_csrf(session)
                self.service.destroy_session(self.cookie_token())
                secure = "; Secure" if cookie_secure_enabled() else ""
                self.send_json(200, {"ok": True}, headers={"Set-Cookie": "center_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0{}".format(secure)})
                return
            user, session = self.current_user()
            self.check_csrf(session)
            user = _effective_teacher_api_user(user, "POST", path)
            if user["role"] == "PARENT":
                raise AppError(403, "FORBIDDEN", "This account is read-only")
            require_staff_finance_api(user, path, write=True)
            require_staff_write_api(user, path)
            if path == "/api/report-export-settings":
                self.send_json(200, {"ok": True, "data": self.service.set_report_export(user, payload)})
                return
            if path == "/api/brand":
                self.send_json(200, {"ok": True, "data": self.service.update_center_brand(user, payload)}, headers={"Cache-Control": "no-store"})
                return
            if path == "/api/branch-manager/records":
                self.send_json(201, {"ok": True, "data": self.service.add_branch_record(user, payload)})
            elif path == "/api/branch-manager/branches":
                self.send_json(201, {"ok": True, "data": self.service.create_branch(user, payload)})
            elif re.fullmatch(r"/api/branch-manager/branches/[^/]+", path):
                branch_id = path.rsplit("/", 1)[1]
                self.send_json(200, {"ok": True, "data": self.service.update_branch(user, branch_id, payload)})
            elif path == "/api/branch-manager/records/bulk":
                self.send_json(200, {"ok": True, "data": self.service.bulk_update_branch_records(user, payload)})
            elif path.startswith("/api/branch-manager/records/"):
                self.send_json(200, {"ok": True, "data": self.service.update_branch_record(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/auth/change-password":
                current = payload.get("current_password")
                new = payload.get("new_password")
                if not isinstance(new, str) or len(new) < 6 or len(new) > 512:
                    raise AppError(400, "VALIDATION_ERROR", "Mật khẩu mới phải từ 6 ký tự")
                if not isinstance(current, str) or not password_matches(current, user["password_hash"]):
                    raise AppError(400, "INVALID_PASSWORD", "Mật khẩu hiện tại không đúng")
                self.service.change_password(user["id"], new)
                self.service.audit(user["id"], "CHANGE_PASSWORD", "user", user["id"], {})
                self.send_json(200, {"ok": True})
            elif path == "/api/profile":
                self.send_json(200, {"ok": True, "data": self.service.update_profile(user, payload)})
            elif path == "/api/center-tool/restore-cancelled":
                if not route_allowed(user["role"], "/center/tool/center/index", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.restore_cancelled_session(user, payload)})
            elif path == "/api/center-tool/change-start-date":
                if not route_allowed(user["role"], "/center/tool/center/index", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.change_class_start_date(user, payload)})
            elif (absence_action := re.fullmatch(r"/api/training/absence/(\d+)/(status|comment)", path)):
                if not route_allowed(user["role"], "/training/absent-v2", staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                record_id, action = absence_action.groups()
                if action == "status":
                    result = self.service.update_training_absence_status(user, record_id, payload)
                else:
                    result = self.service.add_training_absence_comment(user, record_id, payload)
                self.send_json(200, {"ok": True, "data": result})
            elif path == "/api/generated/screens":
                route = clean_text(payload.get("route"), 300)
                if not route.startswith("/"):
                    raise AppError(400, "VALIDATION_ERROR", "route must start with /")
                if not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(201, {"ok": True, "data": self.service.add_generated_record(user, route, payload)})
            elif path.startswith("/api/generated/screens/"):
                parts = path.split("/")
                if len(parts) != 5:
                    raise AppError(404, "NOT_FOUND", "generated screen record not found")
                try:
                    record_id = int(parts[-1])
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
                route = clean_text(payload.get("route"), 300)
                if not route.startswith("/"):
                    raise AppError(400, "VALIDATION_ERROR", "route must start with /")
                if not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                self.send_json(200, {"ok": True, "data": self.service.update_generated_record(user, route, record_id, payload)})
            elif path == "/api/students/preview":
                self.send_json(200, {"ok": True, "data": self.service.preview_student_import(user, payload.get("csv"), payload.get("branch_id"))})
            elif path == "/api/students/import":
                self.send_json(201, {"ok": True, "data": self.service.import_students(user, payload.get("csv"), payload.get("branch_id"))})
            elif path == "/api/students":
                self.send_json(201, {"ok": True, "data": self.service.add_student(user, payload)})
            elif path == "/api/app-registrations":
                self.send_json(201, {"ok": True, "data": self.service.save_app_registration(user, payload)})
            elif re.fullmatch(r"/api/app-registrations/[^/]+/invoice", path):
                self.send_json(201, {"ok": True, "data": self.service.create_app_fee_invoice(user, path.split("/")[-2], payload)})
            elif re.fullmatch(r"/api/app-registrations/[^/]+", path):
                self.send_json(200, {"ok": True, "data": self.service.save_app_registration(user, payload, path.rsplit("/", 1)[1])})
            elif path == "/api/teachers":
                self.send_json(201, {"ok": True, "data": self.service.add_teacher(user, payload)})
            elif re.fullmatch(r"/api/teachers/[^/]+/password", path):
                self.send_json(200, {"ok": True, "data": self.service.reset_teacher_password(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/teachers/"):
                self.send_json(200, {"ok": True, "data": self.service.update_teacher(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/parents":
                self.send_json(201, {"ok": True, "data": self.service.add_parent(user, payload)})
            elif path.startswith("/api/parents/"):
                self.send_json(200, {"ok": True, "data": self.service.update_parent(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/staff":
                self.send_json(201, {"ok": True, "data": self.service.add_staff(user, payload)})
            elif re.fullmatch(r"/api/staff/[^/]+/password", path):
                self.send_json(200, {"ok": True, "data": self.service.reset_staff_password(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/staff/"):
                self.send_json(200, {"ok": True, "data": self.service.update_staff(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/students/"):
                self.send_json(200, {"ok": True, "data": self.service.update_student(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/courses":
                self.send_json(201, {"ok": True, "data": self.service.add_course(user, payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/syllabus/sessions", path):
                self.send_json(200, {"ok": True, "data": self.service.save_course_syllabus_session(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/syllabus/document", path):
                self.send_json(200, {"ok": True, "data": self.service.save_course_syllabus_document(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures/import/preview", path):
                self.send_json(200, {"ok": True, "data": self.service.preview_course_lecture_plan_import(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures/import", path):
                self.send_json(201, {"ok": True, "data": self.service.import_course_lecture_plans(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures", path):
                self.send_json(201, {"ok": True, "data": self.service.save_course_lecture_plan(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/lectures/\d+", path):
                parts = path.split("/")
                self.send_json(200, {"ok": True, "data": self.service.save_course_lecture_plan(user, parts[3], payload, parts[5])})
            elif path == "/api/classrooms":
                self.send_json(201, {"ok": True, "data": self.service.add_classroom(user, payload)})
            elif path.startswith("/api/classrooms/"):
                self.send_json(200, {"ok": True, "data": self.service.update_classroom(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/session-slots":
                self.send_json(201, {"ok": True, "data": self.service.add_session_slot(user, payload)})
            elif path.startswith("/api/session-slots/"):
                self.send_json(200, {"ok": True, "data": self.service.update_session_slot(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/courses/") and path.endswith("/duplicate"):
                course_id = path.split("/")[-2]
                self.send_json(201, {"ok": True, "data": self.service.duplicate_course(user, course_id, payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/skills", path):
                self.send_json(201, {"ok": True, "data": self.service.add_course_skill(user, path.split("/")[-2], payload)})
            elif re.fullmatch(r"/api/courses/[^/]+/assignments", path):
                self.send_json(201, {"ok": True, "data": self.service.add_course_assignment(user, path.split("/")[-2], payload)})
            elif re.fullmatch(r"/api/course-skills/[^/]+", path):
                self.send_json(200, {"ok": True, "data": self.service.update_course_skill(user, path.rsplit("/", 1)[1], payload)})
            elif re.fullmatch(r"/api/course-assignments/[^/]+", path):
                self.send_json(200, {"ok": True, "data": self.service.update_course_assignment(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/courses/"):
                self.send_json(200, {"ok": True, "data": self.service.update_course(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/classes":
                self.send_json(201, {"ok": True, "data": self.service.add_class(user, payload)})
            elif path == "/api/classes/import":
                text = payload.get("csv")
                self.send_json(201, {"ok": True, "data": self.service.import_classes(user, text, payload.get("branch_id"))})
            elif path == "/api/classes/workflow":
                self.send_json(201, {"ok": True, "data": self.service.create_class_workflow(user, payload)})
            elif re.fullmatch(r"/api/classes/[^/]+/schedule", path):
                self.send_json(200, {"ok": True, "data": self.service.update_class_schedule(user, path.split("/")[3], payload)})
            elif re.fullmatch(r"/api/classes/[^/]+/enrollments", path):
                class_id = path.split("/")[3]
                self.send_json(201, {"ok": True, "data": self.service.enroll_student(user, class_id, payload)})
            elif re.fullmatch(r"/api/classes/[^/]+/enrollments/[^/]+", path):
                parts = path.split("/")
                self.send_json(200, {"ok": True, "data": self.service.update_enrollment_status(user, parts[3], parts[5], payload)})
            elif re.fullmatch(r"/api/classes/[^/]+/(close|cancel)", path):
                parts = path.split("/")
                target = "COMPLETED" if parts[4] == "close" else "CANCELLED"
                self.send_json(200, {"ok": True, "data": self.service.transition_class(user, parts[3], target, payload)})
            elif path.startswith("/api/classes/"):
                self.send_json(200, {"ok": True, "data": self.service.update_class(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/attendance/departure":
                self.send_json(200, {"ok": True, "data": self.service.mark_attendance_departure(user, payload)})
            elif path == "/api/attendance":
                self.send_json(200, {"ok": True, "data": self.service.mark_attendance(user, payload)})
            elif path == "/api/timetable":
                self.send_json(201, {"ok": True, "data": self.service.add_timetable(user, payload)})
            elif path.startswith("/api/timetable/") and path.endswith("/reschedule"):
                session_id = path.split("/")[-2]
                self.send_json(201, {"ok": True, "data": self.service.reschedule_timetable(user, session_id, payload)})
            elif path.startswith("/api/timetable/") and path.endswith("/cancel"):
                session_id = path.split("/")[-2]
                self.send_json(200, {"ok": True, "data": self.service.cancel_timetable(user, session_id)})
            elif path.startswith("/api/timetable/"):
                self.send_json(200, {"ok": True, "data": self.service.update_timetable(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/evaluations":
                if "session_id" in payload:
                    self.send_json(200, {"ok": True, "data": self.service.save_evaluation_session(user, payload)})
                else:
                    self.send_json(200, {"ok": True, "data": self.service.upsert_evaluation(user, payload)})
            elif path == "/api/tests":
                self.send_json(201, {"ok": True, "data": self.service.add_test(user, payload)})
            elif path == "/api/test-results":
                self.send_json(200, {"ok": True, "data": self.service.upsert_test_result(user, payload)})
            elif path == "/api/homework/submit":
                self.send_json(200, {"ok": True, "data": self.service.submit_homework(user, payload)})
            elif path == "/api/homework/score":
                self.send_json(200, {"ok": True, "data": self.service.score_homework(user, payload)})
            elif path == "/api/homework/comments":
                self.send_json(201, {"ok": True, "data": self.service.add_homework_comment(user, payload)})
            elif path == "/api/homework":
                self.send_json(201, {"ok": True, "data": self.service.add_homework(user, payload)})
            elif path == "/api/trial-registrations":
                self.send_json(201, {"ok": True, "data": self.service.add_trial_registration(user, payload)})
            elif path == "/api/enrollment-confirmations":
                self.send_json(200, {"ok": True, "data": self.service.set_enrollment_confirmation(user, payload)})
            elif path == "/api/customer-tests":
                self.send_json(201, {"ok": True, "data": self.service.add_customer_test(user, payload)})
            elif path.startswith("/api/customer-tests/"):
                self.send_json(200, {"ok": True, "data": self.service.update_customer_test(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/pending-enrollments":
                self.send_json(201, {"ok": True, "data": self.service.add_pending_enrollment(user, payload)})
            elif path.startswith("/api/pending-enrollments/") and path.endswith("/cancel"):
                self.service.cancel_pending_enrollment(user, path.split("/")[-2])
                self.send_json(200, {"ok": True, "data": {"status": "CANCELLED"}})
            elif path.startswith("/api/pending-enrollments/"):
                self.send_json(200, {"ok": True, "data": self.service.update_pending_enrollment(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/contracts":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_contract(user, payload)})
            elif path == "/api/finance/contract/upload/preview":
                store = getattr(self.service, "finance_contract_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance contract module is unavailable")
                try:
                    data = store.preview(payload.get("csv"), role=user["role"])
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                self.send_json(200, {"ok": True, "data": data})
            elif path == "/api/finance/contract/upload/commit":
                store = getattr(self.service, "finance_contract_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance contract module is unavailable")
                try:
                    data = store.commit_upload(
                        payload.get("csv"),
                        role=user["role"],
                        actor=user["full_name"],
                    )
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                self.send_json(201, {"ok": True, "data": data})
            elif path == "/api/finance/transfers":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_transfer(user, payload)})
            elif path == "/api/finance/history-move-student":
                store = getattr(self.service, "finance_history_move_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance history move module is unavailable")
                try:
                    self.send_json(201, {"ok": True, "data": store.create(
                        payload, role=user["role"], actor=user["full_name"]
                    )})
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
            elif path.startswith("/api/finance/history-move-student/"):
                store = getattr(self.service, "finance_history_move_store", None)
                if store is None:
                    raise AppError(503, "MODULE_UNAVAILABLE", "finance history move module is unavailable")
                try:
                    move_id = int(path.rsplit("/", 1)[1])
                except (TypeError, ValueError) as exc:
                    raise AppError(400, "VALIDATION_ERROR", "record id must be numeric") from exc
                try:
                    self.send_json(200, {"ok": True, "data": store.update(
                        move_id, payload, role=user["role"], actor=user["full_name"]
                    )})
                except PermissionError as exc:
                    raise AppError(403, "FORBIDDEN", str(exc)) from exc
                except ValueError as exc:
                    raise AppError(400, "VALIDATION_ERROR", str(exc)) from exc
                except KeyError as exc:
                    raise AppError(404, "HISTORY_MOVE_NOT_FOUND", str(exc)) from exc
            elif path == "/api/finance/spends":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_spend(user, payload)})
            elif path.startswith("/api/finance/spends/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_spend(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/assessments":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_assessment(user, payload)})
            elif path.startswith("/api/finance/assessments/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_assessment(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/reserves":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_reserve(user, payload)})
            elif path.startswith("/api/finance/reserves/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_reserve(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/point-rules":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_point(user, payload)})
            elif path.startswith("/api/finance/point-rules/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_point(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/item-categories":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_item_category(user, payload)})
            elif path.startswith("/api/finance/item-categories/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_item_category(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/items":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_item(user, payload)})
            elif path.startswith("/api/finance/items/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_item(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/item-exports":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_item_export(user, payload)})
            elif path == "/api/finance/item-inbounds":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_item_inbound(user, payload)})
            elif re.fullmatch(r"/api/finance/item-inbounds/\d+", path):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_item_inbound(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/debit-items":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_debit_item(user, payload)})
            elif path.startswith("/api/finance/debit-items/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_debit_item(user, path.rsplit("/", 1)[1], payload)})
            elif path in ("/api/finance/appointments", "/api/sale/appointments"):
                self.send_json(201, {"ok": True, "data": self.service.add_finance_appointment(user, payload)})
            elif path.startswith("/api/finance/appointments/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_appointment(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/finance/contracts/") and path.endswith("/refund"):
                self.send_json(201, {"ok": True, "data": self.service.add_finance_contract_refund(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/finance/contracts/") and path.endswith("/add-class"):
                self.send_json(201, {"ok": True, "data": self.service.add_finance_contract_class(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/finance/contracts/") and path.endswith("/request-payment"):
                self.send_json(200, {"ok": True, "data": self.service.request_finance_contract_payment(user, path.split("/")[-2])})
            elif path.startswith("/api/finance/contracts/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_contract(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/bills":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_bill(user, payload)})
            elif path.startswith("/api/finance/bills/") and path.endswith("/confirm"):
                self.send_json(200, {"ok": True, "data": self.service.confirm_finance_bill(user, path.split("/")[-2])})
            elif path.startswith("/api/finance/bills/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_bill(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/finance/revenues":
                self.send_json(201, {"ok": True, "data": self.service.add_finance_revenue(user, payload)})
            elif path.startswith("/api/finance/revenues/"):
                self.send_json(200, {"ok": True, "data": self.service.update_finance_revenue(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/surveys":
                self.send_json(201, {"ok": True, "data": self.service.add_survey(user, payload)})
            elif path.startswith("/api/surveys/") and path.endswith("/pages"):
                self.send_json(201, {"ok": True, "data": self.service.add_survey_page(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/surveys/") and path.endswith("/responses"):
                self.send_json(201, {"ok": True, "data": self.service.add_survey_response(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/survey-pages/") and path.endswith("/questions"):
                self.send_json(201, {"ok": True, "data": self.service.add_survey_question(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/survey-pages/"):
                self.send_json(200, {"ok": True, "data": self.service.update_survey_page(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/survey-questions/"):
                self.send_json(200, {"ok": True, "data": self.service.update_survey_question(user, path.rsplit("/", 1)[1], payload)})
            elif path.startswith("/api/surveys/"):
                self.send_json(200, {"ok": True, "data": self.service.update_survey(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/call-history":
                self.send_json(201, {"ok": True, "data": self.service.add_call_record(user, payload)})
            elif path.startswith("/api/call-history/"):
                self.send_json(200, {"ok": True, "data": self.service.update_call_record(user, path.rsplit("/", 1)[1], payload)})
            elif path == "/api/potential-customers/bulk-transfer":
                self.send_json(200, {"ok": True, "data": self.service.bulk_transfer_potential_customers(user, payload)})
            elif path == "/api/potential-customers":
                self.send_json(201, {"ok": True, "data": self.service.add_potential_customer(user, payload)})
            elif path.startswith("/api/potential-customers/") and path.endswith("/followups"):
                self.send_json(201, {"ok": True, "data": self.service.add_potential_followup(user, path.split("/")[-2], payload)})
            elif path.startswith("/api/potential-customers/"):
                self.send_json(200, {"ok": True, "data": self.service.update_potential_customer(user, path.rsplit("/", 1)[1], payload)})
            else:
                raise AppError(404, "NOT_FOUND", "route not found")
        except AppError as exc:
            self.error(exc)
        except PermissionError as exc:
            # CRM/Sale adapters may reject role or read-only writes after the
            # route has been resolved. Return a stable JSON 403 response.
            self.error(AppError(403, "FORBIDDEN", str(exc)))
        except KeyError as exc:
            self.error(AppError(404, "NOT_FOUND", str(exc)))
        except ValueError as exc:
            self.error(AppError(400, "REQUEST_ERROR", str(exc)))
        except sqlite3.Error:
            self.service.db.rollback()
            self.error(AppError(500, "STORAGE_ERROR", "storage operation failed"))

    def do_DELETE(self) -> None:
        with self.service.db_lock:
            try:
                parsed = urlparse(self.path)
                path = parsed.path.rstrip("/") or "/"
                user, session = self.current_user()
                self.check_csrf(session)
                require_staff_finance_api(user, path, write=True)
                require_staff_write_api(user, path)
                if re.fullmatch(r"/api/app-registrations/[^/]+", path):
                    params = parse_qs(parsed.query)
                    self.send_json(200, {"ok": True, "data": self.service.delete_app_registration(user, path.rsplit("/", 1)[1], params.get("version", [None])[0])})
                    return
                if path.startswith("/api/potential-customers/"):
                    parts = path.split("/")
                    if len(parts) != 4 or not parts[-1]:
                        raise AppError(404, "NOT_FOUND", "potential customer not found")
                    self.send_json(200, {"ok": True, "data": self.service.delete_potential_customer(user, parts[-1])})
                    return
                if path.startswith("/api/session-slots/"):
                    parts = path.split("/")
                    if len(parts) != 4 or not parts[-1]:
                        raise AppError(404, "NOT_FOUND", "session slot not found")
                    self.send_json(200, {"ok": True, "data": self.service.delete_session_slot(user, parts[-1])})
                    return
                if path.startswith("/api/classrooms/"):
                    parts = path.split("/")
                    if len(parts) != 4 or not parts[-1]:
                        raise AppError(404, "NOT_FOUND", "classroom not found")
                    self.send_json(200, {"ok": True, "data": self.service.delete_classroom(user, parts[-1])})
                    return
                if re.fullmatch(r"/api/course-skills/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_course_skill(user, path.rsplit("/", 1)[1])})
                    return
                if re.fullmatch(r"/api/course-assignments/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_course_assignment(user, path.rsplit("/", 1)[1])})
                    return
                if re.fullmatch(r"/api/courses/[^/]+/syllabus/sessions/[^/]+", path):
                    parts = path.split("/")
                    self.send_json(200, {"ok": True, "data": self.service.delete_course_syllabus_session(user, parts[3], parts[6])})
                    return
                if re.fullmatch(r"/api/courses/[^/]+/lectures/\d+", path):
                    parts = path.split("/")
                    self.send_json(200, {"ok": True, "data": self.service.delete_course_lecture_plan(user, parts[3], parts[5])})
                    return
                if re.fullmatch(r"/api/courses/[^/]+/syllabus/document", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_course_syllabus_document(user, path.split("/")[3])})
                    return
                if re.fullmatch(r"/api/courses/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_course(user, path.rsplit("/", 1)[1])})
                    return
                if re.fullmatch(r"/api/customer-tests/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_customer_test(user, path.rsplit("/", 1)[1])})
                    return
                params = parse_qs(parsed.query)
                if re.fullmatch(r"/api/pending-enrollments/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_pending_enrollment(
                        user, path.rsplit("/", 1)[1], params.get("updated_at", [""])[0],
                    )})
                    return
                if re.fullmatch(r"/api/finance/spends/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_finance_spend(
                        user, path.rsplit("/", 1)[1], params.get("updated_at", [""])[0],
                    )})
                    return
                if re.fullmatch(r"/api/finance/reserves/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_finance_reserve(
                        user, path.rsplit("/", 1)[1], params.get("updated_at", [""])[0],
                    )})
                    return
                if re.fullmatch(r"/api/finance/item-categories/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_finance_item_category(
                        user, path.rsplit("/", 1)[1],
                    )})
                    return
                if re.fullmatch(r"/api/finance/item-inbounds/\d+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_finance_item_inbound(
                        user, path.rsplit("/", 1)[1],
                    )})
                    return
                if path.startswith("/api/branch-manager/records/"):
                    parts = path.split("/")
                    if len(parts) != 5 or not parts[-1]:
                        raise AppError(404, "NOT_FOUND", "branch record not found")
                    self.send_json(200, {"ok": True, "data": self.service.delete_branch_record(user, parts[-1])})
                    return
                if re.fullmatch(r"/api/branch-manager/branches/[^/]+", path):
                    self.send_json(200, {"ok": True, "data": self.service.delete_branch(user, path.rsplit("/", 1)[1])})
                    return
                if not path.startswith("/api/generated/screens/"):
                    raise AppError(404, "NOT_FOUND", "route not found")
                parts = path.split("/")
                if len(parts) != 5:
                    raise AppError(404, "NOT_FOUND", "generated screen record not found")
                route = parse_qs(parsed.query).get("route", [""])[0]
                if not route:
                    raise AppError(400, "VALIDATION_ERROR", "route query is required")
                if not route_allowed(user["role"], route, staff_permission_groups(user)):
                    raise AppError(403, "FORBIDDEN", "route is not available")
                params = parse_qs(parsed.query)
                expected_version = params.get("version", [None])[0]
                expected_updated_at = params.get("updated_at", [None])[0]
                self.send_json(200, {"ok": True, "data": self.service.delete_generated_record(
                    user, route, parts[-1], expected_version=expected_version,
                    expected_updated_at=expected_updated_at,
                )})
            except AppError as exc:
                self.error(exc)
            except PermissionError as exc:
                self.error(AppError(403, "FORBIDDEN", str(exc)))
            except KeyError as exc:
                self.error(AppError(404, "NOT_FOUND", str(exc)))
            except RuntimeError as exc:
                if str(exc) == "CONCURRENCY_TOKEN_REQUIRED":
                    self.error(AppError(
                        428,
                        "CONCURRENCY_TOKEN_REQUIRED",
                        "Xóa bản ghi phải gửi version hoặc updated_at. Hãy tải lại rồi thử lại.",
                        {"retry": "reload"},
                    ))
                elif str(exc) == "CONFLICT":
                    self.error(AppError(
                        409,
                        "CONFLICT",
                        "Bản ghi đã được thay đổi. Hãy tải lại rồi thử lại.",
                        {"retry": "reload"},
                    ))
                else:
                    self.error(AppError(500, "STORAGE_ERROR", "storage operation failed"))
            except sqlite3.Error:
                self.error(AppError(500, "STORAGE_ERROR", "storage operation failed"))

    def serve_static(self, name: str) -> None:
        candidate = (STATIC_DIR / name).resolve()
        if STATIC_DIR.resolve() not in candidate.parents and candidate != STATIC_DIR.resolve():
            raise AppError(404, "NOT_FOUND", "asset not found")
        if not candidate.is_file():
            raise AppError(404, "NOT_FOUND", "asset not found")
        body = candidate.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(str(candidate))[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_security_headers()
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            return


class CenterEduHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address: Tuple[str, int], service: CenterEduService):
        super().__init__(address, RequestHandler)
        self.service = service


def create_server(
    db_path: Optional[Path] = None,
    host: str = "127.0.0.1",
    port: int = 8000,
    *,
    production: Optional[bool] = None,
    production_interactive: bool = False,
    production_tenant_name: Optional[str] = None,
    production_initial_branch_code: Optional[str] = None,
    production_initial_branch_name: Optional[str] = None,
) -> CenterEduHTTPServer:
    service = CenterEduService(
        db_path or Path(os.environ.get("CENTER_EDU_DB", str(DEFAULT_DB))),
        production=production,
        production_interactive=production_interactive,
        production_tenant_name=production_tenant_name,
        production_initial_branch_code=production_initial_branch_code,
        production_initial_branch_name=production_initial_branch_name,
    )
    return CenterEduHTTPServer((host, port), service)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Center EDU rebuild")
    parser.add_argument("--host", default=os.environ.get("CENTER_EDU_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("CENTER_EDU_PORT", "8000")))
    parser.add_argument("--db", type=Path, default=Path(os.environ.get("CENTER_EDU_DB", str(DEFAULT_DB))))
    parser.add_argument(
        "--production-bootstrap",
        action="store_true",
        help="enable admin-only bootstrap; password comes from env/file or one-time prompt",
    )
    args = parser.parse_args()
    server = create_server(
        args.db,
        args.host,
        args.port,
        production=True if args.production_bootstrap else None,
        production_interactive=args.production_bootstrap,
    )
    print("Center EDU listening on http://{}:{} (db={})".format(args.host, args.port, args.db), flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.shutdown()
        server.service.close()


if __name__ == "__main__":
    main()
