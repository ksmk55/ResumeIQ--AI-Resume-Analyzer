import type {
  AnalysisSummary,
  ResumeRecord,
  UserProfile,
} from "@/types";

export const PREVIEW_USER: UserProfile = {
  id: "usr_demo_01",
  name: "Aarav Sharma",
  email: "aarav.sharma@example.dev",
  provider: "credentials",
  themePreference: "system",
  createdAt: "2026-10-12T09:30:00.000Z",
};

export const PREVIEW_RESUMES: ResumeRecord[] = [
  {
    id: "res_fullstack_01",
    title: "Full-Stack Software Engineer Resume",
    fileName: "Aarav_Sharma_FullStack_2026.pdf",
    fileType: "pdf",
    fileSizeBytes: 248320,
    createdAt: "2026-11-28T14:20:00.000Z",
    updatedAt: "2026-11-28T14:20:00.000Z",
    parsedData: {
      fullName: "Aarav Sharma",
      email: "aarav.sharma@example.dev",
      phone: "+91 98765 43210",
      location: "Bengaluru, India",
      linkedinUrl: "https://linkedin.com/in/aarav-sharma-dev",
      githubUrl: "https://github.com/aarav-sharma-dev",
      summary:
        "Full-stack software engineer with 2+ years of experience building React, Next.js, TypeScript, and Python backend services. Focused on reliable API design, database indexing, and measurable product performance.",
      technicalSkills: [
        "TypeScript",
        "Next.js",
        "React",
        "Node.js",
        "Python",
        "FastAPI",
        "MongoDB",
        "PostgreSQL",
        "Tailwind CSS",
        "Docker",
        "Git",
        "REST APIs",
      ],
      softSkills: [
        "Cross-functional collaboration",
        "Technical documentation",
        "Agile delivery",
        "Code review",
      ],
      education: [
        {
          institution: "National Institute of Technology",
          degree: "B.Tech",
          fieldOfStudy: "Computer Science & Engineering",
          startDate: "2020",
          endDate: "2024",
        },
      ],
      experience: [
        {
          company: "CloudScale Labs",
          title: "Software Engineer",
          startDate: "Jul 2024",
          endDate: "Present",
          highlights: [
            "Built Next.js App Router customer analytics portal serving 18,000+ monthly active users.",
            "Reduced MongoDB query latency by 42% by adding compound indexes and lean projections.",
            "Designed Python FastAPI document ingestion microservice containerized with Docker.",
          ],
        },
        {
          company: "FinPulse Technologies",
          title: "Backend Engineering Intern",
          startDate: "Jan 2024",
          endDate: "Jun 2024",
          highlights: [
            "Implemented Zod request validation and JWT session guards across 14 REST endpoints.",
            "Automated integration test coverage in GitHub Actions, catching regressions prior to staging.",
          ],
        },
      ],
      projects: [
        {
          name: "QueryLens SQL & Schema Explorer",
          description:
            "Interactive schema visualizer and query latency profiler built with TypeScript and PostgreSQL.",
          technologies: ["TypeScript", "React", "PostgreSQL", "Docker"],
        },
        {
          name: "DocuSort NLP Classifier",
          description:
            "TF-IDF and scikit-learn multi-label classifier categorizing support tickets at 91% F1.",
          technologies: ["Python", "Scikit-learn", "FastAPI"],
        },
      ],
      certifications: [
        "AWS Certified Cloud Practitioner",
        "MongoDB Associate Developer",
      ],
    },
  },
  {
    id: "res_backend_02",
    title: "Python & AI Backend Engineer CV",
    fileName: "Aarav_Sharma_Python_AI_CV.docx",
    fileType: "docx",
    fileSizeBytes: 184900,
    createdAt: "2026-11-18T10:15:00.000Z",
    updatedAt: "2026-11-18T10:15:00.000Z",
    parsedData: {
      fullName: "Aarav Sharma",
      email: "aarav.sharma@example.dev",
      phone: "+91 98765 43210",
      location: "Bengaluru, India",
      linkedinUrl: "https://linkedin.com/in/aarav-sharma-dev",
      githubUrl: "https://github.com/aarav-sharma-dev",
      summary:
        "Backend engineer focused on Python FastAPI microservices, NLP extraction pipelines, and container orchestration.",
      technicalSkills: [
        "Python",
        "FastAPI",
        "spaCy",
        "Scikit-learn",
        "Docker",
        "PostgreSQL",
        "Redis",
        "REST APIs",
        "Pytest",
      ],
      softSkills: ["Problem solving", "System design", "Mentoring"],
      education: [
        {
          institution: "National Institute of Technology",
          degree: "B.Tech",
          fieldOfStudy: "Computer Science & Engineering",
          startDate: "2020",
          endDate: "2024",
        },
      ],
      experience: [
        {
          company: "CloudScale Labs",
          title: "Software Engineer",
          startDate: "Jul 2024",
          endDate: "Present",
          highlights: [
            "Engineered FastAPI NLP ingestion worker processing PDF/DOCX documents with structured Pydantic schemas.",
          ],
        },
      ],
      projects: [
        {
          name: "DocuSort NLP Classifier",
          description:
            "Document text extraction and TF-IDF similarity scoring microservice.",
          technologies: ["Python", "FastAPI", "Scikit-learn", "spaCy"],
        },
      ],
      certifications: ["MongoDB Associate Developer"],
    },
  },
];

