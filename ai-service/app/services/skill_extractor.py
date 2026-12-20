"""Skill extraction and canonical normalization for technical and soft skills."""

import re

# Canonical technical skill -> alias list
TECHNICAL_SKILL_TAXONOMY: dict[str, list[str]] = {
    "Python": ["python", "python3"],
    "TypeScript": ["typescript", "ts"],
    "JavaScript": ["javascript", "js", "ecmascript", "es6"],
    "Java": ["java"],
    "C++": ["c++", "cpp"],
    "C#": ["c#", "csharp"],
    ".NET": [".net", "dotnet", "asp.net"],
    "Go": ["golang", "Go"],
    "Rust": ["rust"],
    "SQL": ["sql"],
    "HTML": ["html", "html5"],
    "CSS": ["css", "css3"],
    "React": ["react", "react.js", "reactjs"],
    "Next.js": ["next.js", "nextjs", "NextJS"],
    "Vue.js": ["vue", "vue.js", "vuejs"],
    "Angular": ["angular"],
    "Node.js": ["node.js", "nodejs", "Node"],
    "Express": ["express.js", "expressjs", "Express", "ExpressJS"],
    "FastAPI": ["fastapi"],
    "Django": ["django"],
    "Flask": ["flask"],
    "Spring Boot": ["spring boot", "springboot"],
    "Tailwind CSS": ["tailwind", "tailwind css", "tailwindcss"],
    "shadcn/ui": ["shadcn/ui", "shadcn"],
    "MongoDB": ["mongodb", "mongo", "mongoose"],
    "PostgreSQL": ["postgresql", "postgres"],
    "MySQL": ["mysql"],
    "Redis": ["redis", "upstash"],
    "GraphQL": ["graphql"],
    "REST APIs": ["REST", "rest api", "rest apis", "restful"],
    "Docker": ["docker", "dockerfile", "docker-compose"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services"],
    "GCP": ["gcp", "google cloud", "google cloud platform"],
    "Azure": ["azure", "microsoft azure"],
    "Vercel": ["vercel"],
    "Git": ["git"],
    "GitHub": ["github actions", "github"],
    "CI/CD": ["ci/cd", "cicd", "continuous integration"],
    "Linux": ["linux"],
    "PyTorch": ["pytorch"],
    "TensorFlow": ["tensorflow"],
    "Scikit-learn": ["scikit-learn", "sklearn", "scikit learn"],
    "spaCy": ["spacy"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "NLP": ["nlp", "natural language processing"],
    "LLM Integration": ["llm", "llms", "openai", "gemini", "langchain"],
    "PyMuPDF": ["pymupdf", "fitz"],
    "Zod": ["zod"],
    "Pydantic": ["pydantic"],
    "Jest": ["jest"],
    "Vitest": ["vitest"],
    "Pytest": ["pytest"],
    "Playwright": ["playwright"],
    "Auth.js": ["auth.js", "nextauth", "next-auth", "oauth"],
    "Prisma": ["prisma"],
    "Microservices": ["microservices", "microservice"],
}

SOFT_SKILL_TAXONOMY: dict[str, list[str]] = {
    "Communication": ["communication", "stakeholder communication", "technical communication"],
    "Leadership": ["leadership", "team lead", "mentorship", "mentoring"],
    "Problem Solving": ["problem solving", "problem-solving", "troubleshooting", "debugging"],
    "Collaboration": ["collaboration", "cross-functional", "teamwork", "team player"],
    "Agile Delivery": ["agile", "scrum", "kanban", "sprint planning"],
    "System Design": ["system design", "architecture design"],
    "Project Management": ["project management", "roadmap planning"],
    "Technical Documentation": ["technical documentation", "documentation", "technical writing"],
    "Code Review": ["code review", "code reviews", "peer review"],
    "Time Management": ["time management", "prioritization"],
}

# Aliases that clash with common English words when matched case-insensitively
CASE_SENSITIVE_ALIASES = {"Go", "NextJS", "Node", "Express", "ExpressJS", "REST"}


def _compile_pattern(alias: str) -> re.Pattern[str]:
    escaped = re.escape(alias)
    flags = 0 if alias in CASE_SENSITIVE_ALIASES else re.IGNORECASE
    if alias == "github":
        # Avoid falsely tagging a raw https://github.com/username profile URL as a skill
        return re.compile(r"(?<![A-Za-z0-9_+#.])github(?!\.(?:com|io))(?![A-Za-z0-9_+#])", re.IGNORECASE)
    return re.compile(rf"(?<![A-Za-z0-9_+#.]){escaped}(?![A-Za-z0-9_+#])", flags)


_TECH_PATTERNS: list[tuple[str, list[re.Pattern[str]]]] = [
    (canonical, [_compile_pattern(alias) for alias in aliases])
    for canonical, aliases in TECHNICAL_SKILL_TAXONOMY.items()
]

_SOFT_PATTERNS: list[tuple[str, list[re.Pattern[str]]]] = [
    (canonical, [_compile_pattern(alias) for alias in aliases])
    for canonical, aliases in SOFT_SKILL_TAXONOMY.items()
]


def extract_skills(text: str) -> tuple[list[str], list[str]]:
    """Extract normalized technical and soft skills present in text."""
    if not text or not text.strip():
        return [], []

    technical: list[str] = []
    for canonical, patterns in _TECH_PATTERNS:
        if any(p.search(text) for p in patterns):
            technical.append(canonical)

    soft: list[str] = []
    for canonical, patterns in _SOFT_PATTERNS:
        if any(p.search(text) for p in patterns):
            soft.append(canonical)

    return technical, soft


_ALIAS_TO_CANONICAL: dict[str, str] = {}
for _canonical, _aliases in {**TECHNICAL_SKILL_TAXONOMY, **SOFT_SKILL_TAXONOMY}.items():
    _ALIAS_TO_CANONICAL[_canonical.lower()] = _canonical
    for _alias in _aliases:
        _ALIAS_TO_CANONICAL[_alias.lower()] = _canonical

SKILL_ADJACENCY_MAP: dict[str, list[str]] = {
    "React": ["Next.js", "TypeScript", "JavaScript", "Vue.js", "Angular"],
    "Next.js": ["React", "TypeScript", "Node.js", "Vercel"],
    "TypeScript": ["JavaScript", "Node.js", "React", "Next.js", "Zod"],
    "JavaScript": ["TypeScript", "Node.js", "React"],
    "Python": ["FastAPI", "Django", "Flask", "Scikit-learn", "spaCy", "Pandas", "NumPy"],
    "FastAPI": ["Python", "Django", "Flask", "REST APIs", "Pydantic"],
    "Django": ["Python", "FastAPI", "Flask", "PostgreSQL"],
    "Flask": ["Python", "FastAPI", "Django"],
    "C#": [".NET", "Java", "SQL"],
    ".NET": ["C#", "Azure", "SQL", "REST APIs"],
    "MongoDB": ["PostgreSQL", "MySQL", "Redis", "Prisma"],
    "PostgreSQL": ["SQL", "MySQL", "MongoDB", "Prisma"],
    "MySQL": ["SQL", "PostgreSQL"],
    "SQL": ["PostgreSQL", "MySQL"],
    "Redis": ["MongoDB", "PostgreSQL"],
    "Docker": ["Kubernetes", "Linux", "CI/CD"],
    "Kubernetes": ["Docker"],
    "AWS": ["GCP", "Azure"],
    "GCP": ["AWS", "Azure"],
    "Azure": ["AWS", "GCP", ".NET"],
    "Scikit-learn": ["Python", "NLP", "spaCy", "Pandas", "NumPy", "PyTorch", "TensorFlow"],
    "spaCy": ["NLP", "Python", "Scikit-learn", "LLM Integration"],
    "NLP": ["spaCy", "Scikit-learn", "LLM Integration", "Python"],
    "PyTorch": ["TensorFlow", "Python", "Scikit-learn", "NLP"],
    "TensorFlow": ["PyTorch", "Python", "Scikit-learn"],
    "CI/CD": ["GitHub", "Docker", "Git", "Pytest", "Vitest"],
    "Vitest": ["Jest", "Playwright", "TypeScript"],
    "Jest": ["Vitest", "Playwright", "TypeScript", "JavaScript"],
    "Pytest": ["Python", "CI/CD", "FastAPI"],
    "GraphQL": ["REST APIs", "Node.js", "TypeScript"],
    "REST APIs": ["FastAPI", "Express", "Django", "GraphQL"],
}


def normalize_skill_name(skill: str) -> str:
    """Resolve known aliases to their canonical display name when recognized."""
    cleaned = skill.strip()
    if not cleaned:
        return ""
    return _ALIAS_TO_CANONICAL.get(cleaned.lower(), cleaned)


def get_related_skills(skill: str) -> list[str]:
    """Return ecosystem-adjacent skills for partial skill matching and gap guidance."""
    canonical = normalize_skill_name(skill)
    return SKILL_ADJACENCY_MAP.get(canonical, [])
