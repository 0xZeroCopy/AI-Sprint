# ResuFit — Resume–Job Match Checker

A full-stack Node.js (ESM) application that parses resumes (`PDF`, `DOCX`, `TXT`, `MD`), analyzes job descriptions, calculates transparent weighted match scores, identifies missing skills, and ranks **which skills to add first** using a hybrid matching engine (deterministic skill taxonomy + optional LLM semantic bridging with automatic fallback).

Includes a JWT-authenticated REST API, pluggable **In-Memory** and **MongoDB** persistence, and a 4-screen **ResuFit** web interface built from Stitch (`login.html`, `index.html`, `summary.html`, `reports.html`).

---

## Architecture Overview

```mermaid
flowchart TD
    Client["ResuFit Frontend / REST Client"] --> Security["Express Middleware (Helmet, CORS, Trust Proxy, Rate Limiters)"]
    Security --> AuthMW["JWT Auth & Multer Upload Guard"]
    AuthMW --> Controllers["Controllers (Auth, Resume, Match, Health)"]
    Controllers --> Services["Services (AuthService, ResumeService, MatchService)"]

    Services --> Parser["Resume Parser (PDF, DOCX, TXT + Section & YoE Merger)"]
    Services --> JD["JD Analyzer (Must-have vs Nice-to-have + Seniority)"]
    Services --> Matcher["Skill Matcher & Taxonomy (Aliases + Ambiguity Guards)"]
    Services --> LLM["Optional LLM Adapter (OpenAI / Gemini + Deterministic Fallback)"]
    Services --> Scorer["Scoring Engine (Weighted Breakdown + Re-normalization)"]
    Services --> Priority["Priority Engine (What to Add First)"]

    Services --> RepoFactory["Repository Factory (STORAGE_DRIVER)"]
    RepoFactory --> MemRepo["In-Memory Repositories (Default)"]
    RepoFactory --> MongoRepo["MongoDB Repositories (Mongoose)"]
```

---

## Class & Domain Model Diagrams

### Services, Errors & Repository Abstractions

```mermaid
classDiagram
    class AppError {
        +string message
        +number statusCode
        +string code
        +any details
    }
    class ValidationError
    class AuthenticationError
    class ForbiddenError
    class NotFoundError
    class ConflictError

    AppError <|-- ValidationError
    AppError <|-- AuthenticationError
    AppError <|-- ForbiddenError
    AppError <|-- NotFoundError
    AppError <|-- ConflictError

    class AuthService {
        +register(email, name, password)
        +login(email, password)
        +verifyToken(token)
        +sanitizeUser(user)
    }

    class ResumeService {
        +ingestResume(userId, file, rawText, filename)
        +getResume(userId, resumeId)
        +listResumes(userId, pagination)
        +deleteResume(userId, resumeId)
    }

    class MatchService {
        +compareResumeToJob(input)
        +getReport(userId, reportId)
        +listReports(userId, pagination)
    }

    class LlmAdapter {
        +boolean isConfigured
        +analyzeSemanticGaps(resumeText, jdText, missingSkills)
    }

    class Repositories {
        +string driver
        +healthCheck()
        +close()
    }

    class MemoryRepositories
    class MongoRepositories

    Repositories <|.. MemoryRepositories
    Repositories <|.. MongoRepositories

    AuthService --> Repositories : uses users repo
    ResumeService --> Repositories : uses resumes repo
    MatchService --> ResumeService
    MatchService --> LlmAdapter
    MatchService --> Repositories : uses jobDescriptions & matchReports
```

### Data Entities & Ownership

```mermaid
classDiagram
    class User {
        +string id
        +string email
        +string name
        +string passwordHash
        +string createdAt
    }

    class Resume {
        +string id
        +string userId
        +string filename
        +string sourceType
        +string contentHash
        +string rawText
        +object parsed
        +string createdAt
    }

    class JobDescription {
        +string id
        +string userId
        +string title
        +string contentHash
        +string rawText
        +object parsed
        +string createdAt
    }

    class MatchReport {
        +string id
        +string userId
        +string resumeId
        +string jobDescriptionId
        +string resumeHash
        +string jdHash
        +string engineMode
        +number overallScore
        +object breakdown
        +array matchedSkills
        +array missingSkills
        +array recommendations
        +object summary
        +string createdAt
    }

    User "1" --> "*" Resume : owns
    User "1" --> "*" JobDescription : owns
    User "1" --> "*" MatchReport : owns
    Resume "1" --> "*" MatchReport : evaluated in
    JobDescription "1" --> "*" MatchReport : compared against
```

---

## Core Capabilities & Design Decisions

