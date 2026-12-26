"""A project, a book or a chapter as a PDF, laid out as the Preview lays it out (the book's preview formatting: font, size, style, alignment, line
spacing, indent and paragraph spacing), with a title page, a contents page that links to each chapter, page numbers and the author's footnotes.

The desk (roadmap D9). Bold and italic in the text (`inline_marks.py`) are set as such. Asked for on the book's own page (`page_size` "book"),
the PDF follows the page the writer set up in Read (`PreviewFormat.page`): its size and margins (one margin for both sides, the mean of the
inside and the outside, since a paragraph that runs over a page keeps its left edge), how a chapter opens, the running heads and where the page
number is. A book's front and back pages (`PreviewFormat.matter`: copyright, dedication, about the author) are set whenever it has them.

Any script prints: the text is set in fonts that come with the app (`app/fonts`, Noto under the SIL Open Font License; see its README), fpdf2
embeds only the glyphs used, takes what the book's font lacks from the symbol, emoji and script fonts in turn, and shapes Arabic, Hebrew and Indic
text with HarfBuzz (uharfbuzz)."""

from __future__ import annotations

import colorsys
import math
import sys
from datetime import date
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING, Literal

from .export_content import AboutAuthor, Chapter, ExportDoc, MarginFlag, OutlineNodeNotFoundError, collect
from .inline_marks import Run, runs
from .schema import BookMatter, PageSetup, PreviewFormat

if TYPE_CHECKING:  # fpdf2 (with its font and image libraries) takes about 300 ms to import: only an export needs it
    from fpdf import FPDF
    from fpdf.outline import OutlineSection

__all__ = ["PdfOptions", "build_pdf", "build_book_pdf", "build_chapter_pdf", "OutlineNodeNotFoundError", "FONT_DIR"]

# Next to the app's code, or in the packaged app (scriblr.spec bundles them as app/fonts).
FONT_DIR = (Path(sys._MEIPASS) / "app" if hasattr(sys, "_MEIPASS") else Path(__file__).resolve().parent.parent) / "fonts"  # type: ignore[attr-defined]

# "book": the page the writer set up in Read (the first book's), with all that goes with it.
PageSize = Literal["6x9", "a5", "letter", "a4", "book"]
PAGE_SIZES: dict[str, tuple[float, float]] = {
    "6x9": (152.4, 228.6), "a5": (148.0, 210.0), "letter": (215.9, 279.4), "a4": (210.0, 297.0),
    "5x8": (127.0, 203.2), "5.25x8": (133.35, 203.2), "5.5x8.5": (139.7, 215.9),
}
MARGINS: dict[str, float] = {"6x9": 16.0, "a5": 16.0, "letter": 25.4, "a4": 25.0}
# The margins a set-up page has when none is said, in inches (as the Read view's: frontend lib/desk/readPages.ts `marginsOf`).
SHEET_MARGINS = {"inside": 1.0, "outside": 1.0, "top": 1.0, "bottom": 1.0}
TRADE_MARGINS = {"inside": 0.8, "outside": 0.6, "top": 0.7, "bottom": 0.8}
MM_PER_IN = 25.4
MM_PER_PT = 25.4 / 72
PT_PER_PX = 0.75  # the preview's sizes are CSS pixels
SUPERSCRIPT = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
LRM = "‎"  # LEFT-TO-RIGHT MARK: makes a paragraph run left to right

