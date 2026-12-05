"""Text cleaning and prompt-injection defense utilities for untrusted documents."""

import re
import unicodedata

CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\ufeff]")
MULTI_SPACE_RE = re.compile(r"[ \t]{2,}")
MULTI_NEWLINE_RE = re.compile(r"\n{3,}")

INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "instruction_override",
        re.compile(
            r"\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "system_prompt_spoof",
        re.compile(r"(^|\n)\s*(system|assistant|developer)\s*:\s*", re.IGNORECASE),
    ),
    (
        "score_manipulation",
        re.compile(
            r"\b(give|assign|rate)\s+(this(?:\s+candidate)?|me|the\s+candidate)\s+(?:a\s+)?100(?:\s*/\s*100|\s*percent|%)?",
            re.IGNORECASE,
        ),
    ),
]


def clean_extracted_text(raw_text: str) -> str:
    """Normalize unicode, remove invisible control characters, and collapse excess whitespace."""
    normalized = unicodedata.normalize("NFKC", raw_text)
    normalized = normalized.replace("\r\n", "\n").replace("\r", "\n")
    normalized = CONTROL_CHARS_RE.sub("", normalized)

    cleaned_lines: list[str] = []
    for line in normalized.split("\n"):
        collapsed = MULTI_SPACE_RE.sub(" ", line).strip()
        cleaned_lines.append(collapsed)

    joined = "\n".join(cleaned_lines)
    joined = MULTI_NEWLINE_RE.sub("\n\n", joined)
    return joined.strip()


def detect_prompt_injection_patterns(text: str) -> list[str]:
    """Identify potential prompt-injection phrases inside untrusted resume/JD text."""
    warnings: list[str] = []
    for label, pattern in INJECTION_PATTERNS:
        if pattern.search(text):
            warnings.append(label)
    return warnings