### 1. Resume Parsing & Extraction ([`src/domain/resumeParser.js`](src/domain/resumeParser.js), [`src/domain/skillMatcher.js`](src/domain/skillMatcher.js))
- **Multi-Format Ingestion**: Supports `.pdf` (`pdf-parse`), `.docx` (`mammoth`), and `.txt`/`.md` with 5 MB size limits and magic-byte verification.
- **Global + Section-Aware Extraction**: Cleans PDF line-wrap hyphens and bullet artifacts, extracts skills across the full document (preventing missed skills on multi-column layouts), and assigns evidence strength (`strong` in Experience/Projects = `1.0`, `listed` in Skills/Summary = `0.8`, `implicit` = `0.65`).
- **Boundary-Safe & Context-Guarded Matching**: Correctly handles symbols (`C++`, `C#`, `.NET`, `Node.js`), sentence-ending punctuation (`Postgres.`), file extensions (`server.js` ignored for `js`), and short ambiguous tokens (`Go`, `C`).
- **Interval-Merged Years of Experience**: Merges overlapping date ranges so concurrent jobs or internships are never double-counted.

### 2. Weighted Scoring & Dynamic Re-normalization ([`src/domain/scoringEngine.js`](src/domain/scoringEngine.js))
- **Required Skills (45%)**: Weighted by JD prominence (mention frequency + appearance in job title) and resume evidence credit.
- **Preferred Skills (15%)**: Evaluates nice-to-have skills; if a JD has no preferred section, weights automatically re-normalize across active components.
- **Experience & Seniority Alignment (20%)**: Compares merged YoE and seniority signals against JD requirements.
- **Domain Relevance (20%)**: Weighted keyword overlap between JD responsibilities and resume experience/projects.

### 3. Hybrid LLM Semantic Layer with Deterministic Fallback ([`src/domain/llmAdapter.js`](src/domain/llmAdapter.js))
- Deterministic scoring forms the reproducible numeric backbone.
- When `LLM_API_KEY` is configured (`openai`-compatible or `gemini`), the LLM adapter checks **only** currently missing JD skills for conceptual equivalents (`semanticBridges`) and rewrite suggestions (`tailoredAdvice`), bounded by `.max(20)` items and strict Zod validation against the missing-skill ID set.
- Automatically falls back to deterministic mode on missing keys, timeouts, network errors, or invalid JSON.

### 4. "What to Add First" Prioritization ([`src/domain/priorityEngine.js`](src/domain/priorityEngine.js))
Ranks missing skills (`0–100` priority score) by:
- **Implicit Signals (`add_immediately`)**: Candidate demonstrated the behavior without naming the keyword (e.g., `"automated deployment pipelines"` → `CI/CD`).
- **Requirement Tier & JD Prominence**: Required vs. preferred, job title mentions, and repetition.
- **Taxonomy Adjacency**: High-ROI gaps closely related to skills the candidate already owns (e.g., `JavaScript` + `React` → `TypeScript`).

### 5. Security, Validation & Resilience
- **JWT Auth & Ownership**: `bcryptjs` password hashing, Bearer JWT verification checking live user existence, and strict `userId` scoping on every query. `JWT_SECRET` enforces `.min(32)` and rejects placeholder `replace-with*` values in `production`.
- **Rate Limiting & Proxy Support**: Configurable `TRUST_PROXY`, global `/api/` limiter (`120` req / 15 min), and strict auth limiter (`10` req / 15 min on `/api/v1/auth/login` and `/api/v1/auth/register`), bypassed when `NODE_ENV=test`.
- **Input & Cache Guards**: Rejects `resumeText` or `jobDescription` exceeding `20,000` characters (`400 ValidationError`). Deduplicates resumes via normalized SHA-256 and caches match reports using `resumeHash`, `jdHash` (incorporating `jobTitle`), and `engineMode`.
- **Graceful Shutdown & Localhost DB Binding**: Server shutdown enforces a 10-second forced-exit timer (`.unref()`), and `docker-compose.yml` binds MongoDB strictly to `127.0.0.1:27017:27017`.

---

## Frontend UI (ResuFit)

Served statically from `public/` by Express:
- [`public/login.html`](public/login.html) — Sign In & Create Account with live backend health status.
- [`public/index.html`](public/index.html) — Resume Match Workspace (file drag-and-drop, raw text mode, saved resume reuse, weighted score breakdown, ranked **"What to add first"** list, and normalized alias chips).
- [`public/summary.html`](public/summary.html) — Resume Summary (detected sections, YoE estimate, extracted bullets, and evidence-tagged skill badges).
- [`public/reports.html`](public/reports.html) — Saved Match Reports history with direct links to reopen reports or inspect resume summaries.

---

## Project Structure

