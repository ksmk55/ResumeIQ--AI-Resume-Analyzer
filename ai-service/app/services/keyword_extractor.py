"""Keyword and noun-phrase extraction powered by spaCy and Scikit-learn TF-IDF."""

import re
import threading
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
import spacy
from spacy.language import Language
from spacy.tokens import Doc

RESUME_STOP_WORDS = set(ENGLISH_STOP_WORDS) | {
    "resume",
    "curriculum",
    "vitae",
    "cv",
    "page",
    "email",
    "phone",
    "mobile",
    "linkedin",
    "github",
    "http",
    "https",
    "www",
    "com",
    "present",
    "current",
    "years",
    "year",
    "experience",
    "work",
    "project",
    "projects",
    "education",
    "skills",
    "summary",
    "profile",
    "objective",
    "responsibilities",
    "responsible",
    "using",
    "used",
    "built",
    "developed",
    "worked",
}

TECH_TOKEN_PATTERN = r"(?u)(?<![A-Za-z0-9_])[A-Za-z.][A-Za-z0-9+#.-]{0,30}(?![A-Za-z0-9_+#])"
ALNUM_TOKEN_RE = re.compile(
    r"^[a-z0-9.][a-z0-9+#.-]*(?:\s+[a-z0-9.][a-z0-9+#.-]*){0,1}$"
)

_NLP_LOCK = threading.Lock()
_CACHED_PIPELINE: tuple[Language, bool] | None = None


def get_nlp_pipeline() -> tuple[Language, bool]:
    """Thread-safely load spaCy English model if available, or fall back to blank('en')."""
    global _CACHED_PIPELINE
    if _CACHED_PIPELINE is not None and _CACHED_PIPELINE[1]:
        return _CACHED_PIPELINE

    with _NLP_LOCK:
        if _CACHED_PIPELINE is not None and _CACHED_PIPELINE[1]:
            return _CACHED_PIPELINE
        try:
            nlp = spacy.load("en_core_web_sm")
            _CACHED_PIPELINE = (nlp, True)
            return _CACHED_PIPELINE
        except Exception:
            if _CACHED_PIPELINE is None:
                nlp = spacy.blank("en")
                if "sentencizer" not in nlp.pipe_names:
                    nlp.add_pipe("sentencizer")
                _CACHED_PIPELINE = (nlp, False)
            return _CACHED_PIPELINE


def extract_keywords(
    text: str,
    top_k: int = 20,
    doc: Doc | None = None,
) -> list[str]:
    """Extract ranked domain keywords and bigrams using TF-IDF + spaCy noun phrases."""
    if not text or not text.strip():
        return []

    nlp, has_model = get_nlp_pipeline()
    resolved_doc = doc if doc is not None else nlp(text[:100_000])

    segments = [
        line.strip()
        for line in text.splitlines()
        if len(line.strip().split()) >= 2
    ]
    if len(segments) < 2:
        segments = [sent.text.strip() for sent in resolved_doc.sents if sent.text.strip()]
    if not segments:
        segments = [text]

    scored: dict[str, float] = {}

    try:
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            stop_words=list(RESUME_STOP_WORDS),
            token_pattern=TECH_TOKEN_PATTERN,
            max_features=120,
        )
        matrix = vectorizer.fit_transform(segments)
        feature_names = vectorizer.get_feature_names_out()
        mean_scores = matrix.mean(axis=0).A1

        for term, score in zip(feature_names, mean_scores):
            cleaned = re.sub(r"\s+", " ", term).strip(" .-")
            lowered = cleaned.lower()
            if not cleaned or len(cleaned) < 2 and lowered not in {"c", "r"}:
                continue
            if lowered in RESUME_STOP_WORDS:
                continue
            if not ALNUM_TOKEN_RE.match(lowered):
                continue
            scored[cleaned] = max(scored.get(cleaned, 0.0), float(score))
    except ValueError:
        pass

    if has_model:
        for chunk in resolved_doc.noun_chunks:
            phrase = re.sub(r"\s+", " ", chunk.text).strip(" .,-:;()[]")
            words = phrase.lower().split()
            if 1 <= len(words) <= 3 and all(w not in RESUME_STOP_WORDS for w in words):
                if len(phrase) >= 3 and not any(ch.isdigit() for ch in phrase[:2]):
                    scored[phrase.lower()] = scored.get(phrase.lower(), 0.0) + 0.03

    ranked = sorted(scored.items(), key=lambda item: item[1], reverse=True)

    deduped: list[str] = []
    seen_lower: set[str] = set()
    for term, _score in ranked:
        key = term.lower()
        if key in seen_lower:
            continue
        seen_lower.add(key)
        deduped.append(term)
        if len(deduped) >= top_k:
            break

    return deduped
