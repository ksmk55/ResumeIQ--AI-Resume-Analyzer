# ResumeIQ – AI-Powered Resume Analyzer

> Production-grade AI-powered Resume Analyzer SaaS built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas (Mongoose)**, **Auth.js**, and a **Python FastAPI** NLP & document-processing microservice.

## Current Development Phase

- **Phase 1: Project Initialization & Architecture** (Current)
- Phases 2–12: UI/UX & Dashboard, MongoDB Models, Auth, Document Parsing, NLP/FastAPI, ATS Scoring, JD Matching, AI Recommendations & Skill Gap Analysis, History & Analytics, Security & Testing, Deployment & Full Documentation.

## Architecture Overview

```text
+-----------------------+        HTTPS/JSON        +---------------------------+
|   Next.js Frontend    |  <-------------------->  |  Next.js Route Handlers   |
| (App Router, React,   |                          |  (/api/*, Auth.js, Zod,   |
|  Tailwind, shadcn/ui) |                          |   Mongoose, LLM Gateway)  |
+-----------------------+                          +-------------+-------------+
                                                                 |
                                        +------------------------+------------------------+
                                        | Internal HTTPS + X-API-Key                      |
                                        v                                                 v
                          +---------------------------+                     +---------------------------+
                          |  Python FastAPI Service   |                     |       MongoDB Atlas       |
                          | (PyMuPDF, python-docx,    |                     | (Users, Resumes, Jobs,    |
                          |  spaCy, TF-IDF / Cosine)  |                     |  Analyses)                |
                          +---------------------------+                     +---------------------------+
```

## Phase 1 Quickstart

### 1. Python AI Microservice

```bash
cd ai-service
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

Run tests:
```bash
pytest -v
```

### 2. Next.js Frontend

```bash
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Run verification checks:
```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Verify the health endpoints:
- AI Service: `http://localhost:8000/health`
- Next.js API: `http://localhost:3000/api/health`
