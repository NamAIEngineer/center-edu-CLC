"""Calendar and wall-clock helpers for the Vietnam-based center runtime."""

from __future__ import annotations

from datetime import date, datetime
from zoneinfo import ZoneInfo

CENTER_TIMEZONE = ZoneInfo("Asia/Ho_Chi_Minh")


def center_now() -> datetime:
    """Return the current center-local wall clock, independent of host TZ."""
    return datetime.now(CENTER_TIMEZONE)


def center_today() -> date:
    """Return today's date on the center's Vietnam business calendar."""
    return center_now().date()


__all__ = ["CENTER_TIMEZONE", "center_now", "center_today"]