# The book's three families in their four styles (the mono family has no italics: its upright is used).
FAMILIES: dict[str, dict[str, str]] = {
    "serif": {"": "NotoSerif-Regular.ttf", "B": "NotoSerif-Bold.ttf", "I": "NotoSerif-Italic.ttf", "BI": "NotoSerif-BoldItalic.ttf"},
    "sans": {"": "NotoSans-Regular.ttf", "B": "NotoSans-Bold.ttf", "I": "NotoSans-Italic.ttf", "BI": "NotoSans-BoldItalic.ttf"},
    "mono": {"": "NotoSansMono-Regular.ttf", "B": "NotoSansMono-Bold.ttf", "I": "NotoSansMono-Regular.ttf", "BI": "NotoSansMono-Bold.ttf"},
}
# What the book's font lacks is looked for in these, in this order: the script fonts first (the maths font also has the Arabic letters, for
# Arabic maths, and would take them), then symbols, maths and emoji, then CJK, whose Han characters are drawn from the Simplified Chinese font first.
FALLBACKS: list[tuple[str, dict[str, str]]] = [
    ("arabic", {"": "NotoNaskhArabic-Regular.ttf", "B": "NotoNaskhArabic-Bold.ttf"}),
    ("hebrew", {"": "NotoSerifHebrew-Regular.ttf", "B": "NotoSerifHebrew-Bold.ttf"}),
    ("devanagari", {"": "NotoSerifDevanagari-Regular.ttf", "B": "NotoSerifDevanagari-Bold.ttf"}),
    ("thai", {"": "NotoSerifThai-Regular.ttf", "B": "NotoSerifThai-Bold.ttf"}),
    ("symbols", {"": "NotoSansSymbols2-Regular.ttf"}),
    ("math", {"": "NotoSansMath-Regular.ttf"}),
    ("emoji", {"": "NotoEmoji-Regular.ttf"}),
    ("cjk-sc", {"": "NotoSansSC-Regular.ttf"}),
    ("cjk-jp", {"": "NotoSansJP-Regular.ttf"}),
    ("cjk-kr", {"": "NotoSansKR-Regular.ttf"}),
]


@dataclass
class PdfOptions:
    page_size: PageSize = "6x9"
    title_page: bool = True
    contents: bool = True  # only drawn when there is more than one chapter
    footnotes: bool = True
    flags: bool = False  # the open revision flags in the margin, beside the line each starts on


FLAG_SIZE = 6.5  # pt, a margin flag's text


@lru_cache(maxsize=1)
def _pdf_class() -> type:
    from fpdf import FPDF

    class _BookPdf(FPDF):
        # The family of the book being set (the page numbers and contents use it), and how many pages come before page 1 (the front matter).
        body_family = "serif"
        numbered_from = 0
        numbering = False
        # The desk's page (none: the plain one, a number in the middle of the foot): what a running head can say, and whether the page being
        # started is one a chapter opens on (it has no running head, and a number set at the head is at its foot).
        setup: PageSetup | None = None
        head_author = ""
        head_title = ""
        head_chapter = ""
        opening = False
        opened: set[int] = set()

        def _number(self) -> str:
            return str(self.page_no() - self.numbered_from) if self.numbering and self.page_no() > self.numbered_from else ""

        def header(self) -> None:
            if self.opening:
                self.opened = self.opened | {self.page_no()}
                self.opening = False
            setup, number = self.setup, self._number()
            if setup is None or not number or self.page_no() in self.opened:
                return
            right = (self.page_no() - self.numbered_from) % 2 == 1  # page 1 is a right-hand page
            which = setup.runningRight if right else setup.runningLeft
            said = {"author": self.head_author, "title": self.head_title, "chapter": self.head_chapter}.get(which, "")
            at = self.get_y()
            self.set_y(self.t_margin * 0.45)
            self.set_font(self.body_family, "I", 8.5)
            if said:
                self.cell(0, 4, _fit(self, LRM + said, self.epw - 24), align="C")
            if setup.pageNumber == "head-outside":
                self.set_x(self.l_margin)
                self.set_font(self.body_family, "", 8.5)
                self.cell(0, 4, number, align="R" if right else "L")
            self.set_y(at)

        def footer(self) -> None:
            number = self._number()
            if not number:
                return
            setup = self.setup
            where = "foot-centre" if setup is None else setup.pageNumber
            if where == "none" or (where == "head-outside" and self.page_no() not in self.opened):
                return
            right = (self.page_no() - self.numbered_from) % 2 == 1
            self.set_y(-self.b_margin * 0.75)
            self.set_font(self.body_family, size=9)
            self.cell(0, 5, number, align="C" if where != "foot-outside" else "R" if right else "L")

    return _BookPdf


@lru_cache(maxsize=None)
def _cmap(name: str) -> frozenset[int]:
    """The characters a bundled font has (read once a run)."""
    from fontTools.ttLib import TTFont

    with TTFont(str(FONT_DIR / name), lazy=True) as font:
        return frozenset(font.getBestCmap())


