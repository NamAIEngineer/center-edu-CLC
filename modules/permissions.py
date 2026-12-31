"""Single route/action policy shared by the HTTP shell and the SPA.

The policy is intentionally explicit.  Empty data, failed APIs, or renderer
errors never grant or deny a route.  The browser receives this sanitized
projection from ``/api/auth/me`` and uses it for navigation only; server
checks remain authoritative for every mutation.
"""

from __future__ import annotations

from dataclasses import dataclass
from fnmatch import fnmatch
from typing import Any


STAFF_PERMISSION_GROUPS = (
    "Quản lý khách hàng tiềm năng",
    "Hỗ trợ khách hàng",
    "Quản lý tài chính",
    "Nhân viên sale",
    "Quản lý trung tâm",
    "Giám đốc trung tâm",
    "Quản lý đào tạo",
    "Đào tạo không ghi danh",
    "Giáo viên",
)


@dataclass(frozen=True)
class RolePolicy:
    routes: tuple[str, ...]
    actions: tuple[str, ...]
    denied_routes: tuple[str, ...] = ()


_TEACHER_READ_ROUTES = (
    "/", "/dashboard/training", "/change_profile",
    "/training/*", "/report/training/*", "/report/teacher/*",
)

_STAFF_COMMON = ("/", "/change_profile")
_TRAINING_FINANCIAL_REPORTS = ("/report/training/tuition_class/index", "/report/training/reserve_training/index")
_STAFF_GROUP_ROUTES = {
    # Sales can return a prospect to the raw-customer queue as part of the
    # authorized CRM/care workflow. Keep the grant limited to that screen;
    # it does not expose the rest of the CRM manager surface.
    "Nhân viên sale": ("/sale/*", "/callcenter/*", "/dashboard/sale", "/crm/customer/raw"),
    "Quản lý tài chính": ("/finance/*", "/dashboard/finance", "/report/finance/*", "/crm/discount", "/crm/packet", *_TRAINING_FINANCIAL_REPORTS),
    "Quản lý đào tạo": (
        "/training/*", "/dashboard/training", "/report/training/*", "/report/teacher/*",
        "/survey*", "/setup/classroom", "/setup/facility", "/setup/daily-evaluation",
        "/setup/criteria", "/center/holiday/index", "/center/student/index",
        "/center/teacher", "/center/parent/index",
        "/center/app-management",
    ),
    "Quản lý trung tâm": ("/center/*", "/setup/*", "/tenant/*", "/report/center/*", "/survey*"),
    "Giám đốc trung tâm": ("/finance/bill/index",),
    "Quản lý khách hàng tiềm năng": ("/crm/*", "/dashboard/crm", "/report/crm/*"),
    "Hỗ trợ khách hàng": ("/cso/*", "/report/crm/customer_care*"),
    "Đào tạo không ghi danh": ("/training/*", "/dashboard/training", "/report/training/*"),
    # A teacher-capable staff account shares the existing teacher screens.
    # API authorization narrows the data and writes to assigned classes and
    # sessions; this route entry only makes those screens discoverable.
    "Giáo viên": _TEACHER_READ_ROUTES,
}
_ENROLLMENT_ROUTES = ("/training/pending_enrollment/*", "/training/class_enroll_trail_wait")

_POLICIES = {
    "ADMIN": RolePolicy(("*",), ("read", "create", "update", "delete", "import", "export")),
    "TEACHER": RolePolicy(_TEACHER_READ_ROUTES, ("read",), _TRAINING_FINANCIAL_REPORTS),
    "STUDENT": RolePolicy(
        ("/", "/dashboard/training", "/change_profile", "/training/*", "/report/training/attendance"),
        ("read",), ("/training/attendance/departure",),
    ),
    # Parent screens use a dedicated child-scoped portal and API allowlist;
    # they do not inherit the generic training, student, or staff routes.
    "PARENT": RolePolicy(("/parent/home",), ("read",)),
    # Branch managers receive only the screens whose backend scope is proven.
    # In particular, do not expose call-center, finance, setup, teacher, report,
    # or generic generated-screen routes until their row scope is implemented.
    "BRANCH_MANAGER": RolePolicy(
        ("/", "/dashboard/training", "/change_profile", "/center/student/index", "/training/class", "/training/class/create"),
        ("read", "create", "update", "import", "export"),
    ),
}


def policy_for_role(role: str | None, groups: tuple[str, ...] | list[str] = ()) -> dict[str, list[str]]:
    normalized = str(role or "").upper()
    if normalized == "STAFF":
        valid_groups = set(groups) & set(STAFF_PERMISSION_GROUPS)
        routes = list(_STAFF_COMMON)
        for group in STAFF_PERMISSION_GROUPS:
            if group in valid_groups:
                routes.extend(_STAFF_GROUP_ROUTES[group])
        denied = []
        if "Quản lý trung tâm" not in valid_groups:
            denied.append("/center/manager/index")
        if "Quản lý tài chính" not in valid_groups:
            denied.extend(_TRAINING_FINANCIAL_REPORTS)
        if "Đào tạo không ghi danh" in valid_groups and "Quản lý đào tạo" not in valid_groups:
            denied.extend(_ENROLLMENT_ROUTES)
        actions = (
            ("read",) if valid_groups == {"Giáo viên"}
            else ("read", "create", "update", "delete", "import", "export") if valid_groups
            else ("read",)
        )
        policy = RolePolicy(tuple(dict.fromkeys(routes)), actions, tuple(denied))
    else:
        policy = _POLICIES.get(normalized, RolePolicy((), ()))
    return {"allowed_routes": list(policy.routes), "allowed_actions": list(policy.actions),
            "denied_routes": list(policy.denied_routes)}


def route_allowed(role: str | None, route: str, groups: tuple[str, ...] | list[str] = ()) -> bool:
    route = str(route or "/").split("?", 1)[0] or "/"
    policy = policy_for_role(role, groups)
    if any(pattern == "*" or fnmatch(route, pattern) for pattern in policy["denied_routes"]):
        return False
    for pattern in policy["allowed_routes"]:
        if pattern == "*" or fnmatch(route, pattern):
            return True
    return False


def action_allowed(role: str | None, action: str, groups: tuple[str, ...] | list[str] = ()) -> bool:
    return str(action or "read").lower() in set(policy_for_role(role, groups)["allowed_actions"])


def sanitized_policy(role: str | None, groups: tuple[str, ...] | list[str] = ()) -> dict[str, Any]:
    return policy_for_role(role, groups)


__all__ = ["RolePolicy", "STAFF_PERMISSION_GROUPS", "policy_for_role", "route_allowed", "action_allowed", "sanitized_policy"]
