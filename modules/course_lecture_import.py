"""Safe parser for the Center EDU lesson-plan XLSX template."""

from __future__ import annotations

import base64
import binascii
import io
import posixpath
import re
import unicodedata
import zipfile
from decimal import Decimal, InvalidOperation
from pathlib import PurePosixPath
from typing import Any, Dict, List, Tuple
from xml.etree import ElementTree as ET


MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_UNPACKED_BYTES = 20 * 1024 * 1024
MAX_ARCHIVE_FILES = 500
MAX_LESSON_ROWS = 1000
MAX_CELL_TEXT = 400_000

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
DOC_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
NS = {"x": MAIN_NS, "r": DOC_REL_NS, "p": PKG_REL_NS}


class LessonWorkbookError(ValueError):
    """Expected, user-correctable lesson workbook validation failure."""

    def __init__(self, message: str, status: int = 400, code: str = "INVALID_LESSON_WORKBOOK") -> None:
        super().__init__(message)
        self.status = status
        self.code = code


_HEADER_ALIASES = {
    "session_number": {"lesson index", "session number", "stt bai hoc", "stt", "buoi thu"},
    "title": {"fullname", "full name", "title", "ten bai giang", "ten bai hoc"},
    "content": {"content", "noi dung", "noi dung bai hoc"},
    "homework": {"exercise", "homework", "bai tap"},
    "equipment": {"equipment", "trang thiet bi", "trang thiet bi hoc tap"},
}


def _normal_header(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value.casefold())
    plain = "".join(character for character in decomposed if not unicodedata.combining(character))
    return re.sub(r"[^a-z0-9]+", " ", plain).strip()


