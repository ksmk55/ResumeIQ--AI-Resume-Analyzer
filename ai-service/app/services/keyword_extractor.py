"""Keyword and noun-phrase extraction powered by spaCy and Scikit-learn TF-IDF."""

from functools import lru_cache
import re
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
import spacy
from spacy.language import Language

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

ALNUM_TOKEN_RE = re.compile(r"^[a-z0-9][a-z0-9+#.-]{1,32}$")


@lru_cache(maxsize=1)
def get_nlp_pipeline() -> tuple[Language, bool]:
    """Load spaCy English model if available, otherwise fall back cleanly to blank('en')."""
    try:
        nlp = spacy.load("en_core_web_sm")
        return nlp, True
    except Exception:
        nlp = spacy.blank("en")
        if "sentencizer" not in nlp.pipe_names:
            nlp.add_pipe("sentencizer")
        return nlp, False


def extract_keywords(text: str, top_k: int = 20) -> list[str]:
    """Extract ranked domain keywords and keyphrases using TF-IDF + spaCy normalization."""
    if not text or not text.strip():
        return []

    nlp, has_model = get_nlp_pipeline()
    doc = nlp(text[:100_000])

    # Split into sentence/line documents so TF-IDF IDF weighting captures phrase salience
    segments = [
        line.strip()
        for line in text.splitlines()
        if len(line.strip().split()) >= 2
    ]
    if len(segments) < 2:
        segments = [sent.text.strip() for sent in doc.sents if sent.text.strip()]
    if not segments:
        segments = [text]

    scored: dict[str, float] = {}

    try:
        vectorizer = TfidfVectorizer(
            ngram_range=(1, 2),
            stop_words=list(RESUME_STOP_WORDS),
            token_pattern=r"(?u)\b[A-Za-z][A-Za-z0-9+#.-]{1,30}\b",
            max_features=120,
        )
        matrix = vectorizer.fit_transform(segments)
        feature_names = vectorizer.get_feature_names_out()
        mean_scores = matrix.mean(axis=0).A1

        for term, score in zip(feature_names, mean_scores):
            cleaned = term.strip(".- ")
            if not cleaned or cleaned.lower() in RESUME_STOP_WORDS:
                continue
            if not ALNUM_TOKEN_RE.match(cleaned.lower()):
                continue
            scored[cleaned] = max(scored.get(cleaned, 0.0), float(score))
    except ValueError:
        # Fallback if text only contains stop words or single short tokens
        pass

    if has_model:
        for chunk in doc.noun_chunks:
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
