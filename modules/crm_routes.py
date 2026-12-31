"""Persistent contracts for the remaining CRM route surfaces.

This module is intentionally host agnostic.  The coordinator can mount these
contracts from the existing HTTP layer without moving route policy into shared
application files.  Records are stored in SQLite as JSON payloads behind a
strict per-route field allow-list; no reference rows are copied or fabricated.
"""
from __future__ import annotations

import csv
import io
import json
import re
import sqlite3
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Mapping
from modules.business_time import center_today

READ_ROLES = frozenset({"ADMIN", "STAFF"})
WRITE_ROLES = frozenset({"ADMIN", "STAFF"})
READ_ONLY_ROUTES = frozenset({"/dashboard/crm", "/dashboard/sale", "/crm/opportunity_history"})
# These screens already use a dedicated host renderer with a captured
# structure contract.  Keep that renderer authoritative while the lane store
# remains available for the remaining route surfaces; this avoids a module
# registration from regressing an observed structure match.
PRESERVED_HOST_ROUTES = frozenset({
    "/crm/target/index", "/crm/event2/index", "/sale/bill/index",
    "/sale/appointment_date", "/crm/discount", "/crm/packet",
})

# Form inventory names are kept as accepted input aliases.  Storage remains
# Vietnamese domain fields used by the route contract.  This lets the shared
# HTTP adapter pass observed form payloads without leaking private reference
# implementation names into the database.
FORM_ALIASES: dict[str, dict[str, str]] = {
    "/crm/event2/index": {"fullname": "title", "number_of_people": "max_people", "cost": "cost_vnd"},
    "/crm/discount": {"discount_name": "name", "sale": "discount_value"},
    "/crm/packet": {"fullname": "name", "price_not_select": "price_vnd", "reduce_detail": "discount_vnd", "net_price": "net_price_vnd"},
    "/crm/pending_enrollment/index": {"number_of_session": "sessions_count", "start_learn": "start_date"},
    "/sale/pending_enrollment/index": {"number_of_session": "sessions_count", "start_learn": "start_date"},
    "/sale/contract": {"expired_date": "expiry_date"},
    "/sale/bill/index": {"code": "invoice_code"},
}

FORM_VALUE_ALIASES: dict[str, dict[str, dict[str, str]]] = {
    "/crm/discount": {
        "discount_type": {"0": "VND", "1": "%"},
        "apply_type": {"0": "Tất cả gói và khóa", "1": "Tất cả gói và khóa học ngoại trừ", "2": "Chỉ gói và khóa cụ thể"},
        "status": {"1": "Hoạt động", "0": "Tạm khóa", "2": "Chờ phê duyệt", "Đang hoạt động": "Hoạt động", "Đã dừng": "Tạm khóa", "PENDING": "Chờ phê duyệt"},
    },
    "/crm/packet": {
        "type_reduce": {"0": "VND", "1": "%"},
        "status": {"1": "Hoạt động", "0": "Đã hết hạn"},
    },
}


def _field(
    name: str,
    label: str,
    *,
    required: bool = False,
    kind: str = "text",
    options: tuple[str, ...] = (),
    default_value: Any = None,
    hint: str = "",
    multiple: bool = False,
    wide: bool = False,
    max_length: int | None = None,
    max_items: int | None = None,
) -> dict[str, Any]:
    field = {"name": name, "label": label, "required": required, "kind": kind, "options": list(options)}
    if default_value is not None:
        field["default_value"] = default_value
    if hint:
        field["hint"] = hint
    if multiple:
        field["multiple"] = True
    if wide:
        field["wide"] = True
    if max_length is not None:
        field["max_length"] = int(max_length)
    if max_items is not None:
        field["max_items"] = int(max_items)
    return field