export const PREVIEW_ANALYSES: AnalysisSummary[] = [
  {
    id: "anl_01",
    title: "Senior Full-Stack Engineer — Vercel Match",
    resumeId: "res_fullstack_01",
    resumeFileName: "Aarav_Sharma_FullStack_2026.pdf",
    jobDescriptionId: "job_01",
    jobTitle: "Full-Stack Product Engineer",
    companyName: "Northstar Cloud",
    analysisType: "job_match",
    overallScore: 84,
    scoreBreakdown: [
      {
        category: "structure",
        label: "Resume Structure",
        score: 14,
        maxScore: 15,
        rationale: "Standard single-column hierarchy with clear section headings.",
      },
      {
        category: "completeness",
        label: "Section Completeness",
        score: 14,
        maxScore: 15,
        rationale: "Contact info, summary, experience, projects, education, and certifications present.",
      },
      {
        category: "keywords",
        label: "Keyword Relevance",
        score: 12,
        maxScore: 15,
        rationale: "Strong coverage of TypeScript, Next.js, REST APIs, and Docker; missing Redis and CI observability terms.",
      },
      {
        category: "skills",
        label: "Skills Coverage",
        score: 13,
        maxScore: 15,
        rationale: "Matches 9 of 11 core technical requirements for the target role.",
      },
      {
        category: "experience",
        label: "Experience Relevance",
        score: 12,
        maxScore: 15,
        rationale: "Quantified latency and MAU impact, though system scale details can be sharper.",
      },
      {
        category: "education",
        label: "Education Info",
        score: 10,
        maxScore: 10,
        rationale: "B.Tech CS degree with clear institution and graduation dates.",
      },
      {
        category: "formatting",
        label: "Formatting Quality",
        score: 4,
        maxScore: 8,
        rationale: "Consistent bullet styling; project links could be explicitly clickable.",
      },
      {
        category: "readability",
        label: "Readability & Conciseness",
        score: 5,
        maxScore: 7,
        rationale: "Action verbs used consistently; summary can be tightened by 15%.",
      },
    ],
    matchedSkills: [
      "TypeScript",
      "Next.js",
      "React",
      "Node.js",
      "Python",
      "FastAPI",
      "MongoDB",
      "Docker",
      "REST APIs",
    ],
    partiallyMatchedSkills: ["PostgreSQL", "Tailwind CSS"],
    missingSkills: ["Redis", "Kubernetes", "OpenTelemetry"],
    extractedKeywords: [
      "App Router",
      "TypeScript",
      "MongoDB",
      "compound indexes",
      "FastAPI",
      "Docker",
      "Zod",
      "GitHub Actions",
    ],
    missingKeywords: ["Redis caching", "Kubernetes", "OpenTelemetry tracing", "SLO"],
    strengths: [
      "Quantified database impact (42% latency reduction via compound indexes).",
      "End-to-end ownership across Next.js TypeScript frontend and Python FastAPI services.",
      "Clean contact metadata including LinkedIn and GitHub profiles.",
    ],
    weaknesses: [
      "Missing distributed caching (Redis) and observability (OpenTelemetry) keywords requested in the JD.",
      "Project entries lack live demo/repository links and quantified outcome metrics.",
    ],
    missingInformation: [
      "Direct GitHub/live URLs on individual portfolio project items.",
      "Explicit mention of automated accessibility or Core Web Vitals targets.",
    ],
    recommendations: [
      {
        id: "rec_01",
        section: "Summary",
        priority: "high",
        original:
          "Full-stack software engineer with 2+ years of experience building React, Next.js, TypeScript, and Python backend services. Focused on reliable API design, database indexing, and measurable product performance.",
        improved:
          "Full-Stack Engineer with 2+ years shipping production Next.js (App Router), TypeScript, and Python FastAPI systems—reducing MongoDB query latency by 42% and scaling analytics dashboards for 18,000+ monthly active users.",
        reason:
          "Leads with your strongest verified metrics from your work history without introducing unsupported claims.",
      },
      {
        id: "rec_02",
        section: "Work Experience",
        priority: "high",
        original:
          "Designed Python FastAPI document ingestion microservice containerized with Docker.",
        improved:
          "Architected a containerized Python FastAPI document ingestion microservice with Pydantic schema validation and isolated Docker builds, decoupling CPU-heavy NLP parsing from the Next.js web tier.",
        reason:
          "Highlights architectural rationale and schema safety using facts already present in your profile.",
      },
      {
        id: "rec_03",
        section: "Projects",
        priority: "medium",
        original:
          "Interactive schema visualizer and query latency profiler built with TypeScript and PostgreSQL.",
        improved:
          "Built QueryLens, a TypeScript and PostgreSQL query-latency profiler and schema explorer packaged in Docker to surface missing indexes during local development.",
        reason:
          "Clarifies project purpose and ties existing technologies directly to developer impact.",
      },
    ],
    skillGaps: [
      {
        skill: "Redis",
        priority: "required",
        transferableFrom: "MongoDB & REST API caching",
        learningTopics: [
          "Cache-aside & TTL invalidation patterns",
          "Sliding-window rate limiting with Upstash / Redis",
        ],
        practicalProject:
          "Add Redis-backed sliding-window rate limiting and analysis response caching to a FastAPI/Next.js endpoint.",
      },
      {
        skill: "OpenTelemetry",
        priority: "preferred",
        transferableFrom: "API logging & performance profiling",
        learningTopics: [
          "Distributed trace propagation across Next.js and FastAPI",
          "Span instrumentation for DB queries and external LLM calls",
        ],
        practicalProject:
          "Instrument an HTTP service pair with OpenTelemetry spans and inspect end-to-end latency bottlenecks.",
      },
    ],
    experienceAlignment: {
      score: 82,
      summary:
        "2+ years of production Next.js, TypeScript, and Python microservice experience aligns well with mid-level product engineering expectations.",
    },
    educationAlignment: {
      score: 95,
      summary:
        "B.Tech in Computer Science & Engineering directly satisfies the CS degree requirement.",
    },
    parsedData: PREVIEW_RESUMES[0].parsedData,
    createdAt: "2026-12-03T16:40:00.000Z",
  },
  {
    id: "anl_02",
    title: "Baseline ATS Audit — Full-Stack Resume",
    resumeId: "res_fullstack_01",
    resumeFileName: "Aarav_Sharma_FullStack_2026.pdf",
    analysisType: "ats",
    overallScore: 79,
    scoreBreakdown: [
      {
        category: "structure",
        label: "Resume Structure",
        score: 14,
        maxScore: 15,
        rationale: "Logical section order with standard headings.",
      },
      {
        category: "completeness",
        label: "Section Completeness",
        score: 13,
        maxScore: 15,
        rationale: "All core sections included; project URLs are missing.",
      },
      {
        category: "keywords",
        label: "Keyword Relevance",
        score: 11,
        maxScore: 15,
        rationale: "Strong stack breadth across frontend, backend, and databases.",
      },
      {
        category: "skills",
        label: "Skills Coverage",
        score: 12,
        maxScore: 15,
        rationale: "12 technical skills clearly grouped.",
      },
      {
        category: "experience",
        label: "Experience Relevance",
        score: 11,
        maxScore: 15,
        rationale: "Good metrics on primary role; internship bullets could quantify test gains.",
      },
      {
        category: "education",
        label: "Education Info",
        score: 10,
        maxScore: 10,
        rationale: "Complete degree, field of study, and date range.",
      },
      {
        category: "formatting",
        label: "Formatting Quality",
        score: 4,
        maxScore: 8,
        rationale: "Clean spacing; avoid mixing abbreviations in date formats.",
      },
      {
        category: "readability",
        label: "Readability & Conciseness",
        score: 4,
        maxScore: 7,
        rationale: "Clear bullet phrasing under 25 words per bullet.",
      },
    ],
    matchedSkills: ["TypeScript", "Next.js", "React", "Python", "FastAPI", "MongoDB"],
    partiallyMatchedSkills: [],
    missingSkills: ["CI/CD Metrics", "Testing Frameworks"],
    extractedKeywords: ["Next.js", "TypeScript", "MongoDB", "FastAPI", "Docker"],
    missingKeywords: ["Vitest", "Pytest", "Playwright"],
    strengths: [
      "Balanced full-stack skill inventory with concrete experience backing each tool.",
      "Clear educational credentials and industry certifications.",
    ],
    weaknesses: [
      "Testing frameworks (Vitest/Jest/Pytest) are implied via CI automation but not named explicitly.",
    ],
    missingInformation: ["Testing library names in technical skills or experience bullets."],
    recommendations: [
      {
        id: "rec_04",
        section: "Achievement Statements",
        priority: "medium",
        original:
          "Automated integration test coverage in GitHub Actions, catching regressions prior to staging.",
        improved:
          "Automated integration test execution in GitHub Actions across 14 REST endpoints, catching schema regressions before staging deployments.",
        reason: "Connects test automation directly to the 14 endpoints already documented.",
      },
    ],
    skillGaps: [],
    parsedData: PREVIEW_RESUMES[0].parsedData,
    createdAt: "2026-11-29T11:10:00.000Z",
  },
  {
    id: "anl_03",
    title: "ML Platform Backend — AI Corp Match",
    resumeId: "res_backend_02",
    resumeFileName: "Aarav_Sharma_Python_AI_CV.docx",
    jobDescriptionId: "job_02",
    jobTitle: "Backend NLP Engineer",
    companyName: "Veritas AI",
    analysisType: "job_match",
    overallScore: 74,
    scoreBreakdown: [
      {
        category: "structure",
        label: "Resume Structure",
        score: 13,
        maxScore: 15,
        rationale: "Clean DOCX structure with readable headings.",
      },
      {
        category: "completeness",
        label: "Section Completeness",
        score: 11,
        maxScore: 15,
        rationale: "Only one work experience bullet listed; internship experience omitted.",
      },
      {
        category: "keywords",
        label: "Keyword Relevance",
        score: 11,
        maxScore: 15,
        rationale: "Good NLP stack keywords (spaCy, Scikit-learn, FastAPI); lacks vector retrieval terms.",
      },
      {
        category: "skills",
        label: "Skills Coverage",
        score: 11,
        maxScore: 15,
        rationale: "Matches core Python and NLP tooling.",
      },
      {
        category: "experience",
        label: "Experience Relevance",
        score: 10,
        maxScore: 15,
        rationale: "Needs more quantified throughput/latency numbers on NLP pipelines.",
      },
      {
        category: "education",
        label: "Education Info",
        score: 10,
        maxScore: 10,
        rationale: "B.Tech CS clearly listed.",
      },
      {
        category: "formatting",
        label: "Formatting Quality",
        score: 4,
        maxScore: 8,
        rationale: "Consider adding a concise project metrics line.",
      },
      {
        category: "readability",
        label: "Readability & Conciseness",
        score: 4,
        maxScore: 7,
        rationale: "Brief and scannable, though experience section feels sparse.",
      },
    ],
    matchedSkills: ["Python", "FastAPI", "spaCy", "Scikit-learn", "Docker", "Redis", "Pytest"],
    partiallyMatchedSkills: ["PostgreSQL"],
    missingSkills: ["Celery", "pgvector", "Kubernetes"],
    extractedKeywords: ["Python", "FastAPI", "spaCy", "TF-IDF", "Pydantic", "PDF/DOCX"],
    missingKeywords: ["async workers", "pgvector", "embeddings"],
    strengths: [
      "Direct alignment with Python, FastAPI, spaCy, and Scikit-learn stack.",
    ],
    weaknesses: [
      "Work experience section contains only one bullet point.",
      "Missing distributed task queue and vector similarity concepts.",
    ],
    missingInformation: [
      "Document processing throughput or accuracy metrics inside the work experience bullet.",
    ],
    recommendations: [
      {
        id: "rec_05",
        section: "Work Experience",
        priority: "high",
        original:
          "Engineered FastAPI NLP ingestion worker processing PDF/DOCX documents with structured Pydantic schemas.",
        improved:
          "Engineered a Python FastAPI document ingestion service parsing PDF and DOCX uploads into validated Pydantic v2 schemas for downstream NLP extraction.",
        reason: "Improves precision while remaining strictly faithful to your experience.",
      },
    ],
    skillGaps: [
      {
        skill: "Celery / Async Task Queues",
        priority: "required",
        transferableFrom: "Redis & FastAPI background processing",
        learningTopics: [
          "Broker/worker retry semantics and dead-letter queues",
          "Idempotent document parsing jobs",
        ],
        practicalProject:
          "Offload batch PDF parsing in FastAPI to a Redis-backed worker queue with status polling.",
      },
    ],
    experienceAlignment: {
      score: 70,
      summary:
        "Strong Python/NLP alignment, though total documented NLP production bullets are limited.",
    },
    educationAlignment: {
      score: 95,
      summary: "B.Tech in Computer Science fulfills core academic background.",
    },
    parsedData: PREVIEW_RESUMES[1].parsedData,
    createdAt: "2026-11-20T09:15:00.000Z",
  },
];

