"""Small allowlist sanitizer for user-authored rich text stored as HTML."""

from __future__ import annotations

import base64
import binascii
from html import escape
from html.parser import HTMLParser
import re
from urllib.parse import urlsplit


_ALLOWED_TAGS = frozenset({
    "a", "b", "blockquote", "br", "div", "em", "h1", "h2", "h3", "h4",
    "hr", "i", "li", "ol", "p", "span", "s", "strike", "strong", "sub", "sup", "table",
    "tbody", "td", "th", "thead", "tr", "u", "ul", "img",
})
_VOID_TAGS = frozenset({"br", "hr", "img"})
_DROP_CONTENT_TAGS = frozenset({"iframe", "math", "object", "script", "style", "svg", "template"})
_MAX_INLINE_IMAGE_BYTES = 256 * 1024
_DATA_IMAGE = re.compile(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})\Z", re.IGNORECASE)


def _safe_href(value: str) -> bool:
    compact = "".join(char for char in value if ord(char) > 0x20 and ord(char) != 0x7F)
    scheme = urlsplit(compact).scheme.casefold()
    return not scheme or scheme in {"http", "https"}


def _safe_inline_image(value: str) -> str | None:
    if len(value) > 4 * ((_MAX_INLINE_IMAGE_BYTES + 2) // 3) + 64:
        return None
    match = _DATA_IMAGE.fullmatch(value)
    if match is None:
        return None
    image_type = match.group(1).lower()
    try:
        data = base64.b64decode(match.group(2), validate=True)
    except (binascii.Error, ValueError):
        return None
    if not data or len(data) > _MAX_INLINE_IMAGE_BYTES:
        return None
    signatures = {
        "png": data.startswith(b"\x89PNG\r\n\x1a\n"),
        "jpeg": data.startswith(b"\xff\xd8\xff"),
        "webp": data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    }
    if not signatures[image_type]:
        return None
    return f"data:image/{image_type};base64,{base64.b64encode(data).decode('ascii')}"


class _RichTextParser(HTMLParser):
    def __init__(self, *, allow_inline_images: bool = False) -> None:
        super().__init__(convert_charrefs=True)
        self.allow_inline_images = allow_inline_images
        self.parts: list[str] = []
        self.open_tags: list[str] = []
        self.drop_tags: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.casefold()
        if self.drop_tags:
            if tag in _DROP_CONTENT_TAGS:
                self.drop_tags.append(tag)
            return
        if tag in _DROP_CONTENT_TAGS:
            self.drop_tags.append(tag)
            return
        if tag not in _ALLOWED_TAGS:
            return

        if tag == "img":
            if not self.allow_inline_images:
                return
            attrs_by_name = {key.casefold(): value for key, value in attrs if value is not None}
            src = _safe_inline_image(str(attrs_by_name.get("src") or ""))
            if src is None:
                return
            alt = "".join(char for char in str(attrs_by_name.get("alt") or "") if ord(char) >= 0x20 and ord(char) != 0x7F)[:200]
            self.parts.append(
                f'<img src="{escape(src, quote=True)}" alt="{escape(alt, quote=True)}" '
                'loading="lazy" referrerpolicy="no-referrer">'
            )
            return

        safe_attrs: list[str] = []
        if tag == "a":
            href = next((value for key, value in attrs if key.casefold() == "href" and value is not None), None)
            if href is not None and _safe_href(href):
                safe_attrs.append(f' href="{escape(href, quote=True)}"')
                safe_attrs.append(' rel="noopener noreferrer"')
        self.parts.append(f"<{tag}{''.join(safe_attrs)}>")
        if tag not in _VOID_TAGS:
            self.open_tags.append(tag)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.casefold()
        if self.drop_tags:
            if tag == self.drop_tags[-1]:
                self.drop_tags.pop()
            return
        if tag not in _ALLOWED_TAGS or tag in _VOID_TAGS or tag not in self.open_tags:
            return
        while self.open_tags:
            opened = self.open_tags.pop()
            self.parts.append(f"</{opened}>")
            if opened == tag:
                break

    def handle_data(self, data: str) -> None:
        if not self.drop_tags:
            self.parts.append(escape(data, quote=False))

    def finish(self) -> str:
        self.close()
        while self.open_tags:
            self.parts.append(f"</{self.open_tags.pop()}>")
        return "".join(self.parts)


def sanitize_rich_text(value: str, *, allow_inline_images: bool = False) -> str:
    """Keep basic formatting and safe links; images are opt-in and must be bounded raster data URLs."""
    parser = _RichTextParser(allow_inline_images=allow_inline_images)
    parser.feed(value)
    return parser.finish()


__all__ = ["sanitize_rich_text"]