```text
├── docker-compose.yml              # MongoDB 7 local service (bound to 127.0.0.1:27017)
├── .env.example                    # Environment configuration template
├── public/                         # ResuFit frontend (HTML + modular ESM JS)
│   ├── index.html
│   ├── login.html
│   ├── summary.html
│   ├── reports.html
│   └── js/
├── src/
│   ├── app.js                      # Express app composition, Helmet CSP, rate limiters, static UI
│   ├── server.js                   # HTTP entrypoint & graceful shutdown
│   ├── config/env.js               # Zod-validated environment configuration
│   ├── controllers/                # Auth, Resume, Match, Health controllers
│   ├── domain/                     # Parsers, Taxonomy, Matcher, LLM Adapter, Scoring & Priority engines
│   ├── middleware/                 # JWT Auth, Multer upload + magic bytes, Zod validator, Error handler
│   ├── repositories/
│   │   ├── index.js                # Driver selector (memory | mongo)
│   │   ├── memory/                 # In-memory repositories
│   │   └── mongo/                  # Mongoose connection, schemas, and repositories
│   ├── routes/                     # /api/v1 route definitions
│   ├── services/                   # AuthService, ResumeService, MatchService
│   └── utils/                      # AppError hierarchy, SHA-256 hash, Pino logger, asyncHandler
└── tests/
    ├── unit/                       # Unit tests for matcher, parser, JD analyzer, scoring, priority, LLM fallback
    └── integration/                # End-to-end API & UI serving tests (supertest)
```

---

## API Endpoints (`/api/v1`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Storage driver & matching engine status |
| `POST` | `/auth/register` | No | Register user & issue JWT (rate-limited: 10 / 15 min) |
| `POST` | `/auth/login` | No | Authenticate user & issue JWT (rate-limited: 10 / 15 min) |
| `GET` | `/auth/me` | Yes | Current authenticated user profile |
| `POST` | `/resumes` | Yes | Upload (`resume` file) or submit `resumeText`; deduplicates via SHA-256 |
| `GET` | `/resumes` | Yes | List user's parsed resumes (`limit`, `offset`) |
| `GET` | `/resumes/:id` | Yes | Get parsed resume details, sections, and matched aliases |
| `DELETE` | `/resumes/:id` | Yes | Delete a user-owned resume |
| `POST` | `/matches` | Yes | Compare `resumeId` (or inline `resumeText`/`resume` file) against `jobDescription` |
| `GET` | `/matches` | Yes | List user's saved match reports (`limit`, `offset`) |
| `GET` | `/matches/:id` | Yes | Retrieve a specific match report |

---

## Setup & Run

### 1. In-Memory Mode (Zero External Setup)

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### 2. MongoDB Mode

```bash
docker compose up -d
# In .env set:
# STORAGE_DRIVER=mongo
# MONGO_URI=mongodb://127.0.0.1:27017/resume_matcher
npm run dev
```

### 3. Run Tests

```bash
npm test
```

Runs all unit and API integration tests (`node --test tests/unit/*.test.js tests/integration/*.test.js`).

---

## Consolidated Prompts & Build Specification

This project was built iteratively from the following user prompts:

1. **System Design & Core Requirements**
   - Design and discuss a reasonably complex Node.js backend for a resume–job match checker before coding: parse a provided resume, compare it with a job description given as text, calculate match quality, list missing skills, and suggest which ones to add first.
2. **Architecture Choices & Design Critique**
   - Use **JavaScript** (ESM), **Hybrid** matching with a strong deterministic fallback, **stateless/in-memory** storage first and then **MongoDB**, support **PDF, DOCX, and plain text** resumes + raw text job descriptions, and add **JWT user authentication**.
   - Critique ("argue against") the initial design to harden edge cases before building, then implement the backend.
3. **Frontend Integration (Stitch) & Full-Stack Wiring**
   - Fetch the saved UI screens from Stitch project `11918323287054725127` (*ResuFit*: Sign In, Resume Match Workspace, Resume Summary, Saved Reports), implement the frontend, and complete the backend static serving and database configuration.
4. **Git Plumbing**
   - Create a `.gitignore` and initialize repository plumbing.
5. **Security & Production Hardening**
   - Enforce `.min(32)` on `JWT_SECRET` and reject `replace-with*` placeholder secrets in production.
   - Bind MongoDB port in `docker-compose.yml` to `127.0.0.1:27017:27017`.
   - Configure `trust proxy` and add a strict rate limiter (`10` req / 15 min) on `/api/v1/auth/login` and `/api/v1/auth/register` outside `test`.
   - Include `jobTitle` in `jdHash` for accurate match report caching, cap `resumeText` and `jobDescription` at `20,000` characters, cap LLM schema arrays (`semanticBridges`, `tailoredAdvice`) at `.max(20)`, and add a 10s forced-exit timeout in `shutdown()`.
6. **Documentation**
   - Update `README.md` with architecture/class diagrams, full-stack documentation, and these consolidated prompts.
