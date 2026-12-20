"""PDF text extraction using PyMuPDF with thread serialization and page/size caps."""

import threading
import pymupdf

from app.utils.text_cleaner import clean_extracted_text

MAX_PDF_PAGES = 50
MAX_EXTRACTED_CHARS = 150_000

# PyMuPDF's underlying MuPDF C runtime is not thread-safe across concurrent threads.
_PYMUPDF_LOCK = threading.Lock()


class PDFParseError(ValueError):
    """Raised when an uploaded PDF cannot be validated or parsed into text."""


def is_pdf_magic_header(data: bytes) -> bool:
    """Check whether raw bytes begin with a valid %PDF- header without copying whole file."""
    return data[:1024].lstrip()[:5] == b"%PDF-"


def extract_text_from_pdf(data: bytes) -> tuple[str, int]:
    """Extract cleaned text and page count from raw PDF bytes."""
    if not data or not is_pdf_magic_header(data):
        raise PDFParseError("Uploaded file is not a valid PDF document.")

    with _PYMUPDF_LOCK:
        doc = None
        try:
            doc = pymupdf.open(stream=data, filetype="pdf")
            if doc.needs_pass:
                raise PDFParseError(
                    "Password-protected PDF files cannot be analyzed. Please upload an unlocked PDF."
                )

            page_count = doc.page_count
            if page_count == 0:
                raise PDFParseError("Uploaded PDF contains no pages.")
            if page_count > MAX_PDF_PAGES:
                raise PDFParseError(
                    f"Uploaded PDF has {page_count} pages, exceeding the {MAX_PDF_PAGES}-page resume limit."
                )

            pages_text: list[str] = []
            for page in doc:
                page_text = page.get_text("text", sort=True)
                if page_text and page_text.strip():
                    pages_text.append(page_text)
        except PDFParseError:
            raise
        except Exception as exc:
            raise PDFParseError(
                "Failed to extract text from PDF document. The file may be corrupted."
            ) from exc
        finally:
            if doc is not None:
                doc.close()

    cleaned = clean_extracted_text("\n\n".join(pages_text))
    if not cleaned:
        raise PDFParseError(
            "No selectable text could be extracted from this PDF. Scanned image PDFs are not supported."
        )

    if len(cleaned) > MAX_EXTRACTED_CHARS:
        cleaned = cleaned[:MAX_EXTRACTED_CHARS].rstrip()

    return cleaned, page_count