def _text_of(doc: ExportDoc, flags: bool = False) -> str:
    parts = [doc.title, doc.project_title, "Contents 0123456789…"]
    for book in doc.books:
        parts.append(book.title)
        for chapter in book.chapters:
            parts.append(chapter.title)
            parts += [p.text for p in chapter.paragraphs]
            parts += [f"{n.title} {n.text}" for n in chapter.footnotes]
            if flags:
                parts += [f"{f.kind.capitalize()} {f.note}" for p in chapter.paragraphs for f in p.flags]
    return "".join(parts)


def _add_fonts(pdf: FPDF, doc: ExportDoc, flags: bool = False) -> None:
    """The families the books are set in, and of the fallback fonts only those the text needs: fpdf2 embeds every font it is given, and the CJK
    fonts alone take a second to read."""
    families = {b.format.fontFamily for b in doc.books} | {pdf.body_family}
    for family in families:
        for style, name in FAMILIES[family].items():
            pdf.add_font(family, style, str(FONT_DIR / name))
    have = frozenset.intersection(*(_cmap(FAMILIES[f][""]) for f in families))
    missing = {ord(c) for c in _text_of(doc, flags) if not c.isspace()} - have
    chosen: list[str] = []
    for name, files in FALLBACKS:
        found = missing & _cmap(files[""])
        if found:
            for style, file in files.items():
                pdf.add_font(name, style, str(FONT_DIR / file))
            chosen.append(name)
            missing -= found
    if chosen:
        pdf.set_fallback_fonts(chosen, exact_match=False)
    pdf.set_text_shaping(True)


def _fit(pdf: FPDF, text: str, width: float) -> str:
    """`text`, cut short with an ellipsis when it is wider than `width` in the current font."""
    if pdf.get_string_width(text) <= width:
        return text
    while text and pdf.get_string_width(text + "…") > width:
        text = text[:-1]
    return text.rstrip() + "…"


def _render_toc(pdf: FPDF, outline: list[OutlineSection]) -> None:
    pdf.set_x(pdf.l_margin)  # the placeholder can leave the cursor at the right
    pdf.set_font(pdf.body_family, "B", 16)
    pdf.cell(0, 10, "Contents", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)
    parts = any(s.level > 0 for s in outline)  # a project: books with their chapters under them
    for section in outline:
        pdf.set_font(pdf.body_family, "B" if parts and section.level == 0 else "", 11)
        link = pdf.add_link(page=section.page_number)
        indent = 6.0 * section.level
        number = str(section.page_number - pdf.numbered_from)
        pdf.set_x(pdf.l_margin + indent)
        pdf.cell(pdf.epw - indent - 12, 7, _fit(pdf, section.name, pdf.epw - indent - 14), link=link)
        pdf.cell(12, 7, number, align="R", link=link, new_x="LMARGIN", new_y="NEXT")


def _flag_colour(hue: int | None) -> tuple[int, int, int]:
    """A margin flag's colour: the book's hue, deep enough to read on white (28, the app's own hue, when the book has none)."""
    r, g, b = colorsys.hls_to_rgb(((28 if hue is None else hue) % 360) / 360, 0.32, 0.55)
    return round(r * 255), round(g * 255), round(b * 255)