def _decode_upload(filename: Any, content_base64: Any) -> Tuple[str, bytes]:
    safe_name = PurePosixPath(str(filename or "").replace("\\", "/")).name.strip()
    if not safe_name or PurePosixPath(safe_name).suffix.casefold() != ".xlsx":
        raise LessonWorkbookError("Chỉ chấp nhận tệp Excel .xlsx theo mẫu giáo án.")
    if not isinstance(content_base64, str) or len(content_base64) > 7_100_000:
        raise LessonWorkbookError("Tệp Excel tối đa 5 MiB.", 413, "PAYLOAD_TOO_LARGE")
    try:
        raw = base64.b64decode(content_base64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise LessonWorkbookError("Nội dung tệp Excel không hợp lệ.") from exc
    if not raw:
        raise LessonWorkbookError("Tệp Excel đang trống.")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise LessonWorkbookError("Tệp Excel tối đa 5 MiB.", 413, "PAYLOAD_TOO_LARGE")
    return safe_name, raw


def _read_xml(archive: zipfile.ZipFile, name: str) -> ET.Element:
    try:
        payload = archive.read(name)
    except (KeyError, OSError, zipfile.BadZipFile) as exc:
        raise LessonWorkbookError("Tệp Excel thiếu thành phần cần thiết.") from exc
    upper = payload.replace(b"\x00", b"").upper()
    if b"<!DOCTYPE" in upper or b"<!ENTITY" in upper:
        raise LessonWorkbookError("Tệp Excel chứa khai báo XML không được hỗ trợ.")
    try:
        return ET.fromstring(payload)
    except ET.ParseError as exc:
        raise LessonWorkbookError("Không đọc được nội dung tệp Excel.") from exc


def _column_number(cell_ref: str) -> int:
    match = re.match(r"([A-Z]+)", cell_ref.upper())
    if not match:
        raise LessonWorkbookError("Tệp Excel có ô không đúng định dạng.")
    number = 0
    for character in match.group(1):
        number = number * 26 + ord(character) - ord("A") + 1
    return number - 1


def _shared_strings(archive: zipfile.ZipFile, names: set[str]) -> List[str]:
    if "xl/sharedStrings.xml" not in names:
        return []
    root = _read_xml(archive, "xl/sharedStrings.xml")
    return ["".join(node.text or "" for node in item.findall(".//x:t", NS)) for item in root.findall("x:si", NS)]


def _worksheet_path(archive: zipfile.ZipFile) -> str:
    names = set(archive.namelist())
    workbook = _read_xml(archive, "xl/workbook.xml")
    sheets = workbook.findall("x:sheets/x:sheet", NS)
    if not sheets:
        raise LessonWorkbookError("Tệp Excel không có trang tính.")
    relationship_id = sheets[0].get(f"{{{DOC_REL_NS}}}id")
    if not relationship_id:
        raise LessonWorkbookError("Không xác định được trang tính đầu tiên trong tệp Excel.")
    relationships = _read_xml(archive, "xl/_rels/workbook.xml.rels")
    for relationship in relationships.findall("p:Relationship", NS):
        if relationship.get("Id") != relationship_id:
            continue
        if relationship.get("TargetMode", "").casefold() == "external":
            raise LessonWorkbookError("Tệp Excel không được liên kết tới trang tính bên ngoài.")
        target = str(relationship.get("Target") or "")
        if not target:
            break
        path = target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl", target))
        if ".." in PurePosixPath(path).parts or not path.startswith("xl/") or path not in names:
            raise LessonWorkbookError("Đường dẫn trang tính trong tệp Excel không hợp lệ.")
        return path
    raise LessonWorkbookError("Không tìm thấy trang tính đầu tiên trong tệp Excel.")


def _sheet_rows(archive: zipfile.ZipFile, sheet_path: str) -> List[Tuple[int, Dict[int, str]]]:
    root = _read_xml(archive, sheet_path)
    shared = _shared_strings(archive, set(archive.namelist()))
    rows: List[Tuple[int, Dict[int, str]]] = []
    for row_element in root.findall(".//x:sheetData/x:row", NS):
        try:
            row_number = int(row_element.get("r", "0"))
        except ValueError as exc:
            raise LessonWorkbookError("Tệp Excel có số dòng không hợp lệ.") from exc
        cells: Dict[int, str] = {}
        for cell in row_element.findall("x:c", NS):
            if cell.find("x:f", NS) is not None:
                raise LessonWorkbookError("Không hỗ trợ công thức trong file giáo án; hãy nhập giá trị tĩnh.")
            column = _column_number(str(cell.get("r") or ""))
            cell_type = cell.get("t", "")
            if cell_type == "inlineStr":
                value = "".join(node.text or "" for node in cell.findall("x:is//x:t", NS))
            else:
                value_node = cell.find("x:v", NS)
                value = value_node.text if value_node is not None and value_node.text is not None else ""
                if cell_type == "s" and value:
                    try:
                        shared_index = int(value)
                        if shared_index < 0 or shared_index >= len(shared):
                            raise IndexError(shared_index)
                        value = shared[shared_index]
                    except (ValueError, IndexError) as exc:
                        raise LessonWorkbookError("Tệp Excel tham chiếu tới chuỗi không hợp lệ.") from exc
                elif cell_type == "b":
                    value = "TRUE" if value == "1" else "FALSE"
            value = str(value).strip()
            if len(value) > MAX_CELL_TEXT:
                raise LessonWorkbookError("Một ô trong file giáo án vượt giới hạn nội dung.")
            cells[column] = value
        if cells:
            rows.append((row_number, cells))
    return rows


def _header_mapping(values: Dict[int, str]) -> Dict[str, int]:
    mapping: Dict[str, int] = {}
    for column, value in values.items():
        normalized = _normal_header(value)
        for field, aliases in _HEADER_ALIASES.items():
            if normalized in aliases and field not in mapping:
                mapping[field] = column
    return mapping


def _lesson_number(value: str, row_number: int) -> int:
    try:
        number = Decimal(value.strip())
    except (InvalidOperation, AttributeError) as exc:
        raise LessonWorkbookError(f"Dòng Excel {row_number}: STT bài học phải là số nguyên dương.") from exc
    if not number.is_finite() or number != number.to_integral_value() or number < 1 or number > MAX_LESSON_ROWS:
        raise LessonWorkbookError(f"Dòng Excel {row_number}: STT bài học phải nằm trong khoảng 1–{MAX_LESSON_ROWS}.")
    return int(number)


def parse_lesson_workbook(filename: Any, content_base64: Any) -> Tuple[str, List[Dict[str, Any]]]:
    """Decode and validate the observed XLSX template without executing formulas."""
    safe_name, raw = _decode_upload(filename, content_base64)
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            infos = archive.infolist()
            if len(infos) > MAX_ARCHIVE_FILES:
                raise LessonWorkbookError("Tệp Excel có quá nhiều thành phần.")
            if any(info.flag_bits & 0x1 for info in infos):
                raise LessonWorkbookError("Không hỗ trợ tệp Excel được mã hóa.")
            if any(name.startswith("/") or ".." in PurePosixPath(name).parts for name in (info.filename for info in infos)):
                raise LessonWorkbookError("Tệp Excel chứa đường dẫn thành phần không hợp lệ.")
            if sum(info.file_size for info in infos) > MAX_UNPACKED_BYTES:
                raise LessonWorkbookError("Tệp Excel nén vượt giới hạn giải nén.", 413, "PAYLOAD_TOO_LARGE")
            if archive.testzip() is not None:
                raise LessonWorkbookError("Tệp Excel bị hỏng.")
            rows = _sheet_rows(archive, _worksheet_path(archive))
    except LessonWorkbookError:
        raise
    except (zipfile.BadZipFile, OSError, RuntimeError) as exc:
        raise LessonWorkbookError("Không đọc được tệp Excel .xlsx.") from exc

    candidates = [(row_number, values, _header_mapping(values)) for row_number, values in rows[:10]]
    candidates = [(row_number, values, mapping) for row_number, values, mapping in candidates
                  if "session_number" in mapping and "title" in mapping]
    if not candidates:
        raise LessonWorkbookError("File cần có cột STT bài học và Tên bài giảng.")
    header_number, _header_values, mapping = candidates[-1]
    parsed: List[Dict[str, Any]] = []
    seen_numbers = set()
    for row_number, values in rows:
        if row_number <= header_number:
            continue
        if not any(value.strip() for value in values.values()):
            continue
        number = _lesson_number(values.get(mapping["session_number"], ""), row_number)
        if number in seen_numbers:
            raise LessonWorkbookError(f"Dòng Excel {row_number}: STT bài học {number} bị lặp.")
        seen_numbers.add(number)
        title = values.get(mapping["title"], "").strip()
        if not title:
            raise LessonWorkbookError(f"Dòng Excel {row_number}: Tên bài giảng không được để trống.")
        if len(title) > 160:
            raise LessonWorkbookError(f"Dòng Excel {row_number}: Tên bài giảng tối đa 160 ký tự.")
        parsed.append({
            "session_number": number,
            "title": title,
            "content": values.get(mapping.get("content", -1), ""),
            "homework": values.get(mapping.get("homework", -1), ""),
            "equipment": values.get(mapping.get("equipment", -1), ""),
        })
        if len(parsed) > MAX_LESSON_ROWS:
            raise LessonWorkbookError(f"File giáo án tối đa {MAX_LESSON_ROWS} dòng.")
    if not parsed:
        raise LessonWorkbookError("File chưa có dòng bài giảng để nhập.")
    return safe_name, parsed
