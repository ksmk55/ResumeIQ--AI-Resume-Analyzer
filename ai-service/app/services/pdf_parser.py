"""PDF text extraction using PyMuPDF."""

import pymupdf

from app.utils.text_cleaner import clean_extracted_text


class PDFParseError(ValueError):
    """Raised when an uploaded PDF cannot be validated or parsed into text."""


def is_pdf_magic_header(data: bytes) -> bool:
    """Check whether raw bytes begin with a valid %PDF- header."""
    return data.lstrip()[:5] == b"%PDF-"


def extract_text_from_pdf(data: bytes) -> tuple[str, int]:
    """Extract cleaned text and page count from raw PDF bytes."""
    if not data or not is_pdf_magic_header(data):
        raise PDFParseError("Uploaded file is not a valid PDF document.")

    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise PDFParseError("Failed to open PDF document. The file may be corrupted.") from exc

    try:
        if doc.needs_pass:
            raise PDFParseError(
                "Password-protected PDF files cannot be analyzed. Please upload an unlocked PDF."
            )

        page_count = doc.page_count
        if page_count == 0:
            raise PDFParseError("Uploaded PDF contains no pages.")

        pages_text: list[str] = []
        for page in doc:
            page_text = page.get_text("text", sort=True)
            if page_text and page_text.strip():
                pages_text.append(page_text)

        cleaned = clean_extracted_text("\n\n".join(pages_text))
        if not cleaned:
            raise PDFParseError(
                "No selectable text could be extracted from this PDF. Scanned image PDFs are not supported."
            )

        return cleaned, page_count
    finally:
        doc.close()
