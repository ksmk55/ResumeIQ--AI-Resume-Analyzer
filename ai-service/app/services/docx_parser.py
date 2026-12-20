"""DOCX text extraction using python-docx with ZIP bomb validation."""

import io
import math
import zipfile
from docx import Document

from app.utils.text_cleaner import clean_extracted_text

MAX_ZIP_ENTRIES = 300
MAX_ZIP_ENTRY_BYTES = 15 * 1024 * 1024
MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES = 30 * 1024 * 1024
MAX_ZIP_COMPRESSION_RATIO = 100.0
MAX_EXTRACTED_CHARS = 150_000


class DOCXParseError(ValueError):
    """Raised when an uploaded DOCX cannot be validated or parsed into text."""


def _validate_docx_archive(data: bytes) -> None:
    """Validate PK header, word/document.xml presence, and ZIP decompression bomb bounds."""
    if not data or not data.startswith(b"PK\x03\x04"):
        raise DOCXParseError("Uploaded file is not a valid DOCX document.")

    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            infos = archive.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise DOCXParseError(
                    "DOCX archive contains an excessive number of internal entries."
                )

            has_document_xml = False
            total_uncompressed = 0
            for info in infos:
                if info.filename == "word/document.xml":
                    has_document_xml = True
                if info.file_size > MAX_ZIP_ENTRY_BYTES:
                    raise DOCXParseError(
                        "DOCX archive entry exceeds uncompressed safety limit."
                    )
                total_uncompressed += info.file_size
                if total_uncompressed > MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES:
                    raise DOCXParseError(
                        "DOCX archive total uncompressed size exceeds safety limit."
                    )
                if info.compress_size > 0:
                    ratio = info.file_size / info.compress_size
                    if ratio > MAX_ZIP_COMPRESSION_RATIO and info.file_size > 1_048_576:
                        raise DOCXParseError(
                            "DOCX archive rejected due to suspicious compression ratio."
                        )

            if not has_document_xml:
                raise DOCXParseError("Uploaded file is not a valid DOCX document.")
    except zipfile.BadZipFile as exc:
        raise DOCXParseError("Uploaded file is not a valid DOCX document.") from exc


def is_docx_magic_header(data: bytes) -> bool:
    """Check whether raw bytes are a safe ZIP archive containing word/document.xml."""
    try:
        _validate_docx_archive(data)
        return True
    except DOCXParseError:
        return False


def _extract_tables_text(tables, seen_cells: set[int]) -> list[str]:
    rows_out: list[str] = []
    for table in tables:
        for row in table.rows:
            row_cells: list[str] = []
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
                if cell.tables:
                    row_cells.extend(_extract_tables_text(cell.tables, seen_cells))
            if row_cells:
                rows_out.append(" | ".join(row_cells))
    return rows_out


def extract_text_from_docx(data: bytes) -> tuple[str, int]:
    """Extract cleaned header, footer, paragraph, and table text from raw DOCX bytes."""
    _validate_docx_archive(data)

    try:
        doc = Document(io.BytesIO(data))
    except Exception as exc:
        raise DOCXParseError("Failed to read DOCX document structure.") from exc

    blocks: list[str] = []

    for section in doc.sections:
        for container in (section.header, section.first_page_header):
            for p in container.paragraphs:
                txt = p.text.strip()
                if txt:
                    blocks.append(txt)

    for paragraph in doc.paragraphs:
        text = paragraph.text.strip()
        if text:
            blocks.append(text)

    seen_cells: set[int] = set()
    blocks.extend(_extract_tables_text(doc.tables, seen_cells))

    for section in doc.sections:
        for container in (section.footer, section.first_page_footer):
            for p in container.paragraphs:
                txt = p.text.strip()
                if txt:
                    blocks.append(txt)

    deduped_blocks = list(dict.fromkeys(blocks))
    cleaned = clean_extracted_text("\n".join(deduped_blocks))
    if not cleaned:
        raise DOCXParseError("Uploaded DOCX document contains no extractable text.")

    if len(cleaned) > MAX_EXTRACTED_CHARS:
        cleaned = cleaned[:MAX_EXTRACTED_CHARS].rstrip()

    estimated_pages = max(1, min(50, math.ceil(max(1, len(cleaned.split())) / 420)))
    return cleaned, estimated_pages
