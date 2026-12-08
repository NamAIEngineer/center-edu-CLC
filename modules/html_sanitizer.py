"""Small allowlist sanitizer for user-authored rich text stored as HTML."""

from __future__ import annotations

from html import escape
from html.parser import HTMLParser
from urllib.parse import urlsplit


_ALLOWED_TAGS = frozenset({
    "a", "b", "blockquote", "br", "div", "em", "h1", "h2", "h3", "h4",
    "hr", "i", "li", "ol", "p", "span", "s", "strike", "strong", "sub", "sup", "table",
    "tbody", "td", "th", "thead", "tr", "u", "ul",
})
_VOID_TAGS = frozenset({"br", "hr"})
_DROP_CONTENT_TAGS = frozenset({"iframe", "math", "object", "script", "style", "svg", "template"})


def _safe_href(value: str) -> bool:
    compact = "".join(char for char in value if ord(char) > 0x20 and ord(char) != 0x7F)
    scheme = urlsplit(compact).scheme.casefold()
    return not scheme or scheme in {"http", "https"}


class _RichTextParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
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


def sanitize_rich_text(value: str) -> str:
    """Keep basic formatting and safe links; discard active content and attributes."""
    parser = _RichTextParser()
    parser.feed(value)
    return parser.finish()


__all__ = ["sanitize_rich_text"]
