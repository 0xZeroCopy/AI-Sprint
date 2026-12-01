# Resume–Job Match Checker Backend (Node.js)

A modular Node.js (ESM) REST API that parses resumes (`PDF`, `DOCX`, `TXT`), analyzes job descriptions, calculates transparent weighted match scores, identifies missing skills, and ranks **which skills to add first** using a hybrid engine (deterministic skill taxonomy + optional LLM semantic bridging with graceful fallback).

## Architecture Overview

- **Layered Design**: `Routes → Controllers → Services → Domain Engines → Repositories`
- **JWT Authentication**: Bcrypt password hashing, Bearer JWT verification, strict per-user resource ownership.
- **Pluggable Persistence**:
  - `STORAGE_DRIVER=memory` (default): Zero-setup in-memory repositories.
  - `STORAGE_DRIVER=mongo`: Mongoose-backed MongoDB repositories (`MONGO_URI`).
- **Hybrid Matching Engine**:
  - **Deterministic Backbone**: Boundary-safe skill extraction (`C++`, `C#`, `.NET`, `Node.js`, ambiguous `Go`/`C` context guards), section-aware evidence weighting (`Experience`/`Projects` > `Skills`), overlapping date-interval merging for Years of Experience, and weighted score re-normalization.
  - **Optional LLM Semantic Layer**: Supports OpenAI-compatible or Gemini APIs to bridge conceptual phrasing for missing skills and enrich advice, with automatic deterministic fallback on missing keys, timeouts, or invalid responses.
- **Prioritized Missing Skills ("What to Add First")**: Ranks gaps by Requirement Tier, JD Prominence, Implicit Resume Evidence (`add_immediately`), and Skill Adjacency (`adjacent` skills already owned).

## Setup & Run

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` in your browser to use the **ResuFit** web UI (Sign In, Resume Match Workspace, Resume Summary, Saved Reports).

To run with MongoDB persistence:

```bash
docker compose up -d
# Set STORAGE_DRIVER=mongo in .env
npm run dev
```

Run tests:

```bash
npm test
```

## Key API Endpoints (`/api/v1`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Storage & matching engine status |
| `POST` | `/auth/register` | No | Register user & receive JWT |
| `POST` | `/auth/login` | No | Authenticate & receive JWT |
| `GET` | `/auth/me` | Yes | Current user profile |
| `POST` | `/resumes` | Yes | Upload (`resume` file) or submit `resumeText`; deduplicates via SHA-256 |
| `GET` | `/resumes` | Yes | List user's parsed resumes |
| `GET` | `/resumes/:id` | Yes | Get parsed resume details |
| `DELETE` | `/resumes/:id` | Yes | Delete a resume |
| `POST` | `/matches` | Yes | Compare `resumeId` (or inline `resumeText`/`resume` file) against `jobDescription` |
| `GET` | `/matches` | Yes | List past match reports |
| `GET` | `/matches/:id` | Yes | Get a match report |
