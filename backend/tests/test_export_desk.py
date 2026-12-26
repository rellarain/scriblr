"""What the exports take from the desk (the Writer as a desk, D9): bold and italic words, the page as it is set up in Read, and a book's front
and back pages."""
import io
import re
import zipfile
import zlib

from app.storage.epub_export import EpubOptions, _chapter_body, build_epub
from app.storage.export_content import Book, Chapter, ExportDoc, Footnote, Paragraph, split_sentences
from app.storage.pdf_export import PdfOptions, _styled, build_pdf
from app.storage.schema import BookMatter, PageSetup, PreviewFormat

BARE = dict(title_page=False, contents=False)


def _paragraph(text: str) -> Paragraph:
    return Paragraph([(s, []) for s in split_sentences(text)], [])


def _doc(texts: list[str], fmt: PreviewFormat | None = None, chapters: int = 1, title: str = "") -> ExportDoc:
    book = Book("b", "The Lantern Road", "", 210, fmt or PreviewFormat(), [Chapter(f"c{i + 1}", i + 1, title, [_paragraph(t) for t in texts]) for i in range(chapters)])
    return ExportDoc("p", "Harbour Lights", "book", "The Lantern Road", [book], author="Jordan Ellis")


def _fonts(pdf: bytes) -> set[str]:
    """The fonts a PDF's pages are set in (each as its name in the page: /F1, /F2), read from the pages' own instructions."""
    used: set[str] = set()
    for stream in re.findall(rb"stream\r?\n(.*?)\r?\nendstream", pdf, re.S):
        try:
            text = zlib.decompress(stream)
        except zlib.error:
            continue
        used |= {m.decode() for m in re.findall(rb"/(F\d+) [\d.]+ Tf", text)}
    return used


def _pages(pdf: bytes) -> int:
    return len(re.findall(rb"/Type /Page\b", pdf))


# ---- bold and italic


def test_a_paragraph_is_read_into_the_pdfs_own_markup() -> None:
    assert _styled("She said no.") == ("She said no.", None)
    assert _styled("She said **no**. *He left.*") == ("She said no. He left.", "She said **no**. __He left.__")
    assert _styled("***All of it***") == ("All of it", "**__All of it__**")
    # An asterisk that is not a switch is text, and so is one written as itself: nothing is styled.
    assert _styled("5 * 3 is 15") == ("5 * 3 is 15", None)
    assert _styled("a \\* b") == ("a * b", None)
    # What the PDF's markup would read as a marker is kept as the words it is.
    assert _styled("*well* -- so__so") == ("well -- so__so", "__well__ \\-- so\\__so")


def test_bold_and_italic_words_are_set_in_their_fonts() -> None:
    plain = build_pdf(_doc(["She said no. He left."]), PdfOptions(**BARE))
    styled = build_pdf(_doc(["She said **no**. *He left.*"]), PdfOptions(**BARE))
    # The plain page is set in one font; the bold word and the italic sentence bring in two more.
    assert len(_fonts(styled)) == len(_fonts(plain)) + 2
    # An asterisk that is only an asterisk brings in no other font.
    assert _fonts(build_pdf(_doc(["5 * 3 is 15."]), PdfOptions(**BARE))) == _fonts(plain)


def test_an_epub_has_them_as_strong_and_em_with_a_footnotes_number_among_them() -> None:
    chapter = Chapter("c1", 1, "Tide", [Paragraph([("*She said **no**.", [1]), (" He left.*", [])], [])], [Footnote(1, "", "A hard no.")])
    body = _chapter_body(chapter, True)
    assert '<p><em>She said </em><strong><em>no</em></strong><em>.<a class="noteref" epub:type="noteref" href="#note-1" id="ref-1"><sup>1</sup></a> He left.</em></p>' in body
    # Without footnotes the number is left out, and the words are whole.
    assert "<em>. He left.</em>" in _chapter_body(chapter, False) and "noteref" not in _chapter_body(chapter, False).split("</section>")[0]
    assert "<p>5 * 3 &lt; 20</p>" in _chapter_body(Chapter("c1", 1, "", [_paragraph("5 * 3 < 20")]), True)


# ---- the page as it is set up


def test_the_books_own_page_gives_the_pdf_its_size() -> None:
    fmt = PreviewFormat(page=PageSetup(size="5x8"))
    assert b"/MediaBox [0 0 360.00 576.00]" in build_pdf(_doc(["A line."], fmt), PdfOptions(page_size="book", **BARE))
    # Asked for by a size, the PDF is that size whatever is set up; a book with no page set up has the page a set-up starts from.
    assert b"/MediaBox [0 0 432.00 648.00]" in build_pdf(_doc(["A line."], fmt), PdfOptions(page_size="6x9", **BARE))
    assert b"/MediaBox [0 0 396.00 612.00]" in build_pdf(_doc(["A line."]), PdfOptions(page_size="book", **BARE))


