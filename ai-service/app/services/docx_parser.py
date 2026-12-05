"""DOCX text extraction using python-docx."""

import io
import zipfile
from docx import Document

from app.utils.text_cleaner import clean_extracted_text


class DOCXParseError(ValueError):
    """Raised when an uploaded DOCX cannot be validated or parsed into text."""


def is_docx_magic_header(data: bytes) -> bool:
    """Check whether raw bytes are a valid ZIP archive containing word/document.xml."""
    if not data or not data.startswith(b"PK\x03\x04"):
        return False
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            return "word/document.xml" in archive.namelist()
    except zipfile.BadZipFile:
        return False


def extract_text_from_docx(data: bytes) -> tuple[str, int]:
    """Extract cleaned paragraph and table text from raw DOCX bytes."""
    if not is_docx_magic_header(data):
        raise DOCXParseError("Uploaded file is not a valid DOCX document.")

    try:
        doc = Document(io.BytesIO(data))
    except Exception as exc:
        raise DOCXParseError("Failed to read DOCX document structure.") from exc

    blocks: list[str] = []

    for paragraph in doc.paragraphs:
        text = paragraph.text.strip()
        if text:
            blocks.append(text)

    for table in doc.tables:
        for row in table.rows:
            row_cells: list[str] = []
            seen_cells: set[int] = set()
            for cell in row.cells:
                cell_id = id(cell._tc)
                if cell_id in seen_cells:
                    continue
                seen_cells.add(cell_id)
                cell_text = " ".join(
                    p.text.strip() for p in cell.paragraphs if p.text.strip()
                )
                if cell_text:
                    row_cells.append(cell_text)
            if row_cells:
                blocks.append(" | ".join(row_cells))

    cleaned = clean_extracted_text("\n".join(blocks))
    if not cleaned:
        raise DOCXParseError("Uploaded DOCX document contains no extractable text.")

    return cleaned, max(1, len(doc.paragraphs))