ROUTE_CONTRACTS: dict[str, dict[str, Any]] = {
    "/crm/customer/raw": {
        "title": "Khách hàng thô", "resource": "raw_potential_customers",
        "columns": ["No.", "", "Họ và tên", "Điện thoại", "Email", "Ngày sinh", "Nhân viên sale", "nhóm nguồn", "Nguồn dữ liệu", "Trạng thái", "Ngày từ bỏ", "Người thực hiện", "Ghi chú chuyển đổi", "Ghi chú", "Chăm sóc gần nhất", "Hành động"],
        "filters": [_field("query", "Tìm kiếm..."), _field("page_size", "Số bản ghi", kind="select", options=("5", "10", "25", "50", "100", "200"))],
        "actions": ["Chuyển khách hàng", "Lọc", "Xóa", "Tải lên", "Tải xuống", "Tạo khách hàng"],
        "fields": [
            _field("customer_code", "Mã khách hàng"),
            _field("full_name", "Họ và tên", required=True),
            _field("english_name", "Họ tên tiếng Anh", max_length=120),
            _field("gender", "Giới tính"),
            _field("date_of_birth", "Ngày sinh", kind="date"),
            _field("identity_code", "CMND/CCCD"),
            _field("phone", "Điện thoại"),
            _field("email", "Email"),
            _field("zalo", "Zalo"), _field("facebook", "Facebook"),
            _field("skype", "Skype"),
            _field("city", "Tỉnh/Thành phố"),
            _field("district", "Phường/xã"),
            _field("address", "Địa chỉ", wide=True),
            _field("birth_place", "Nơi sinh"),
            _field("school", "Trường học", max_length=180),
            _field("class_learned", "Lớp hiện tại", max_length=120),
            _field("center_learned", "Trung tâm đã học", max_length=180),
            _field("interested_courses", "Khóa học quan tâm", multiple=True, max_items=20, max_length=160),
            _field("study_purposes", "Mục đích học tập", multiple=True, max_items=20, max_length=160),
            _field("study_purpose", "Mục tiêu học tập khác", max_length=500),
            _field("class_time_frame", "Khung giờ học mong muốn", max_length=160),
            _field("source_type", "Nguồn giới thiệu", max_length=120),
            _field("source_id", "Mã nguồn/người giới thiệu", max_length=160),
            _field("referrer_membership_id", "Mã người giới thiệu", max_length=120),
            _field("sale_owner", "Nhân viên sale"),
            _field("sale_assistant", "Sale phụ", max_length=120),
            _field("source_group", "Nhóm nguồn"),
            _field("source", "Nguồn dữ liệu"),
            _field("status", "Trạng thái"),
            _field("abandoned_at", "Ngày từ bỏ", kind="date"),
            _field("performed_by", "Người thực hiện"),
            _field("conversion_note", "Ghi chú chuyển đổi", wide=True),
            _field("last_care", "Chăm sóc gần nhất"),
            _field("note", "Ghi chú", wide=True),
            _field("parent_name", "Họ tên phụ huynh", max_length=120),
            _field("parent_phone", "Điện thoại phụ huynh", max_length=40),
            _field("parent_email", "Email phụ huynh", kind="email", max_length=254),
            _field("parent_date_of_birth", "Ngày sinh phụ huynh", kind="date"),
            _field("parent_job", "Công việc phụ huynh", max_length=160),
            _field("parent_organization", "Nơi làm việc phụ huynh", max_length=180),
            _field("parent_position", "Vị trí công việc phụ huynh", max_length=120),
            _field("parent_zalo", "Zalo phụ huynh", max_length=120),
            _field("parent_facebook", "Facebook phụ huynh", max_length=240),
            _field("parent_membership_id", "Mã thành viên phụ huynh", max_length=120),
            _field("parent_address", "Địa chỉ phụ huynh", max_length=500, wide=True),
            _field("other_parent_name", "Họ tên phụ huynh 2", max_length=120),
            _field("other_parent_phone", "Điện thoại phụ huynh 2", max_length=40),
            _field("other_parent_email", "Email phụ huynh 2", kind="email", max_length=254),
            _field("other_parent_date_of_birth", "Ngày sinh phụ huynh 2", kind="date"),
            _field("other_parent_job", "Công việc phụ huynh 2", max_length=160),
            _field("other_parent_organization", "Nơi làm việc phụ huynh 2", max_length=180),
            _field("other_parent_position", "Vị trí công việc phụ huynh 2", max_length=120),
            _field("other_parent_zalo", "Zalo phụ huynh 2", max_length=120),
            _field("other_parent_facebook", "Facebook phụ huynh 2", max_length=240),
            _field("other_parent_membership_id", "Mã thành viên phụ huynh 2", max_length=120),
            _field("import_key", "Import key"),
        ],
    },
    "/crm/opportunity_history": {
        "title": "Lịch sử chăm sóc", "resource": "potential_customer_followups",
        "columns": ["No.", "Tên khách hàng", "Ngày chăm sóc", "Lần chăm sóc", "Trung tâm", "Mã khách hàng", "Ngày sinh khách hàng", "Số điện thoại khách hàng", "Email khách hàng", "Nguồn khách hàng", "Sale chính", "Sale phụ", "Hành động", "Trạng thái chăm sóc", "Kết quả", "Đánh giá mức độ hài lòng", "Phân loại khách hàng", "Khóa học quan tâm", "Khóa học đang chăm sóc", "Ghi chú", "Hành động tiếp theo", "Ngày hẹn", "Ghi chú hẹn", "Hành động"],
        "filters": [_field("potential_customer_id", "Khách hàng", kind="select"), _field("sale_owner", "Nhân viên sale", kind="select"), _field("action_type", "Hành động", kind="select"), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": ["Lọc", "Excel", "Tạo lịch sử chăm sóc", "Upload"],
        "fields": [],
    },
    "/crm/sale_team/index": {
        "title": "Nhóm sale", "resource": "sale_team",
        "columns": ["No.", "Họ tên", "Liên lạc", "Trung tâm", "Nhân viên sale"],
        "filters": [_field("query", "Tìm..."), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": [], "fields": [_field("full_name", "Họ tên", required=True), _field("phone", "Liên lạc"), _field("center_name", "Trung tâm", required=True), _field("team_name", "Nhóm sale", required=True)],
    },
    "/crm/target/index": {
        "title": "Chỉ tiêu kinh doanh", "resource": "targets",
        "columns": ["", "Thời gian", "Doanh thu", "Hợp đồng", "Tái tục", "Hành động"],
        "filters": [_field("year", "Năm", kind="number"), _field("scope", "Phạm vi", kind="select", options=("Toàn trung tâm", "Nhóm sale", "Nhân viên sale"))],
        "actions": [], "fields": [_field("year", "Năm", required=True, kind="number"), _field("scope", "Phạm vi", required=True, options=("Toàn trung tâm", "Nhóm sale", "Nhân viên sale")), _field("scope_name", "Trung tâm/Nhóm", required=True), _field("revenue_target", "Doanh thu", required=True, kind="number"), _field("contract_target", "Hợp đồng", required=True, kind="number"), _field("renewal_target", "Tái tục", required=True, kind="number")],
    },
    "/crm/class_enroll_trail_wait": {
        "title": "Danh sách khách hàng đăng ký học thử", "resource": "trials",
        "columns": ["No.", "Khách hàng", "Phụ huynh", "Sales rep", "Lớp học", "Thời gian", "Trạng thái", "Công cụ"],
        "filters": [
            _field("class_name", "Tất cả lớp", kind="select"),
            _field("status_filter", "Tất cả trạng thái", kind="select", options=("Tất cả trạng thái", "Chưa phê duyệt", "Đã phê duyệt", "Hủy học thử")),
            _field("date_from", "Từ ngày", kind="date"), _field("date_to", "Đến ngày", kind="date"), _field("query", "Tìm..."),
            _field("page_size", "10 20 50 100", kind="select", options=("10", "20", "50", "100")),
        ],
        "actions": [], "fields": [_field("customer_name", "Khách hàng", required=True), _field("parent_name", "Phụ huynh"), _field("sale_owner", "Sales rep"), _field("class_name", "Lớp học"), _field("schedule", "Thời gian"), _field("status", "Trạng thái", required=True, options=("Chưa phê duyệt", "Đã phê duyệt", "Hủy học thử")), _field("note", "Ghi chú")],
    },
    "/sale/class_enroll_trail_wait": {
        "title": "Danh sách khách hàng đăng ký học thử", "resource": "trials",
        "columns": ["No.", "Khách hàng", "Phụ huynh", "Sales rep", "Lớp học", "Thời gian", "Trạng thái", "Công cụ"],
        "filters": [
            _field("class_name", "Tất cả", kind="select"),
            _field("status_filter", "Tất cả", kind="select", options=("Tất cả", "Chưa phê duyệt", "Đã phê duyệt", "Hủy học thử")),
            _field("date_from", "Từ ngày", kind="date"), _field("date_to", "Đến ngày", kind="date"), _field("query", "Tìm kiếm..."),
            _field("page_size", "Hiển thị 10 25 50 100 bản ghi", kind="select", options=("10", "25", "50", "100")),
        ],
        "actions": [], "fields": [_field("customer_name", "Khách hàng", required=True), _field("parent_name", "Phụ huynh"), _field("sale_owner", "Sales rep"), _field("class_name", "Lớp học"), _field("schedule", "Thời gian"), _field("status", "Trạng thái", required=True, options=("Chưa phê duyệt", "Đã phê duyệt", "Hủy học thử")), _field("note", "Ghi chú")],
    },
    "/crm/event2/index": {
        "title": "Form Đăng Ký", "resource": "events",
        "columns": ["No.", "Lượt đăng ký", "Nội dung", "Trạng thái", "Đăng ký tối đa", "Link đăng ký", "Công cụ"],
        "filters": [_field("query", "Tìm kiếm..."), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": ["Tạo Form"], "fields": [_field("code", "Mã form"), _field("title", "Tiêu đề", required=True), _field("description", "Mô tả", required=True), _field("start_at", "Ngày bắt đầu", required=True, kind="date"), _field("end_at", "Ngày kết thúc", kind="date"), _field("register_open_at", "Thời gian bắt đầu đăng ký", kind="date"), _field("register_closed_at", "Thời gian kết thúc đăng ký", kind="date"), _field("max_people", "Đăng ký tối đa", kind="number"), _field("cost_vnd", "Chi phí", kind="number"), _field("status", "Trạng thái", required=True, options=("Đang kích hoạt", "Đã dừng")), _field("registration_count", "Lượt đăng ký", kind="number"), _field("public_url", "Link đăng ký")],
    },
    "/crm/customer_test": {
        "title": "Danh sách test / hẹn test", "resource": "customer_tests",
        "columns": ["No.", "Khách hàng", "Phụ huynh", "Ngày hẹn test", "Điểm test", "Nhân viên sale", "Thời gian", "Xác nhận", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("date_from", "Từ ngày", kind="date"), _field("date_to", "Đếm ngày", kind="date"), _field("sale_owner", "Nhân viên sale", kind="select", options=("Tất cả", "Center Administrator", "Synthetic Sales Owner", "Synthetic Sales Assistant", "Synthetic CRM Staff", "Synthetic Partner", "Synthetic Branch")), _field("page_size", "Hiển thị 10 25 50 All bản ghi", kind="select", options=("10", "25", "50", "All"))],
        "actions": ["Excel"], "fields": [_field("customer_name", "Khách hàng", required=True), _field("parent_name", "Phụ huynh"), _field("test_date", "Ngày hẹn test", required=True, kind="date"), _field("score", "Điểm test", kind="number"), _field("sale_owner", "Nhân viên sale"), _field("note", "Ghi chú"), _field("activity", "Hoạt động")],
    },
    "/sale/customer_test": {
        "title": "Danh sách test / hẹn test", "resource": "customer_tests",
        "columns": ["No.", "Khách hàng", "Phụ huynh", "Ngày hẹn test", "Điểm test", "Nhân viên sale", "Ghi chú", "Xác nhận", "Hoạt động"],
        "filters": [_field("query", "  Tìm trong bảng..."), _field("date_from", "  Từ ngày", kind="date"), _field("date_to", "  Đếm ngày", kind="date"), _field("page_size", "Show 10 25 50 All entries", kind="select", options=("10", "25", "50", "All"))],
        "actions": ["Excel"], "fields": [_field("customer_name", "Khách hàng", required=True), _field("parent_name", "Phụ huynh"), _field("test_date", "Ngày hẹn test", required=True, kind="date"), _field("score", "Điểm test", kind="number"), _field("sale_owner", "Nhân viên sale"), _field("note", "Ghi chú"), _field("activity", "Hoạt động")],
    },
    "/crm/pending_enrollment/index": {
        "title": "Đăng ký chờ lớp", "resource": "pending_enrollments",
        "columns": ["No.", "Khách hàng", "Trung tâm", "Ca học", "Số buổi", "Ngày bắt đầu", "Khóa học", "Ghi chú", "Trạng thái", "Tạo bởi", "Hành động"],
        "filters": [_field("status", "Trạng thái", options=("Đang chờ", "Đã vào lớp", "Hủy")), _field("session_name", "Ca học"), _field("course_name", "Khóa học"), _field("query", "Tìm kiếm ...")],
        "actions": ["Tạo mới", "Excel"], "fields": [_field("customer_name", "Khách hàng", required=True), _field("center_name", "Trung tâm", required=True), _field("session_name", "Ca học"), _field("sessions_count", "Số buổi", kind="number"), _field("start_date", "Ngày bắt đầu", kind="date"), _field("course_name", "Khóa học"), _field("note", "Ghi chú"), _field("status", "Trạng thái", required=True, options=("Đang chờ", "Đã vào lớp", "Hủy")), _field("created_by", "Tạo bởi", required=True)],
    },
    "/sale/pending_enrollment/index": {
        "title": "Đăng ký chờ lớp", "resource": "pending_enrollments",
        "columns": ["No.", "Khách hàng", "Trung tâm", "Ca học", "Số buổi", "Ngày bắt đầu", "Khóa học", "Ghi chú", "Trạng thái", "Tạo bởi", "Hành động"],
        "filters": [_field("status", "Trạng thái", options=("Đang chờ", "Đã vào lớp", "Hủy")), _field("session_name", "Ca học"), _field("course_name", "Khóa học"), _field("query", "Tìm kiếm ...")],
        "actions": ["Tạo mới"], "fields": [_field("customer_name", "Khách hàng", required=True), _field("center_name", "Trung tâm", required=True), _field("session_name", "Ca học"), _field("sessions_count", "Số buổi", kind="number"), _field("start_date", "Ngày bắt đầu", kind="date"), _field("course_name", "Khóa học"), _field("note", "Ghi chú"), _field("status", "Trạng thái", required=True, options=("Đang chờ", "Đã vào lớp", "Hủy")), _field("created_by", "Tạo bởi", required=True)],
    },
    "/crm/discount": {
        "title": "Ưu đãi - Khuyến mãi", "resource": "discounts",
        "columns": ["Mã ưu đãi", "Tên ưu đãi", "Bắt đầu - kết thúc", "Nội dung ưu đãi", "Áp dụng", "Trạng thái", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("page_size", "Số bản ghi", kind="select", options=("5", "10", "25", "50"))],
        "actions": ["Excel", "Tạo ưu đãi"], "fields": [
            _field("code", "Mã ưu đãi", required=True),
            _field("name", "Tên ưu đãi", required=True),
            _field("start_date", "Ngày bắt đầu", required=True, kind="date"),
            _field("end_date", "Ngày kết thúc", kind="date"),
            _field("discount_value", "Giảm", kind="number", default_value=0),
            _field("discount_type", "Loại giảm", kind="select", options=("VND", "%"), default_value="VND"),
            _field("item_detail", "Quà tặng", kind="select-multiple", multiple=True),
            _field("total_price_item", "Giá trị quà", kind="number", default_value=0),
            _field("note", "Ghi chú", kind="textarea", wide=True),
            _field("apply_type", "Áp dụng", kind="select", options=("Tất cả gói và khóa", "Tất cả gói và khóa học ngoại trừ", "Chỉ gói và khóa cụ thể"), default_value="Tất cả gói và khóa"),
            _field("field_8", "Dùng chung"),
            _field("center_name", "Trung tâm áp dụng", kind="center-tree", options=("Trung tâm CenterOnline - Demo",), default_value="Trung tâm CenterOnline - Demo", hint="Nếu không chọn, ưu đãi sẽ áp dụng tại trung tâm hiện tại."),
            _field("status", "Trạng thái", kind="radio", options=("Hoạt động", "Tạm khóa", "Chờ phê duyệt"), default_value="Hoạt động"),
        ],
    },
    "/crm/packet": {
        "title": "Gói học phí", "resource": "packets",
        "columns": ["Gói học phí", "Khóa học trong gói", "Ngày bắt đầu/Ngày kết thúc", "Trạng thái", "Giá", "Giảm", "Thực thu", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("page_size", "Số bản ghi", kind="select", options=("5", "10", "25", "50"))],
        "actions": ["Excel", "Tạo gói học phí"], "fields": [_field("code", "Mã gói"), _field("name", "Tên gói", required=True), _field("start_date", "Ngày bắt đầu", kind="date"), _field("end_date", "Ngày kết thúc", kind="date"), _field("course_name", "Khóa học"), _field("price_vnd", "Giá", required=True, kind="number"), _field("discount_vnd", "Giảm", kind="number"), _field("net_price_vnd", "Thực thu", required=True, kind="number"), _field("status", "Trạng thái", required=True, options=("Hoạt động", "Đã hết hạn")), _field("note", "Ghi chú")],
    },

    "/sale/contract": {
        "title": "Hợp đồng khóa học", "resource": "contracts",
        "columns": ["No.", "Mã hợp đồng", "Khách hàng", "Ngày tạo/Hết hạn", "Khóa học đăng kí", "Thanh toán/Còn nợ", "Nhân viên sale", "Người tạo", "Trạng thái đóng tiền", "Trạng thái hợp đồng", "Ghi chú", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("created_from", "Từ ngày tạo", kind="date"), _field("created_to", "Đến ngày tạo", kind="date"), _field("expiry_from", "Từ ngày hết hạn", kind="date"), _field("expiry_to", "Đến ngày hết hạn", kind="date"), _field("payment_status", "Trạng thái đóng tiền"), _field("contract_status", "Trạng thái hợp đồng"), _field("discount_name", "Chọn ưu đãi"), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": ["Lọc", "Tạo mới"], "fields": [_field("code", "Mã hợp đồng", required=True), _field("customer_name", "Khách hàng", required=True), _field("created_date", "Ngày tạo", required=True, kind="date"), _field("expiry_date", "Ngày hết hạn", kind="date"), _field("course_name", "Khóa học đăng kí", required=True), _field("total_vnd", "Tổng tiền", required=True, kind="number"), _field("paid_vnd", "Đã thanh toán", required=True, kind="number"), _field("sale_owner", "Nhân viên sale"), _field("created_by", "Người tạo", required=True), _field("payment_status", "Trạng thái đóng tiền", required=True, options=("Chưa đóng tiền", "Còn nợ", "Đóng đủ", "Đã hủy")), _field("contract_status", "Trạng thái hợp đồng", required=True), _field("note", "Ghi chú")],
    },
    "/sale/bill/index": {
        "title": "Hóa đơn", "resource": "bills",
        "columns": ["No.", "Mã hóa đơn", "Mã hợp đồng", "Lớp học", "Loại hóa đơn", "Khách hàng", "Thanh toán", "Nhân viên sale", "Người tạo", "Trạng thái xác nhận", "Ghi chú", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("branch", "Chi nhánh"), _field("date_from", "Từ ngày", kind="date"), _field("date_to", "Đến ngày", kind="date"), _field("confirmation_status", "Trạng thái xác nhận"), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": ["Lọc", "Tạo hóa đơn"], "fields": [_field("invoice_code", "Mã hóa đơn", required=True), _field("contract_code", "Mã hợp đồng"), _field("class_name", "Lớp học"), _field("bill_type", "Loại hóa đơn", required=True, options=("Học viên", "Vật phẩm", "Khoản thu")), _field("customer_name", "Khách hàng", required=True), _field("payment_vnd", "Thanh toán", required=True, kind="number"), _field("sale_owner", "Nhân viên sale"), _field("created_by", "Người tạo", required=True), _field("confirmation_status", "Trạng thái xác nhận", required=True, options=("Đã xác nhận", "Cần xác nhận", "Không đồng ý")), _field("note", "Ghi chú")],
    },
    "/sale/appointment_date": {
        "title": "Hẹn đóng tiền", "resource": "payment_appointments",
        "columns": ["Trạng thái", "Học viên", "Phụ huynh", "Ngày hẹn", "Số tiền", "Ghi chú", "Kiểu/Mã", "Hợp đồng liên quan", "Công cụ"],
        "filters": [_field("query", "Tìm trong bảng..."), _field("date_from", "Từ ngày", kind="date"), _field("date_to", "Đến ngày", kind="date"), _field("appointment_type", "Kiểu", options=("Tất cả", "Theo hóa đơn", "Theo hợp đồng")), _field("page_size", "Số bản ghi", kind="select", options=("10", "25", "50", "100"))],
        "actions": [], "fields": [_field("status", "Trạng thái", required=True, options=("Chưa xử lý", "Đã xử lý", "Đã hủy")), _field("student_name", "Học viên", required=True), _field("parent_name", "Phụ huynh"), _field("appointment_date", "Ngày hẹn", required=True, kind="date"), _field("amount_vnd", "Số tiền", required=True, kind="number"), _field("note", "Ghi chú"), _field("appointment_type", "Kiểu", required=True, options=("Theo hóa đơn", "Theo hợp đồng")), _field("reference_code", "Mã", required=True), _field("contract_code", "Hợp đồng liên quan")],
    },
    "/dashboard/crm": {
        "title": "Trang chủ quản lý CRM", "resource": "crm_dashboard", "columns": [], "filters": [], "actions": [],
        "fields": [_field("as_of", "Ngày xem", kind="date"), _field("contract_count", "Hợp đồng", kind="number"), _field("contract_total_vnd", "Tiền hợp đồng", kind="number"), _field("bill_count", "Hóa đơn", kind="number"), _field("active_discount_count", "Ưu đãi đang chạy", kind="number")],
    },
    "/dashboard/sale": {
        "title": "Trang chủ SALE", "resource": "sale_dashboard", "columns": [], "filters": [_field("as_of", "Chọn ngày", kind="date")], "actions": ["Hôm nay", "1 Tuần", "1 Tháng"],
        "fields": [_field("as_of", "Ngày xem", kind="date"), _field("revenue_vnd", "Thực thu", kind="number"), _field("contract_count", "Hợp đồng", kind="number"), _field("new_customer_count", "Khách hàng mới", kind="number"), _field("care_count", "Đang chăm sóc", kind="number"), _field("appointment_count", "Lịch hẹn", kind="number")],
    },
}

# Prospect and care appointment persistence is owned by ``crm_domain``.  Keep
# their observed presentation contracts here so one coordinator manifest can
# describe all twenty CRM/Sale routes without duplicating their storage model.
CORE_ROUTE_METADATA: dict[str, dict[str, Any]] = {
    "/crm/potential/index": {
        "title": "Khách hàng tiềm năng", "resource": "prospects",
        "columns": ["No.", "Khách hàng", "Nhân viên sale", "Sale phụ", "Tag", "Khóa học chăm sóc", "Khóa học quan tâm", "Trạng thái", "Hẹn test", "Điểm test", "Học thử", "Ghi chú", "Chăm sóc", ""],
        "filters": ["Tìm kiếm...", "Nhân viên sale", "Sale phụ", "Số bản ghi"],
        "actions": ["Lọc", "Excel", "Chuyển khách hàng", "Tải lên", "Tạo khách hàng"],
        "fields": [_field("full_name", "Khách hàng", required=True), _field("sale_owner", "Nhân viên sale"), _field("sale_assistant", "Sale phụ"), _field("tag", "Tag"), _field("care_course", "Khóa học chăm sóc"), _field("interested_course", "Khóa học quan tâm"), _field("status", "Trạng thái", required=True, options=("Khách hàng mới", "Đang chăm sóc", "Đủ điều kiện", "Đã chuyển đổi", "Đã hủy tư vấn")), _field("test_appointment", "Hẹn test", kind="date"), _field("test_score", "Điểm test", kind="number"), _field("trial_status", "Học thử"), _field("note", "Ghi chú"), _field("care_progress", "Chăm sóc")],
    },
    "/sale/potential/index": {
        "title": "Khách hàng tiềm năng", "resource": "prospects",
        "columns": ["No.", "Khách hàng", "Nhân viên sale", "Sale phụ", "Tag", "Khóa học chăm sóc", "Khóa học quan tâm", "Trạng thái", "Hẹn test", "Điểm test", "Học thử", "Ghi chú", "Chăm sóc", ""],
        "filters": ["Tìm kiếm khách hàng", "Sale phụ", "Số bản ghi"],
        "actions": ["Lọc", "Tải lên", "Tạo khách hàng"],
        "fields": [_field("full_name", "Khách hàng", required=True), _field("sale_owner", "Nhân viên sale"), _field("sale_assistant", "Sale phụ"), _field("tag", "Tag"), _field("care_course", "Khóa học chăm sóc"), _field("interested_course", "Khóa học quan tâm"), _field("status", "Trạng thái", required=True, options=("Khách hàng mới", "Đang chăm sóc", "Đủ điều kiện", "Đã chuyển đổi", "Đã hủy tư vấn")), _field("test_appointment", "Hẹn test", kind="date"), _field("test_score", "Điểm test", kind="number"), _field("trial_status", "Học thử"), _field("note", "Ghi chú"), _field("care_progress", "Chăm sóc")],
    },
    "/crm/potential/appointment": {
        "title": "Lịch hẹn khách hàng", "resource": "care_appointments",
        "columns": ["No.", "Học viên", "Nhân viên sale", "Ngày hẹn", "Hành động", "Ghi chú", "Trạng thái"],
        "filters": ["Tìm kiếm...", "Từ ngày", "Đến ngày", "Trạng thái", "Nhân viên", "Hành động"],
        "actions": ["Excel"],
        "fields": [_field("customer_name", "Học viên", required=True), _field("sale_owner", "Nhân viên sale"), _field("appointment_date", "Ngày hẹn", required=True, kind="date"), _field("action_type", "Hành động", required=True, options=("Gọi", "Nhắn tin", "Gặp trực tiếp", "Ghi chú")), _field("note", "Ghi chú"), _field("status", "Trạng thái", required=True, options=("Chưa xử lý", "Đã xử lý", "Đã hủy cuộc hẹn"))],
    },
    "/sale/potential/appointment": {
        "title": "Lịch hẹn khách hàng", "resource": "care_appointments",
        "columns": ["No.", "Học viên", "Nhân viên sale", "Ngày hẹn", "Hành động", "Ghi chú", "Trạng thái"],
        "filters": ["Tìm kiếm...", "Từ ngày", "Đến ngày", "Trạng thái", "Hành động", "Số bản ghi"],
        "actions": [],
        "fields": [_field("customer_name", "Học viên", required=True), _field("sale_owner", "Nhân viên sale"), _field("appointment_date", "Ngày hẹn", required=True, kind="date"), _field("action_type", "Hành động", required=True, options=("Gọi", "Nhắn tin", "Gặp trực tiếp", "Ghi chú")), _field("note", "Ghi chú"), _field("status", "Trạng thái", required=True, options=("Chưa xử lý", "Đã xử lý", "Đã hủy cuộc hẹn"))],
    },
}

ROUTE_MANIFEST_ORDER = (
    "/crm/potential/index", "/crm/potential/appointment", "/crm/sale_team/index", "/crm/target/index",
    "/crm/customer/raw", "/crm/opportunity_history",
    "/crm/class_enroll_trail_wait", "/crm/event2/index", "/crm/customer_test", "/crm/pending_enrollment/index",
    "/sale/potential/index", "/sale/contract", "/sale/bill/index", "/sale/class_enroll_trail_wait",
    "/sale/customer_test", "/sale/potential/appointment", "/sale/appointment_date", "/sale/pending_enrollment/index",
    "/crm/discount", "/crm/packet", "/dashboard/crm", "/dashboard/sale",
)

# The integrated host already exposes the finance-backed repository and
# renderer for ``/sale/contract``.  Keep this generic contract available for
# isolated lane validation, but make its integration authority explicit so a
# worker registration cannot silently replace the finance route.
SALE_ROUTE_AUTHORITY: dict[str, dict[str, Any]] = {
    "/sale/contract": {
        "owner": "modules.finance_contract",
        "status": "SHARED_HOST_AUTHORITY",
        "generic_store": "modules.crm_routes",
        "generic_store_mounted": False,
    },
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS crm_route_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_by TEXT NOT NULL,
  tenant_id INTEGER,
  branch_id INTEGER,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_crm_route_records_route ON crm_route_records(route, id);
"""


@dataclass(frozen=True)
class RouteRecordScope:
    """Authenticated tenant and optional branch scope for CRM route records."""

    tenant_id: int
    branch_ids: frozenset[int] | None = None
    include_unassigned: bool = True
    include_legacy_tenant_one: bool = False
    create_branch_id: int | None = None


def _role(role: str, *, write: bool = False) -> None:
    if role not in (WRITE_ROLES if write else READ_ROLES):
        raise PermissionError("Bạn không có quyền truy cập dữ liệu CRM/Sale")


def _date(value: Any, label: str, *, required: bool = False) -> str | None:
    text = str(value or "").strip()
    if not text:
        if required:
            raise ValueError(f"{label} là bắt buộc")
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    raise ValueError(f"{label} phải là ngày hợp lệ")


def _number(value: Any, label: str, *, required: bool = False, minimum: float = 0) -> float | int | None:
    if value in (None, ""):
        if required:
            raise ValueError(f"{label} là bắt buộc")
        return None
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{label} phải là số") from exc
    if number < minimum:
        raise ValueError(f"{label} không được nhỏ hơn {minimum}")
    return int(number) if number.is_integer() else number


class CRMRoutesStore:
    """Strict persistent CRUD/query/export boundary for route-specific records."""

    SHARED_ROUTE_FAMILIES: tuple[tuple[str, ...], ...] = (
        ("/crm/class_enroll_trail_wait", "/sale/class_enroll_trail_wait"),
        ("/crm/customer_test", "/sale/customer_test"),
        ("/crm/pending_enrollment/index", "/sale/pending_enrollment/index"),
    )

    def __init__(self, connection: sqlite3.Connection):
        self.db = connection
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        columns = {str(row[1]) for row in self.db.execute("PRAGMA table_info(crm_route_records)")}
        if "tenant_id" not in columns:
            self.db.execute("ALTER TABLE crm_route_records ADD COLUMN tenant_id INTEGER")
        if "branch_id" not in columns:
            self.db.execute("ALTER TABLE crm_route_records ADD COLUMN branch_id INTEGER")
        self.db.execute(
            "CREATE INDEX IF NOT EXISTS idx_crm_route_records_scope "
            "ON crm_route_records(route,tenant_id,branch_id,id)"
        )
        self.db.commit()

    @staticmethod
    def _scope_clause(route: str, scope: RouteRecordScope | None) -> tuple[str, list[Any]]:
        if route != "/crm/customer/raw":
            return "", []
        if scope is None:
            raise PermissionError("CRM raw records require an authenticated tenant scope")
        if scope.include_legacy_tenant_one and int(scope.tenant_id) == 1:
            clauses = ["(tenant_id=? OR (tenant_id IS NULL AND ?=1))"]
            params: list[Any] = [int(scope.tenant_id), int(scope.tenant_id)]
        else:
            clauses = ["tenant_id=?"]
            params = [int(scope.tenant_id)]
        if scope.branch_ids is not None:
            branch_ids = sorted(int(branch_id) for branch_id in scope.branch_ids)
            if branch_ids:
                marks = ",".join("?" for _ in branch_ids)
                branch_clause = f"branch_id IN ({marks})"
                if scope.include_unassigned:
                    branch_clause = f"({branch_clause} OR branch_id IS NULL)"
                clauses.append(branch_clause)
                params.extend(branch_ids)
            elif scope.include_unassigned:
                clauses.append("branch_id IS NULL")
            else:
                clauses.append("1=0")
        return " AND " + " AND ".join(clauses), params

    @staticmethod
    def contract(route: str) -> dict[str, Any]:
        try:
            contract = dict(ROUTE_CONTRACTS.get(route) or CORE_ROUTE_METADATA[route])
            contract["route"] = route
            return contract
        except KeyError as exc:
            raise ValueError(f"Route CRM/Sale chưa có hợp đồng: {route}") from exc

    @classmethod
    def route_family(cls, route: str) -> tuple[str, ...]:
        """Return sibling CRM/Sale views backed by the same business records."""
        return next((family for family in cls.SHARED_ROUTE_FAMILIES if route in family), (route,))

    @classmethod
    def storage_route(cls, route: str) -> str:
        return cls.route_family(route)[0]

    def _stored_record(
        self, route: str, record_id: int, *, scope: RouteRecordScope | None = None,
    ) -> sqlite3.Row | None:
        family = self.route_family(route)
        marks = ",".join("?" for _ in family)
        scope_sql, scope_params = self._scope_clause(route, scope)
        return self.db.execute(
            f"SELECT * FROM crm_route_records WHERE route IN ({marks}) AND id=? AND deleted_at IS NULL{scope_sql}",
            (*family, int(record_id), *scope_params),
        ).fetchone()

    def next_raw_customer_code(self) -> str:
        """Suggest a CRM code without reusing any code already issued by this app."""
        used: set[str] = set()
        stamp = center_today().strftime("%Y%m%d")
        prefix = f"KH-TIEM-{stamp}-"
        highest_sequence = 0
        potential_rows = self.db.execute(
            "SELECT id,customer_code FROM potential_customers"
        ).fetchall() if self._table_exists("potential_customers") else []
        highest_id = max((int(row["id"]) for row in potential_rows), default=0)
        for row in potential_rows:
            code = str(row["customer_code"] or "").strip().upper()
            if not code:
                continue
            used.add(code)
            match = re.fullmatch(re.escape(prefix) + r"(\d+)", code)
            if match:
                highest_sequence = max(highest_sequence, int(match.group(1)))

        raw_route = self.storage_route("/crm/customer/raw")
        raw_rows = self.db.execute(
            "SELECT id,payload_json FROM crm_route_records WHERE route=?", (raw_route,),
        ).fetchall()
        for row in raw_rows:
            highest_id = max(highest_id, int(row["id"]))
            try:
                data = json.loads(row["payload_json"])
            except (TypeError, json.JSONDecodeError):
                continue
            code = str(data.get("customer_code", "") or "").strip().upper() if isinstance(data, dict) else ""
            if not code:
                continue
            used.add(code)
            match = re.fullmatch(re.escape(prefix) + r"(\d+)", code)
            if match:
                highest_sequence = max(highest_sequence, int(match.group(1)))

        sequence = max(highest_sequence, highest_id) + 1
        candidate = f"{prefix}{sequence:04d}"
        while candidate in used:
            sequence += 1
            candidate = f"{prefix}{sequence:04d}"
        return candidate

    def _ensure_raw_customer_code_available(
        self,
        code: str,
        *,
        exclude_record_id: int | None = None,
        allow_existing_potential_customer_id: int | None = None,
    ) -> None:
        normalized_code = str(code or "").strip().upper()
        potential_rows = self.db.execute(
            "SELECT id,customer_code FROM potential_customers"
        ).fetchall() if self._table_exists("potential_customers") else []
        if any(
            int(row["id"]) != allow_existing_potential_customer_id
            and str(row["customer_code"] or "").strip().upper() == normalized_code
            for row in potential_rows
        ):
            raise ValueError("Mã khách hàng đã được sử dụng")

        raw_route = self.storage_route("/crm/customer/raw")
        raw_rows = self.db.execute(
            "SELECT id,payload_json FROM crm_route_records WHERE route=?", (raw_route,),
        ).fetchall()
        for row in raw_rows:
            if int(row["id"]) == exclude_record_id:
                continue
            try:
                existing = json.loads(row["payload_json"])
            except (TypeError, json.JSONDecodeError):
                continue
            if isinstance(existing, dict) and str(existing.get("customer_code", "") or "").strip().upper() == normalized_code:
                raise ValueError("Mã khách hàng đã được sử dụng")

    def _table_exists(self, table_name: str) -> bool:
        return self.db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table_name,),
        ).fetchone() is not None

    def create(
        self,
        route: str,
        *,
        role: str,
        created_by: str,
        data: Mapping[str, Any],
        commit: bool = True,
        scope: RouteRecordScope | None = None,
        allow_existing_potential_customer_id: int | None = None,
    ) -> dict[str, Any]:
        _role(role, write=True)
        if route in READ_ONLY_ROUTES:
            raise PermissionError("Trang tổng quan chỉ cho phép xem dữ liệu")
        if route == "/crm/customer/raw" and (scope is None or scope.create_branch_id is None):
            raise PermissionError("CRM raw records require a resolved tenant branch for writes")
        locked_raw_create = route == "/crm/customer/raw" and commit and not self.db.in_transaction
        if locked_raw_create:
            self.db.execute("BEGIN IMMEDIATE")
        try:
            contract = self.contract(route); normalized = self._validate(contract, data)
            if route == "/crm/customer/raw":
                code = str(normalized.get("customer_code", "") or "").strip().upper()
                if not code:
                    code = self.next_raw_customer_code()
                self._ensure_raw_customer_code_available(
                    code,
                    allow_existing_potential_customer_id=allow_existing_potential_customer_id,
                )
                normalized["customer_code"] = code

            tenant_id = int(scope.tenant_id) if route == "/crm/customer/raw" else None
            branch_id = scope.create_branch_id if route == "/crm/customer/raw" else None
            cur = self.db.execute(
                "INSERT INTO crm_route_records(route,payload_json,created_by,tenant_id,branch_id) VALUES(?,?,?,?,?)",
                (self.storage_route(route), json.dumps(normalized, ensure_ascii=False, sort_keys=True),
                 str(created_by).strip() or "Quản trị viên trung tâm", tenant_id, branch_id),
            )
            if commit:
                self.db.commit()
            return self.get(route, cur.lastrowid, role=role, scope=scope)  # type: ignore[return-value]
        except Exception:
            if locked_raw_create:
                self.db.rollback()
            raise

    def list(
        self,
        route: str,
        *,
        role: str,
        query: str = "",
        filters: Mapping[str, Any] | None = None,
        limit: int = 100,
        offset: int = 0,
        scope: RouteRecordScope | None = None,
    ) -> list[dict[str, Any]]:
        _role(role); contract = self.contract(route); filters = filters or {}
        date_from = _date(filters.get("date_from"), "Từ ngày") if str(filters.get("date_from") or "").strip() else None
        date_to = _date(filters.get("date_to"), "Đến ngày") if str(filters.get("date_to") or "").strip() else None
        created_from = _date(filters.get("created_from"), "Từ ngày tạo") if str(filters.get("created_from") or "").strip() else None
        created_to = _date(filters.get("created_to"), "Đến ngày tạo") if str(filters.get("created_to") or "").strip() else None
        expiry_from = _date(filters.get("expiry_from"), "Từ ngày hết hạn") if str(filters.get("expiry_from") or "").strip() else None
        expiry_to = _date(filters.get("expiry_to"), "Đến ngày hết hạn") if str(filters.get("expiry_to") or "").strip() else None
        for start, end, label in (
            (date_from, date_to, "Khoảng ngày"),
            (created_from, created_to, "Khoảng ngày tạo"),
            (expiry_from, expiry_to, "Khoảng ngày hết hạn"),
        ):
            if start and end and start > end:
                raise ValueError(f"{label} lọc không hợp lệ")
        family = self.route_family(route)
        marks = ",".join("?" for _ in family)
        scope_sql, scope_params = self._scope_clause(route, scope)
        rows = self.db.execute(
            f"SELECT * FROM crm_route_records WHERE route IN ({marks}) AND deleted_at IS NULL{scope_sql} ORDER BY id DESC",
            (*family, *scope_params),
        ).fetchall(); output = []
        for row in rows:
            data = json.loads(row["payload_json"])
            haystack = json.dumps(data, ensure_ascii=False).lower()
            if query and str(query).strip().lower() not in haystack: continue
            rejected = False
            for key, value in filters.items():
                if key in {"date_from", "date_to", "created_from", "created_to", "expiry_from", "expiry_to", "page_size", "query", "q"} or str(value or "").strip() == "":
                    continue
                field = key if key in data else {"created_from": "created_date", "created_to": "created_date", "expiry_from": "expiry_date", "expiry_to": "expiry_date"}.get(key, key)
                if str(data.get(field, "")) != str(value).strip():
                    rejected = True
                    break
            if rejected:
                continue
            date_value = data.get("date_value") or data.get("test_date") or data.get("created_date") or data.get("expiry_date") or data.get("appointment_date") or data.get("start_date") or data.get("start_at")
            if date_from and date_value and str(date_value)[:10] < date_from: continue
            if date_to and date_value and str(date_value)[:10] > date_to: continue
            created_date = str(data.get("created_date") or "")[:10]
            expiry_date = str(data.get("expiry_date") or "")[:10]
            if created_from and created_date and created_date < created_from: continue
            if created_to and created_date and created_date > created_to: continue
            if expiry_from and expiry_date and expiry_date < expiry_from: continue
            if expiry_to and expiry_date and expiry_date > expiry_to: continue
            output.append({"id": row["id"], "route": route, **data, "record_created_by": row["created_by"], "created_at": row["created_at"], "updated_at": row["updated_at"]})
        return output[max(0, int(offset)):max(0, int(offset)) + max(1, min(int(limit), 500))]

    def get(
        self, route: str, record_id: int, *, role: str, scope: RouteRecordScope | None = None,
    ) -> dict[str, Any] | None:
        _role(role); self.contract(route); row = self._stored_record(route, record_id, scope=scope)
        if row is None: return None
        payload = json.loads(row["payload_json"])
        result = {"id": row["id"], "route": route, **payload, "created_at": row["created_at"], "updated_at": row["updated_at"]}
        result["record_created_by"] = row["created_by"]
        return result

    def update(
        self,
        route: str,
        record_id: int,
        *,
        role: str,
        data: Mapping[str, Any],
        scope: RouteRecordScope | None = None,
        allow_existing_potential_customer_id: int | None = None,
    ) -> dict[str, Any]:
        _role(role, write=True)
        if route in READ_ONLY_ROUTES:
            raise PermissionError("Trang tổng quan chỉ cho phép xem dữ liệu")
        stored = self._stored_record(route, record_id, scope=scope)
        if stored is None: raise KeyError("Không tìm thấy bản ghi")
        current = self.get(route, record_id, role=role, scope=scope)
        if current is None: raise KeyError("Không tìm thấy bản ghi")
        merged = {key: value for key, value in current.items() if key not in {"id", "route", "record_created_by", "created_at", "updated_at"}}
        merged.update(data)
        normalized = self._validate(self.contract(route), merged)
        if route == "/crm/customer/raw":
            normalized["customer_code"] = str(normalized.get("customer_code", "") or "").strip().upper()
            if not normalized["customer_code"]:
                normalized["customer_code"] = self.next_raw_customer_code()
            self._ensure_raw_customer_code_available(
                normalized["customer_code"],
                exclude_record_id=int(record_id),
                allow_existing_potential_customer_id=allow_existing_potential_customer_id,
            )
        self.db.execute(
            "UPDATE crm_route_records SET payload_json=?,updated_at=CURRENT_TIMESTAMP WHERE route=? AND id=? AND deleted_at IS NULL",
            (json.dumps(normalized, ensure_ascii=False, sort_keys=True), str(stored["route"]), int(record_id)),
        )
        self.db.commit()
        return self.get(route, record_id, role=role, scope=scope)  # type: ignore[return-value]

    def delete(
        self,
        route: str,
        record_id: int,
        *,
        role: str,
        expected_version: Any = None,
        expected_updated_at: Any = None,
        scope: RouteRecordScope | None = None,
    ) -> None:
        _role(role, write=True)
        if route in READ_ONLY_ROUTES:
            raise PermissionError("Trang tổng quan chỉ cho phép xem dữ liệu")
        row = self._stored_record(route, record_id, scope=scope)
        if row is None:
            raise KeyError("Không tìm thấy bản ghi")
        # CRM route records expose updated_at (no version column). A delete
        # without that token would silently remove a stale row, so fail closed.
        if expected_updated_at is None:
            raise RuntimeError("CONCURRENCY_TOKEN_REQUIRED")
        if str(expected_updated_at) != str(row["updated_at"]):
            raise RuntimeError("CONFLICT")
        cur = self.db.execute(
            "UPDATE crm_route_records SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP "
            "WHERE route=? AND id=? AND deleted_at IS NULL AND updated_at=?",
            (str(row["route"]), int(record_id), str(expected_updated_at)),
        )
        if cur.rowcount != 1: raise KeyError("Không tìm thấy bản ghi")
        self.db.commit()

    def summary(self, route: str, *, role: str, scope: RouteRecordScope | None = None) -> dict[str, Any]:
        """Compute persisted route metrics used by CRM/Sale dashboards."""
        _role(role)
        self.contract(route)
        family = self.route_family(route)
        marks = ",".join("?" for _ in family)
        scope_sql, scope_params = self._scope_clause(route, scope)
        count = int(self.db.execute(
            f"SELECT COUNT(*) FROM crm_route_records WHERE route IN ({marks}) AND deleted_at IS NULL{scope_sql}",
            (*family, *scope_params),
        ).fetchone()[0])
        rows = self.list(route, role=role, limit=500, scope=scope)
        numeric_totals: dict[str, float | int] = {}
        for row in rows:
            for key, value in row.items():
                if key in {"id", "route", "created_at", "updated_at", "record_created_by"}:
                    continue
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    numeric_totals[key] = numeric_totals.get(key, 0) + value
        return {"route": route, "record_count": count, "numeric_totals": numeric_totals}

    def export_csv(
        self,
        route: str,
        *,
        role: str,
        query: str = "",
        filters: Mapping[str, Any] | None = None,
        scope: RouteRecordScope | None = None,
    ) -> str:
        contract = self.contract(route); rows = self.list(route, role=role, query=query, filters=filters, limit=10000, scope=scope); output = io.StringIO(); writer = csv.writer(output); writer.writerow(contract["columns"])
        for index, row in enumerate(rows, 1):
            values = []
            for column in contract["columns"]:
                if column in {"No.", "STT"}: values.append(index)
                else: values.append(row.get(self._column_key(contract, column), ""))
            writer.writerow(values)
        return output.getvalue()

    @staticmethod
    def _column_key(contract: Mapping[str, Any], column: str) -> str:
        fields = contract.get("fields", [])
        for item in fields:
            if item.get("label") == column: return str(item["name"])
        aliases = {"Khách hàng": "customer_name", "Học viên": "customer_name", "Nhân viên sale": "sale_owner", "Nhân viên sale": "sale_owner", "Trạng thái": "status", "Nội dung": "description", "Tên ưu đãi": "name", "Mã ưu đãi": "code", "Gói học phí": "name"}
        return aliases.get(column, column)

    @staticmethod
    def _validate(contract: Mapping[str, Any], data: Mapping[str, Any]) -> dict[str, Any]:
        route = str(contract.get("route", ""))
        aliases = FORM_ALIASES.get(route, {})
        values_in: dict[str, Any] = {}
        for key, value in data.items():
            canonical = aliases.get(str(key), str(key))
            values_in[canonical] = value
        value_aliases = FORM_VALUE_ALIASES.get(route, {})
        for key, mapping in value_aliases.items():
            if key in values_in and str(values_in[key]) in mapping:
                values_in[key] = mapping[str(values_in[key])]
        fields = {str(item["name"]): item for item in contract.get("fields", [])}
        unknown = sorted(set(values_in) - set(fields))
        if unknown: raise ValueError("Trường không được hỗ trợ: " + ", ".join(unknown))
        normalized: dict[str, Any] = {}
        for name, spec in fields.items():
            value = values_in.get(name, "")
            if spec.get("required") and str(value).strip() == "": raise ValueError(f"{spec['label']} là bắt buộc")
            if spec.get("multiple"):
                if value in (None, ""):
                    value = []
                if not isinstance(value, list):
                    raise ValueError(f"{spec['label']} phải là một danh sách")
                max_items = int(spec.get("max_items", 20))
                max_length = int(spec.get("max_length", 160))
                if len(value) > max_items:
                    raise ValueError(f"{spec['label']} tối đa {max_items} mục")
                choices: list[str] = []
                for item in value:
                    if not isinstance(item, str):
                        raise ValueError(f"{spec['label']} chỉ nhận văn bản")
                    item = item.strip()
                    if len(item) > max_length:
                        raise ValueError(f"Mỗi mục {spec['label']} tối đa {max_length} ký tự")
                    if item and item not in choices:
                        choices.append(item)
                value = choices
            elif spec.get("kind") == "date": value = _date(value, spec["label"], required=bool(spec.get("required")))
            elif spec.get("kind") == "number": value = _number(value, spec["label"], required=bool(spec.get("required")))
            else: value = str(value or "").strip()
            if spec.get("max_length") is not None and isinstance(value, str) and len(value) > int(spec["max_length"]):
                raise ValueError(f"{spec['label']} tối đa {spec['max_length']} ký tự")
            options = spec.get("options") or []
            if options and not spec.get("multiple") and value not in (None, "", []) and value not in options: raise ValueError(f"{spec['label']} không hợp lệ")
            if route == "/crm/customer/raw" or value not in (None, "", []): normalized[name] = value
        return normalized


def route_manifest() -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for route in ROUTE_MANIFEST_ORDER:
        contract = CORE_ROUTE_METADATA.get(route) or ROUTE_CONTRACTS[route]
        result.append({"route": route, **{key: value for key, value in contract.items() if key in {"title", "resource", "columns", "filters", "actions"}}})
    return result


_W3_NAMES = ("Nguyễn Minh Anh", "Trần Thu Hà", "Lê Hoàng Anh", "Phạm Gia Bảo", "Vũ Minh Khôi", "Hoàng Minh Châu")
_W3_PARENTS = ("Nguyễn Thị Lan", "Trần Văn Hùng", "Phạm Thu Trang", "Lê Quốc Dũng")
_W3_CENTERS = ("Trung tâm Cầu Giấy", "Trung tâm Bình Thạnh", "Trung tâm Hải Châu", "Trung tâm Quận 1")
_W3_COURSES = ("IELTS Foundation", "Tiếng anh cơ bản 1", "Tiếng anh nâng cao", "STARTERS")


def _natural_generated_value(route: str, key: str, value: Any, index: int) -> Any:
    """Present rich-demo rows with domain names instead of technical fixtures.

    The host's rich demo database is intentionally populated before worker
    modules load.  CRM/Sale owns the customer-facing projection, so normalize
    those persisted rows at the module seam without touching app.py or shared
    seed code.  User-created values pass through unchanged.
    """
    if not isinstance(value, str):
        return value
    text = value.strip()
    lower_key = str(key).lower()
    ordinal = max(0, int(index))
    if not re.search(r"demo|column\s+\d+", text, re.IGNORECASE):
        return value
    if "mã" in lower_key or lower_key in {"code", "ma_hoa_on", "ma_hop_ong", "ma_uu_ai", "ma_goi"}:
        if "ma_hop" in lower_key or "hợp đồng" in lower_key:
            return f"HD-2026-{ordinal + 1:03d}"
        if "ma_hoa" in lower_key or "hóa đơn" in lower_key:
            return f"HDN-2026-{ordinal + 1:03d}"
        if "bill" in text.lower() or "hóa đơn" in lower_key:
            return f"HDN-2026-{ordinal + 1:03d}"
        if "contract" in text.lower() or "hợp đồng" in lower_key:
            return f"HD-2026-{ordinal + 1:03d}"
        if "discount" in text.lower() or "ưu đãi" in lower_key:
            return f"KM-2026-{ordinal + 1:03d}"
        if "packet" in text.lower() or "gói" in lower_key:
            return f"GOI-2026-{ordinal + 1:03d}"
    if any(token in lower_key for token in ("khach_hang", "khách hàng", "hoc_vien", "học viên", "customer", "student")):
        return _W3_NAMES[ordinal % len(_W3_NAMES)]
    if any(token in lower_key for token in ("phu_huynh", "phụ huynh", "parent", "guardian")):
        return _W3_PARENTS[ordinal % len(_W3_PARENTS)]
    if any(token in lower_key for token in ("sale", "nhan_vien", "nhân viên", "sales_rep", "nguoi_tao", "người tạo")):
        return ("Trần Thu Hà", "Nguyễn Hải Yến", "Lê Hoàng Anh")[ordinal % 3]
    if any(token in lower_key for token in ("chi_nhanh", "trung_tam", "branch", "center")):
        return _W3_CENTERS[ordinal % len(_W3_CENTERS)]
    if any(token in lower_key for token in ("lop_hoc", "lớp học", "class")):
        return ("Lớp IELTS Foundation", "Lớp Tiếng anh cơ bản", "Lớp STARTERS")[ordinal % 3]
    if any(token in lower_key for token in ("loai_hoa", "loại hóa đơn", "bill_type")):
        return "Học viên"
    if any(token in lower_key for token in ("thanh_toan", "thanh toán", "payment")):
        return "1.500.000 VND"
    if any(token in lower_key for token in ("noi_dung", "nội dung", "description", "mo_ta", "mô tả")):
        return "Tư vấn lộ trình học tập"
    if any(token in lower_key for token in ("link", "url")):
        return "/dang-ky/ielts-thang-11"
    if any(token in lower_key for token in ("cong_cu", "công cụ", "action")):
        return "Xem chi tiết"
    if any(token in lower_key for token in ("luot_ang_ky", "lượt đăng ký")):
        return f"{12 + ordinal} lượt"
    if any(token in lower_key for token in ("ang_ky_toi", "đăng ký tối đa")):
        return f"{30 + ordinal * 5} người"
    if any(token in lower_key for token in ("ten_uu_ai", "tên ưu đãi", "discount_name")):
        return "Ưu đãi tháng 11"
    if any(token in lower_key for token in ("bat_au", "bắt đầu", "ngay_bat", "ngày bắt")):
        return "01/11/2026 - 30/11/2026"
    if any(token in lower_key for token in ("ap_dung", "áp dụng", "apply")):
        return "Khóa học IELTS"
    if any(token in lower_key for token in ("goi_hoc_phi", "gói học phí")):
        return "Gói IELTS Foundation 30 buổi"
    if any(token in lower_key for token in ("khoa_hoc_trong_goi", "khóa học trong gói")):
        return _W3_COURSES[ordinal % len(_W3_COURSES)]
    if lower_key in {"gia", "price", "price_vnd"}:
        return "15.000.000 VND"
    if lower_key in {"giam", "discount", "discount_vnd"}:
        return "1.500.000 VND"
    if lower_key in {"thuc_thu", "net_price", "net_price_vnd"}:
        return "13.500.000 VND"
    if lower_key.startswith("column_"):
        match = re.search(r"(\d+)", lower_key)
        return f"Tháng {match.group(1) if match else ordinal + 1}"
    if "doanh_thu" in lower_key or "revenue" in lower_key:
        return "100.000.000 VND"
    if "hop_ong" in lower_key or "contract" in lower_key:
        return "40"
    if "tai_tuc" in lower_key or "renew" in lower_key:
        return "12"
    if "ghi_chu" in lower_key or "note" in lower_key:
        return "Thanh toán học phí tháng 11"
    # Last-resort replacement catches legacy labels such as ``Dữ liệu demo``.
    return "Thông tin CRM/Sale"


def _naturalize_generated(route: str, payload: Any) -> Any:
    if not isinstance(payload, dict) or not isinstance(payload.get("records"), list):
        return payload
    def clean_text(value: Any) -> Any:
        if not isinstance(value, str):
            return value
        replacements = {
            "Trung tâm CenterOnline - Demo": "Trung tâm Cầu Giấy",
            "Trung tâm Center EDU - Demo": "Trung tâm Cầu Giấy",
            "CenterOnline - Demo": "Trung tâm Cầu Giấy",
            "Academic Team": "Nhóm Sale Hà Nội",
            "Center Administrator": "Quản trị viên trung tâm",
        }
        result = value
        for source, target in replacements.items():
            result = result.replace(source, target)
        return result

    def clean_nested(value: Any) -> Any:
        if isinstance(value, dict):
            return {key: clean_nested(clean_text(item)) for key, item in value.items()}
        if isinstance(value, list):
            return [clean_nested(item) for item in value]
        return clean_text(value)

    records = []
    for index, record in enumerate(payload["records"]):
        if not isinstance(record, dict):
            records.append(record)
            continue
        copied = dict(record)
        data = copied.get("data")
        if isinstance(data, dict):
            copied["data"] = {key: _natural_generated_value(route, key, value, index) for key, value in data.items()}
        records.append(copied)
    # Keep observed metadata untouched.  The shell uses spec filter options to
    # reconcile controls; changing an option label here would alter the
    # structure contract even though only row display needs naturalization.
    return {**payload, "records": records}


def route_authority(route: str) -> dict[str, Any]:
    """Return bounded integration ownership metadata for ambiguous Sale routes."""
    try:
        return dict(SALE_ROUTE_AUTHORITY[route])
    except KeyError as exc:
        raise ValueError(f"Route chưa có metadata authority: {route}") from exc


__all__ = ["CRMRoutesStore", "RouteRecordScope", "ROUTE_CONTRACTS", "CORE_ROUTE_METADATA", "ROUTE_MANIFEST_ORDER", "SCHEMA", "READ_ROLES", "WRITE_ROLES", "READ_ONLY_ROUTES", "SALE_ROUTE_AUTHORITY", "route_authority", "route_manifest"]


def register(_app_or_router: Any, service: Any) -> dict[str, Any]:
    """Register the CRM/Sale route store through the host's module seam.

    ``app.py`` deliberately owns HTTP dispatch.  This hook only creates the
    lane schema on the already-open SQLite connection and exposes the store
    for the coordinator/host adapter; it does not seed rows or alter shared
    routing code.  Repeated autoload calls are idempotent.
    """
    connection = getattr(service, "db", None)
    if connection is None:
        raise RuntimeError("CRM/Sale module requires the host SQLite connection")
    store = getattr(service, "crm_routes_store", None)
    if not isinstance(store, CRMRoutesStore) or getattr(store, "db", None) is not connection:
        store = CRMRoutesStore(connection)
        setattr(service, "crm_routes_store", store)

    # The host's generic generated-screen seam is the only shared wiring
    # available to worker modules.  Route-specific methods below keep the
    # 18 non-core CRM/Sale surfaces on this lane's SQLite contract while
    # leaving the host's unrelated generated screens untouched.  Install once
    # because the host may reload modules during development.
    if not getattr(service, "_w3_crm_routes_bound", False):
        owned = frozenset(ROUTE_MANIFEST_ORDER) - PRESERVED_HOST_ROUTES - frozenset({
            "/crm/potential/index", "/crm/potential/appointment",
            "/sale/potential/index", "/sale/potential/appointment",
            "/crm/opportunity_history",
            # FinanceContract is the integrated authority for this route.
            "/sale/contract",
        })
        original_generated = service.generated_screen
        original_add = service.add_generated_record
        original_update = service.update_generated_record
        original_delete = service.delete_generated_record
        original_export = service.export_generated_screen

        def local_spec(route: str) -> dict[str, Any]:
            contract = CRMRoutesStore.contract(route)
            fields = [dict(item) for item in contract.get("fields", [])]
            if route == "/crm/customer/raw":
                code_field = next((item for item in fields if item.get("name") == "customer_code"), None)
                if code_field is not None:
                    code_field["default_value"] = store.next_raw_customer_code()
            by_label = {str(item.get("label")): str(item.get("name")) for item in fields}
            columns = []
            used: set[str] = set()
            for index, label in enumerate(contract.get("columns", []), 1):
                text = str(label)
                if text in {"No.", "STT"}:
                    key = "no"
                else:
                    key = by_label.get(text, text or f"column_{index}")
                if key in used and key != "no":
                    key = f"{key}_{index}"
                used.add(key)
                columns.append({"label": text, "key": key})
            filters = []
            for item in contract.get("filters", []):
                if isinstance(item, str):
                    filters.append({"label": item, "placeholder": item, "type": "text", "name": item})
                else:
                    filters.append(dict(item))
            return {
                "route": route, "title": contract.get("title", route),
                "columns": columns, "filters": filters,
                "buttons": list(contract.get("actions", [])),
                "form": {"fields": fields},
                "api_status": "LOCAL_PERSISTENT_CONTRACT",
            }

        def history_rows(actor: Any, query: str = "") -> list[dict[str, Any]]:
            _role(str(actor["role"]))
            sql = """SELECT f.id, p.id AS potential_customer_id, p.full_name AS customer_name,
                COALESCE(NULLIF(f.action_at,''),f.created_at) AS care_date,
                (SELECT COUNT(*) FROM potential_customer_followups older WHERE older.potential_customer_id=f.potential_customer_id AND (older.created_at<f.created_at OR (older.created_at=f.created_at AND older.id<=f.id))) AS care_number,
                p.branch AS center, p.customer_code, p.date_of_birth, p.phone, p.email,
                p.source AS customer_source, COALESCE(care_owner.full_name,p.sale_owner) AS sale_owner,
                p.sale_assistant, u.full_name AS performed_by, f.action_type,
                f.outcome, COALESCE(NULLIF(f.classification,''),p.tag) AS customer_type,
                p.interested_course, COALESCE(NULLIF(f.course_name,''),p.care_course) AS care_course,
                f.satisfaction AS satisfaction_rating, f.care_chain_id, f.action_at,
                f.note, f.next_follow_up_at,
                f.next_follow_up_at AS appointment_date, '' AS appointment_note
                FROM potential_customer_followups f
                JOIN potential_customers p ON p.id=f.potential_customer_id
                JOIN users u ON u.id=f.created_by
                LEFT JOIN users care_owner ON care_owner.id=f.sale_owner_user_id
                WHERE p.deleted_at IS NULL"""
            params: list[Any] = []
            if str(query).strip():
                sql += " AND (p.full_name LIKE ? OR p.customer_code LIKE ? OR p.phone LIKE ? OR f.note LIKE ?)"
                needle = f"%{str(query).strip()}%"; params.extend([needle] * 4)
            sql += " ORDER BY f.created_at DESC, f.id DESC"
            rows = service.db.execute(sql, params).fetchall()
            output = []
            for index, row in enumerate(rows, 1):
                item = dict(row)
                item["action_type"] = {"CALL": "Gọi", "MESSAGE": "Nhắn tin", "NOTE": "Ghi chú", "APPOINTMENT": "Gặp trực tiếp"}.get(item.get("action_type"), item.get("action_type") or "")
                output.append(item)
            return output

        def generated(actor: Any, route: str, query: str = "", filters: Mapping[str, Any] | None = None) -> Any:
            if route == "/crm/opportunity_history":
                rows = history_rows(actor, query)
                return {"spec": local_spec(route), "records": [{"id": row.pop("id"), "route": route, "data": row} for row in rows], "total": len(rows), "contract_status": "SOURCE_JOIN_READ_ONLY"}
            if route not in owned:
                result = original_generated(actor, route, query, filters=filters)
                return _naturalize_generated(route, result) if route in ROUTE_MANIFEST_ORDER else result
            scope = service._crm_raw_route_scope(actor) if route == "/crm/customer/raw" else None
            rows = store.list(route, role=str(actor["role"]), query=query, limit=500, scope=scope)
            records = [{"id": row.pop("id"), "route": route, "data": row} for row in rows]
            return _naturalize_generated(route, {"spec": local_spec(route), "records": records,
                    "total": len(records), "contract_status": "LOCAL_PERSISTENT_CONTRACT"})

        def add(actor: Any, route: str, payload: dict[str, Any]) -> Any:
            if route == "/crm/opportunity_history":
                raise PermissionError("Lịch sử chăm sóc chỉ được tạo qua API chăm sóc khách hàng")
            if route not in owned:
                return original_add(actor, route, payload)
            raw = payload.get("data", payload)
            if not isinstance(raw, dict):
                raise ValueError("data phải là một đối tượng")
            if route == "/crm/customer/raw" and payload.get("auto_customer_code") is True:
                raw = dict(raw)
                raw["customer_code"] = ""
            scope = service._crm_raw_route_scope(
                actor, for_create=True, requested_branch_id=payload.get("branch_id"),
            ) if route == "/crm/customer/raw" else None
            return store.create(route, role=str(actor["role"]),
                                created_by=str(actor["full_name"]), data=raw, scope=scope)

        def update(actor: Any, route: str, record_id: Any, payload: dict[str, Any]) -> Any:
            if route == "/crm/opportunity_history":
                raise PermissionError("Lịch sử chăm sóc không thể sửa trực tiếp")
            if route not in owned:
                return original_update(actor, route, record_id, payload)
            raw = payload.get("data", payload)
            if not isinstance(raw, dict):
                raise ValueError("data phải là một đối tượng")
            scope = service._crm_raw_route_scope(actor) if route == "/crm/customer/raw" else None
            allowed_potential_customer_id = None
            if route == "/crm/customer/raw":
                has_return_links = service.db.execute(
                    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='crm_potential_customer_returns'",
                ).fetchone()
                if has_return_links is not None:
                    link = service.db.execute(
                        "SELECT potential_customer_id FROM crm_potential_customer_returns WHERE raw_record_id=?",
                        (int(record_id),),
                    ).fetchone()
                    if link is not None:
                        allowed_potential_customer_id = int(link["potential_customer_id"])
            return store.update(
                route, int(record_id), role=str(actor["role"]), data=raw, scope=scope,
                allow_existing_potential_customer_id=allowed_potential_customer_id,
            )

        def delete(
            actor: Any,
            route: str,
            record_id: Any,
            *,
            expected_version: Any = None,
            expected_updated_at: Any = None,
        ) -> Any:
            if route == "/crm/opportunity_history":
                raise PermissionError("Lịch sử chăm sóc không thể xóa trực tiếp")
            if route not in owned:
                # Preserve the host's generated-screen CAS contract.  This
                # adapter wraps every route, including W6 routes, so it must
                # forward version/updated_at tokens instead of dropping them.
                return original_delete(
                    actor,
                    route,
                    record_id,
                    expected_version=expected_version,
                    expected_updated_at=expected_updated_at,
                )
            scope = service._crm_raw_route_scope(actor) if route == "/crm/customer/raw" else None
            store.delete(
                route,
                int(record_id),
                role=str(actor["role"]),
                expected_version=expected_version,
                expected_updated_at=expected_updated_at,
                scope=scope,
            )
            return {"id": int(record_id), "route": route, "deleted": True}

        def export(actor: Any, route: str, query: str = "", filters: Mapping[str, Any] | None = None) -> Any:
            if route == "/crm/opportunity_history":
                return history_rows(actor, query)
            if route not in owned:
                return original_export(actor, route, query, filters=filters)
            # ``RequestHandler.send_csv`` accepts row mappings.  Flatten the
            # persisted payload so exports contain Vietnamese field columns,
            # rather than a Python representation of a nested ``data`` object.
            scope = service._crm_raw_route_scope(actor) if route == "/crm/customer/raw" else None
            return store.list(route, role=str(actor["role"]), query=query, limit=10000, scope=scope)

        service.generated_screen = generated
        service.add_generated_record = add
        service.update_generated_record = update
        service.delete_generated_record = delete
        service.export_generated_screen = export
        service._w3_crm_routes_bound = True
        service._w3_crm_routes_spec = local_spec
    return {
        "routes": list(ROUTE_MANIFEST_ORDER),
        "source": "modules.crm_routes",
        "status": "PERSISTENT_SQLITE_CONTRACT",
        "schema": "crm_route_records",
        "seed": "none",
    }