def test_a_chapter_opens_a_page_or_goes_on_under_the_one_before() -> None:
    texts = ["The rain had not stopped for three days when the letter came."]
    apart = build_pdf(_doc(texts, PreviewFormat(page=PageSetup()), chapters=3, title="Tide"), PdfOptions(page_size="book", **BARE))
    together = build_pdf(_doc(texts, PreviewFormat(page=PageSetup(chapterNewPage=False, chapterSink="top")), chapters=3, title="Tide"), PdfOptions(page_size="book", **BARE))
    assert (_pages(apart), _pages(together)) == (3, 1)


def test_every_way_the_page_can_be_set_up_makes_a_pdf() -> None:
    long = ["The ferry landing was a plank tongue stuck out into the river. Mara walked it to the end before she looked back at the town."] * 40
    for sink in ("top", "third", "half"):
        for head in ("number-title", "number", "title"):
            for number in ("none", "foot-centre", "foot-outside", "head-outside"):
                setup = PageSetup(size="5.25x8", chapterSink=sink, chapterHead=head, pageNumber=number, runningLeft="chapter", runningRight="author", marginInside=1.0, marginOutside=0.5)
                pdf = build_pdf(_doc(long, PreviewFormat(page=setup), chapters=2, title="The Far Bank"), PdfOptions(page_size="book"))
                assert pdf[:4] == b"%PDF" and _pages(pdf) > 4
    # The running heads are set in the book's italic: one font more than a page without them.
    heads = build_pdf(_doc(long, PreviewFormat(page=PageSetup()), chapters=1), PdfOptions(page_size="book", **BARE))
    none = build_pdf(_doc(long, PreviewFormat(page=PageSetup(runningLeft="none", runningRight="none")), chapters=1), PdfOptions(page_size="book", **BARE))
    assert len(_fonts(heads)) == len(_fonts(none)) + 1


# ---- a book's front and back pages


def test_a_pdf_has_the_copyright_page_the_dedication_and_the_about_page() -> None:
    matter = BookMatter(copyright=True, dedication=True, dedicationText="For Wenna.", about=True, aboutText="Jordan Ellis lives by a harbour.")
    bare = build_pdf(_doc(["A line."]), PdfOptions(**BARE))
    full = build_pdf(_doc(["A line."], PreviewFormat(matter=matter)), PdfOptions(**BARE))
    assert _pages(full) == _pages(bare) + 3
    # A dedication with no words is no page; nor is an about page.
    empty = BookMatter(dedication=True, about=True)
    assert _pages(build_pdf(_doc(["A line."], PreviewFormat(matter=empty)), PdfOptions(**BARE))) == _pages(bare)
    # The first page of the text is still page 1: the pages before it have no number.
    assert _pages(build_pdf(_doc(["A line."], PreviewFormat(matter=matter, page=PageSetup())), PdfOptions(page_size="book", **BARE))) == _pages(bare) + 3


def test_an_epub_has_them_as_pages_of_their_own() -> None:
    matter = BookMatter(copyright=True, copyrightText="All rights reserved.\n\nFirst edition.", dedication=True, dedicationText="For Wenna.", about=True, aboutText="Jordan Ellis lives by a harbour.")
    fmt = PreviewFormat(matter=matter, page=PageSetup(chapterHead="title"))
    zf = zipfile.ZipFile(io.BytesIO(build_epub(_doc(["She said **no**."], fmt, title="Tide"), EpubOptions())))
    names = zf.namelist()
    assert {"OEBPS/copyright.xhtml", "OEBPS/dedication.xhtml", "OEBPS/about.xhtml"} <= set(names)
    assert "<p>All rights reserved.</p><p>First edition.</p>" in zf.read("OEBPS/copyright.xhtml").decode()
    assert "<p>For Wenna.</p>" in zf.read("OEBPS/dedication.xhtml").decode()
    assert "About the author" in zf.read("OEBPS/about.xhtml").decode() and "lives by a harbour" in zf.read("OEBPS/about.xhtml").decode()
    # They are read in their order: after the title page, before the text; the about page last.
    opf = zf.read("OEBPS/content.opf").decode()
    spine = re.findall(r'<itemref idref="([^"]+)"', opf)
    assert spine.index("titlepage") < spine.index("copyright") < spine.index("dedication") < spine.index("b1c1") < spine.index("about")
    chapter = zf.read("OEBPS/book-1-chapter-1.xhtml").decode()
    assert "<h1>Tide</h1>" in chapter and "<p>She said <strong>no</strong>.</p>" in chapter
    # With none set, nothing is added.
    plain = zipfile.ZipFile(io.BytesIO(build_epub(_doc(["A line."]), EpubOptions()))).namelist()
    assert not {"OEBPS/copyright.xhtml", "OEBPS/dedication.xhtml", "OEBPS/about.xhtml"} & set(plain)