export const PREVIEW_SCORE_HISTORY = [
  { date: "Nov 10", atsScore: 66, matchScore: 61, label: "Initial CV" },
  { date: "Nov 18", atsScore: 72, matchScore: 68, label: "Python CV" },
  { date: "Nov 20", atsScore: 74, matchScore: 74, label: "Veritas AI" },
  { date: "Nov 29", atsScore: 79, matchScore: 77, label: "ATS Audit" },
  { date: "Dec 03", atsScore: 84, matchScore: 84, label: "Northstar Match" },
];

export function buildMarkdownReport(analysis: AnalysisSummary): string {
  const lines: string[] = [
    `# ResumeIQ Analysis Report — ${analysis.title}`,
    "",
    `- **Resume File:** ${analysis.resumeFileName}`,
    `- **Analysis Type:** ${analysis.analysisType === "job_match" ? "Job Description Match" : "Heuristic ATS Audit"}`,
    ...(analysis.jobTitle && analysis.companyName
      ? [`- **Target Role:** ${analysis.jobTitle} at ${analysis.companyName}`]
      : []),
    `- **Overall Score:** ${analysis.overallScore}/100 _(Application-specific heuristic score — not a certified ATS guarantee)_`,
    `- **Generated:** ${new Date(analysis.createdAt).toLocaleString("en-US")}`,
    "",
    "## Score Breakdown",
    ...analysis.scoreBreakdown.map(
      (item) => `- **${item.label}:** ${item.score}/${item.maxScore} — ${item.rationale}`
    ),
    "",
    "## Matched Skills",
    analysis.matchedSkills.length ? analysis.matchedSkills.join(", ") : "None recorded",
    "",
    "## Missing Skills",
    analysis.missingSkills.length ? analysis.missingSkills.join(", ") : "None",
    "",
    "## Strengths",
    ...analysis.strengths.map((s) => `- ${s}`),
    "",
    "## Recommendations (Original -> Improved)",
    ...analysis.recommendations.flatMap((rec) => [
      `### ${rec.section} (${rec.priority.toUpperCase()} priority)`,
      `- **Original:** ${rec.original}`,
      `- **Improved:** ${rec.improved}`,
      `- **Why:** ${rec.reason}`,
      "",
    ]),
  ];

  return lines.join("\n");
}