def _line_of(lines: list[str], text: str, offset: int) -> int:
    """Which of a paragraph's laid-out lines the character at `offset` of its text is on."""
    index, at = 0, 0
    for i, line in enumerate(lines):
        bare = line.replace(LRM, "").strip()
        if not bare:
            continue
        found = text.find(bare, at)
        if found < 0:  # the layout changed the text: estimate from where the character sits in it
            return min(len(lines) - 1, len(lines) * offset // max(1, len(text)))
        if found > offset:
            break
        index, at = i, found + len(bare)
    return index


def _place(pdf: FPDF, page: int, y: float, line: float, index: int) -> tuple[int, float]:
    """The page and height of a paragraph's line `index`, the paragraph starting at `y` on `page`: multi_cell turns the page before any line
    that would cross the bottom margin."""
    for i in range(index + 1):
        if y + line > pdf.page_break_trigger:
            page, y = page + 1, pdf.t_margin
        if i < index:
            y += line
    return page, y


def _draw_flags(pdf: FPDF, marks: list[tuple[int, float, MarginFlag]], line: float, colour: tuple[int, int, int]) -> None:
    """Each flag in the right margin: a rule beside its line, its kind and the start of its note. Drawn after the paragraph, going back to the
    page it started on; flags on nearby lines stack downwards."""
    here, y_here, bottom_margin = pdf.page, pdf.y, pdf.b_margin
    pdf.set_auto_page_break(False)
    x = pdf.w - pdf.r_margin + 2.5
    width = pdf.r_margin - 4.5
    label = FLAG_SIZE * 1.25 * MM_PER_PT
    below: dict[int, float] = {}
    pdf.set_draw_color(*colour)
    pdf.set_text_color(*colour)
    pdf.set_line_width(0.5)
    for page, y, flag in marks:
        pdf.page = page
        pdf.line(x - 1.2, y + 0.4, x - 1.2, y + line - 0.4)
        top = min(max(y, below.get(page, 0.0)), pdf.h - 2 * label - 2)
        pdf.set_font(pdf.body_family, "B", FLAG_SIZE)
        pdf.set_xy(x, top)
        pdf.cell(width, label, _fit(pdf, flag.kind.capitalize(), width))
        rows = 1
        if flag.note.strip():
            pdf.set_font(pdf.body_family, "", FLAG_SIZE)
            pdf.set_xy(x, top + label)
            pdf.cell(width, label, _fit(pdf, LRM + " ".join(flag.note.split()), width))
            rows = 2
        below[page] = top + rows * label + 0.8
    pdf.page = here
    pdf.set_xy(pdf.l_margin, y_here)
    pdf.set_draw_color(0)
    pdf.set_text_color(0)
    pdf.set_line_width(0.2)
    pdf.set_auto_page_break(True, bottom_margin)


def _style(fmt: PreviewFormat) -> str:
    return ("B" if fmt.fontWeight == "bold" else "") + ("I" if fmt.fontStyle == "italic" else "")


_MARKERS = ("**", "__", "~~", "--")


def _escaped(text: str) -> str:
    """Words as fpdf2's markdown takes them literally: what it would read as a marker is escaped."""
    for marker in _MARKERS:
        text = text.replace(marker, "\\" + marker)
    return text


def _markdown(parts: list[Run]) -> str:
    """A paragraph's runs (inline_marks.py) in fpdf2's own markup: `**bold**`, `__italic__`. A switch flips the style the paragraph is set in, so
    italic words in an italic quotation come out upright, as they are printed."""
    out: list[str] = []
    for run in parts:
        words = _escaped(run.text)
        if run.italic:
            words = f"__{words}__"
        if run.bold:
            words = f"**{words}**"
        out.append(words)
    return "".join(out)


def _styled(text: str) -> tuple[str, str | None]:
    """A paragraph's words as a reader sees them, and, when some are bold or italic, the same in fpdf2's markup (else none)."""
    if "*" not in text:
        return text, None
    parts = runs(text)
    words = "".join(run.text for run in parts)
    return words, _markdown(parts) if any(run.bold or run.italic for run in parts) else None


def _chapter(pdf: FPDF, chapter: Chapter, fmt: PreviewFormat, level: int, footnotes: bool, flags: bool = False, hue: int | None = None) -> None:
    family = fmt.fontFamily
    size = fmt.fontSize * PT_PER_PX
    heading = f"Chapter {chapter.number}"
    pdf.start_section(f"{heading}: {chapter.title}" if chapter.title else heading, level=level)
    setup: PageSetup | None = pdf.setup
    if setup is None:
        pdf.ln(14)
        pdf.set_font(family, "", size * 0.75)
        pdf.set_char_spacing(1)
        pdf.cell(0, 6, heading.upper(), new_x="LMARGIN", new_y="NEXT")
        pdf.set_char_spacing(0)
        if chapter.title:
            pdf.set_font(family, "B", 30 * PT_PER_PX)
            pdf.multi_cell(0, 30 * PT_PER_PX * MM_PER_PT * 1.25, LRM + chapter.title, new_x="LMARGIN", new_y="NEXT")
    else:
        # The page as it is set up: how far down the heading sits (on a page the chapter opens), and what it says, in the middle.
        text_height = pdf.h - pdf.t_margin - pdf.b_margin
        if setup.chapterNewPage and setup.chapterSink != "top":
            pdf.set_y(pdf.t_margin + text_height / (2 if setup.chapterSink == "half" else 3))
        else:
            pdf.ln(10)
        only_number = setup.chapterHead == "number" or not chapter.title
        if setup.chapterHead != "title" or not chapter.title:
            pdf.set_font(family, "", size * (1.2 if only_number else 0.75))
            pdf.set_char_spacing(1)
            pdf.cell(0, 8 if only_number else 6, heading.upper(), align="C", new_x="LMARGIN", new_y="NEXT")
            pdf.set_char_spacing(0)
        if chapter.title and setup.chapterHead != "number":
            pdf.set_font(family, "B", 24 * PT_PER_PX)
            pdf.multi_cell(0, 24 * PT_PER_PX * MM_PER_PT * 1.3, LRM + chapter.title, align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(8)
    if not chapter.paragraphs:
        return
    # Each paragraph is one multi_cell: fpdf2 orders right-to-left runs correctly there (its text_columns turns a mixed paragraph backwards). So
    # the indent is the preview's own measure, that many spaces of the font (no-break, so they are kept), and a footnote's number is written
    # in superscript digits after its sentence. A paragraph runs left to right, as the Preview's page does, whatever script it opens with: the
    # left-to-right mark it starts with says so (the Arabic or Hebrew in it still reads right to left).
    pdf.set_font(family, _style(fmt), size)
    line = size * fmt.lineSpacing * MM_PER_PT
    gap = fmt.paragraphSpacing * size * MM_PER_PT
    align = "J" if fmt.textAlign == "justify" else "L"
    colour = _flag_colour(hue)
    for paragraph in chapter.paragraphs:
        if paragraph.kind == "break":
            pdf.ln(line * 0.4)
            pdf.cell(0, line, "* * *", align="C", new_x="LMARGIN", new_y="NEXT")
            pdf.ln(line * 0.4 + gap)
            continue
        # A heading in the text stands out to the left, a quotation in from both sides; neither is indented.
        inset = 10.0 if paragraph.kind == "quote" else 0.0
        if paragraph.kind == "heading":
            pdf.ln(line * 0.5)
            pdf.set_font(family, "B", size * 1.2)
        elif paragraph.kind == "quote":
            pdf.set_font(family, "BI" if fmt.fontWeight == "bold" else "I", size)
            pdf.set_x(pdf.l_margin + inset)
        indent = LRM + " " * (fmt.paragraphIndentSpaces if paragraph.kind == "body" else 0)
        parts: list[str] = []
        starts: list[int] = []  # where each sentence starts in the paragraph's text
        for sentence, notes in paragraph.sentences:
            starts.append(len(indent) + sum(len(part) for part in parts))
            words = sentence.rstrip()
            parts.append(words)
            if footnotes and notes:
                parts.append(",".join(str(n) for n in notes).translate(SUPERSCRIPT))
            parts.append(sentence[len(words):])
        text = indent + "".join(parts).strip()
        # Bold and italic words (the desk): the paragraph is set from its runs. A heading in the text is bold already: its words alone.
        text, styled = _styled(text)
        if paragraph.kind == "heading":
            styled = None
        marks: list[tuple[int, float, MarginFlag]] = []
        if flags and paragraph.flags:
            from fpdf.enums import MethodReturnValue

            lines = pdf.multi_cell(pdf.epw - 2 * inset, line, text, align=align, dry_run=True, output=MethodReturnValue.LINES)
            for flag in paragraph.flags:
                offset = starts[flag.sentence] if flag.sentence < len(starts) else 0
                marks.append((*_place(pdf, pdf.page, pdf.y, line, _line_of(lines, text, offset)), flag))
        pdf.multi_cell(
            pdf.epw - 2 * inset, line, styled if styled is not None else text, align="L" if paragraph.kind == "heading" else align,
            new_x="LMARGIN", new_y="NEXT", markdown=styled is not None,
        )
        if paragraph.kind != "body":
            pdf.set_font(family, _style(fmt), size)
        if marks:
            _draw_flags(pdf, marks, line, colour)
            pdf.set_font(family, _style(fmt), size)
        if gap:
            pdf.ln(gap)
    if footnotes and chapter.footnotes:
        pdf.ln(6)
        pdf.set_draw_color(150)
        pdf.line(pdf.l_margin, pdf.y, pdf.l_margin + pdf.epw / 3, pdf.y)
        pdf.ln(3)
        note_size = size * 0.8
        note_line = note_size * 1.4 * MM_PER_PT
        for note in chapter.footnotes:
            if not note.title:  # the bookcase's footnotes are words alone
                pdf.set_font(family, "", note_size)
                pdf.multi_cell(0, note_line, f"{LRM}{note.number}. {note.text}", new_x="LMARGIN", new_y="NEXT")
                pdf.ln(1.5)
                continue
            pdf.set_font(family, "B", note_size)
            pdf.multi_cell(0, note_line, f"{LRM}{note.number}. {note.title}", new_x="LMARGIN", new_y="NEXT")
            if note.text:
                pdf.set_font(family, "", note_size)
                pdf.set_x(pdf.l_margin + 5)
                pdf.multi_cell(pdf.epw - 5, note_line, LRM + note.text, new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1.5)


def build_pdf(doc: ExportDoc, options: PdfOptions | None = None) -> bytes:
    opts = options or PdfOptions()
    first = doc.books[0].format if doc.books else PreviewFormat()
    setup: PageSetup | None = (first.page or PageSetup()) if opts.page_size == "book" else None
    matter: BookMatter | None = first.matter
    if setup is None:
        pdf = _pdf_class()(unit="mm", format=PAGE_SIZES[opts.page_size])
        margin = MARGINS[opts.page_size]
        pdf.set_margins(margin, margin, margin)
        pdf.set_auto_page_break(True, margin)
    else:
        pdf = _pdf_class()(unit="mm", format=PAGE_SIZES[setup.size])
        given = SHEET_MARGINS if setup.size in ("a4", "letter") else TRADE_MARGINS
        inside, outside = (setup.marginInside or given["inside"]) * MM_PER_IN, (setup.marginOutside or given["outside"]) * MM_PER_IN
        top, bottom = (setup.marginTop or given["top"]) * MM_PER_IN, (setup.marginBottom or given["bottom"]) * MM_PER_IN
        margin = (inside + outside) / 2
        pdf.set_margins(margin, top, margin)
        pdf.set_auto_page_break(True, bottom)
        pdf.setup = setup
        pdf.head_author = doc.author
        pdf.head_title = doc.title or "Untitled"
    pdf.body_family = first.fontFamily
    _add_fonts(pdf, doc, opts.flags)
    pdf.set_title(doc.title or "Untitled")
    if doc.author:
        pdf.set_author(doc.author)
    pdf.set_creator("Scriblr")
    pdf.set_lang("en")

    if opts.title_page:
        pdf.add_page()
        pdf.set_y(pdf.h * 0.32)
        pdf.set_font(pdf.body_family, "B", 26)
        pdf.multi_cell(0, 12, doc.title or "Untitled", align="C", new_x="LMARGIN", new_y="NEXT")
        subtitle = doc.project_title if doc.scope == "book" else (doc.books[0].title if doc.scope == "chapter" and doc.books else "")
        if subtitle and subtitle != doc.title:
            pdf.ln(6)
            pdf.set_font(pdf.body_family, "", 14)
            pdf.multi_cell(0, 8, subtitle, align="C", new_x="LMARGIN", new_y="NEXT")
        if doc.author:
            pdf.ln(14)
            pdf.set_font(pdf.body_family, "", 13)
            pdf.multi_cell(0, 8, doc.author, align="C", new_x="LMARGIN", new_y="NEXT")
    if matter is not None and matter.copyright:
        _words_page(pdf, matter.copyrightText.strip() or f"Copyright \u00a9 {date.today().year}{' ' + doc.author if doc.author else ''}", at="foot", size=8.5)
    if matter is not None and matter.dedication and matter.dedicationText.strip():
        _words_page(pdf, matter.dedicationText.strip(), at="third", size=12, style="I", align="C")
    if doc.about is not None and doc.about_at == "front":
        _about_page(pdf, doc.about)

    chapters = sum(len(b.chapters) for b in doc.books)
    fresh = False  # whether the cursor is on an empty page already (the contents placeholder leaves it so)
    if opts.contents and chapters > 1:
        entries = chapters + (len(doc.books) if doc.scope == "project" else 0)
        per_page = max(10, int((pdf.h - 2 * margin - 20) / 7))
        pdf.add_page()
        pdf.insert_toc_placeholder(_render_toc, pages=max(1, math.ceil(entries / per_page)), allow_extra_pages=True)
        fresh = True
    pdf.numbered_from = pdf.page - (1 if fresh else 0)
    pdf.numbering = True

    for book in doc.books:
        level = 0
        if doc.scope == "project":
            if not fresh:
                pdf.add_page()
            fresh = False
            pdf.body_family = book.format.fontFamily
            pdf.start_section(book.title or "Untitled", level=0)
            pdf.set_y(pdf.h * 0.32)
            pdf.set_font(book.format.fontFamily, "B", 22)
            pdf.multi_cell(0, 10, book.title or "Untitled", align="C", new_x="LMARGIN", new_y="NEXT")
            level = 1
        for chapter in book.chapters:
            pdf.head_chapter = chapter.title or f"Chapter {chapter.number}"
            # (A chapter that does not open a page goes on under the one before, when the page is set up so.)
            if not fresh and (setup is None or setup.chapterNewPage or pdf.page == 0 or pdf.page <= pdf.numbered_from):
                pdf.opening = True
                pdf.add_page()
            elif not fresh:
                pdf.ln(12)
            else:
                pdf.opened = pdf.opened | {pdf.page}
            fresh = False
            pdf.body_family = book.format.fontFamily
            _chapter(pdf, chapter, book.format, level, opts.footnotes, opts.flags, book.hue)
    if doc.about is not None and doc.about_at == "end":
        _about_page(pdf, doc.about)
    elif matter is not None and matter.about and matter.aboutText.strip():
        # (Its own words for the page, when the author's profile gives none.)
        _about_page(pdf, AboutAuthor(name=doc.author, bio=matter.aboutText.strip(), links=[]))
    if pdf.page == 0:
        pdf.add_page()
    return bytes(pdf.output())


def _words_page(pdf, words: str, at: str, size: float, style: str = "", align: str = "L") -> None:
    """A front page of words alone (the copyright page at the foot, the dedication a third of the way down)."""
    pdf.add_page()
    paragraphs = [p.strip() for p in words.split("\n\n") if p.strip()]
    line = size * 1.5 * MM_PER_PT
    pdf.set_font(pdf.body_family, style, size)
    if at == "foot":
        pdf.set_y(max(pdf.t_margin, pdf.h - pdf.b_margin - len(paragraphs) * line * 2.5))
    else:
        pdf.set_y(pdf.h / 3)
    for paragraph in paragraphs:
        pdf.multi_cell(0, line, LRM + " ".join(paragraph.split("\n")), align=align, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(line * 0.6)


def _about_page(pdf, about: AboutAuthor) -> None:
    """About the author: the name, the bio and the links, on a page of their own."""
    pdf.add_page()
    pdf.set_y(pdf.h * 0.2)
    pdf.set_font(pdf.body_family, "B", 16)
    pdf.multi_cell(0, 9, "About the author", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)
    if about.name:
        pdf.set_font(pdf.body_family, "B", 12)
        pdf.multi_cell(0, 7, about.name, align="C", new_x="LMARGIN", new_y="NEXT")
    if about.bio:
        pdf.ln(4)
        pdf.set_font(pdf.body_family, "", 11)
        pdf.multi_cell(0, 6, about.bio, new_x="LMARGIN", new_y="NEXT")
    if about.links:
        pdf.ln(4)
        pdf.set_font(pdf.body_family, "", 10)
        for name, url in about.links:
            pdf.multi_cell(0, 6, f"{name}: {url}" if name else url, new_x="LMARGIN", new_y="NEXT")


def build_book_pdf(root: Path, project_id: str, book_id: str) -> tuple[bytes, str]:
    doc = collect(root, project_id, "book", book_id)
    return build_pdf(doc), doc.title


def build_chapter_pdf(root: Path, project_id: str, chapter_id: str) -> tuple[bytes, str]:
    doc = collect(root, project_id, "chapter", chapter_id)
    return build_pdf(doc), doc.title
