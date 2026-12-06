# CodePulse Arena

Interactive coding interview prep platform combining **Python DSA execution & step-by-step dry-run visualization**, a **35-challenge SQL Studio**, **Spaced Repetition**, **Multi-User Accounts & Cloud Sync**, and a **BYOK AI Mock Interviewer** powered by the student's own resume and API key.

## Core Modules

- **Python Studio & Dry-Run Visualizer (`frontend/src/workers/pyodideWorker.js`, `backend/`)**
  - Curated 13-day DSA curriculum with in-browser **Pyodide (CPython WebAssembly)** code execution and step-by-step `sys.settrace` Dry-Run variable visualization (5s timeout termination via Web Worker; automatic local fallback).
  - Personal coding notes, custom problem sharing (`owner_id`-scoped), and Ctrl+K **Quick Revise** flashcards & pattern drills.
- **SQL Studio (`backend/routers/sql.py`, `backend/sql_runner.py`)**
  - 35 SQL challenges powered by read-only in-memory SQLite sandboxes across joins, aggregations, window functions, CTEs, and analytics queries.
- **AI Mock Interviewer — BYOK (`backend/routers/interview.py`, `backend/llm_client.py`)**
  - **Bring Your Own Key (BYOK):** Supports **Google Gemini**, **OpenAI**, **Anthropic (Claude)**, **OpenRouter**, **Groq**, **DeepSeek**, **Mistral**, and **Custom OpenAI-Compatible HTTPS endpoints** with custom model IDs.
  - **Resume Upload & PII Redaction:** Supports PDF & text resumes (`backend/resume_parser.py`), automatically redacts emails/phones, preserves dates and metrics, detects skills, and lets students preview or edit extracted text.
  - **Adaptive Technical Rounds:** Resume Deep-Dive, Resume + Paired CodePulse Challenge (with problem statement & table context), and Behavioral & System Design rounds, complete with voice dictation/read-aloud, elapsed timer, and structured AI scorecard.
- **Dual Database & Cloud Sync (`backend/database.py`, `backend/routers/auth.py`)**
  - Uses **PostgreSQL** (`DATABASE_URL` / `POSTGRES_URL`) in serverless production (Vercel + Neon/Supabase) or **SQLite** automatically in local dev / Docker.
  - Scrypt password & recovery-key hashing, `HS256` JWTs with `token_version` revocation, guest-to-account sync (including saved solutions), and Version 2 JSON backups.

## Deployment Options

### Option 1: Deploy Free & Instant on Vercel + Neon Postgres (Recommended)
1. Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its `postgresql://...` connection string.
2. Import `Adi4605/CodePulse` into [Vercel](https://vercel.com) (`vercel.json` + `api/index.py` are pre-configured).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `DATABASE_URL` = your Neon/Supabase Postgres URL (`postgresql://...`)
   - `CODEPULSE_SECRET_KEY` = random 64-char hex string
   - `CODEPULSE_COOKIE_SECURE` = `true`
   - `CODEPULSE_TRUST_PROXY` = `true`
4. Deploy! Frontend loads via Vercel CDN, backend API runs serverless, and Python DSA runs inside each student's browser WebAssembly runtime.

### Option 2: Unified Docker / Render Container
- Root `Dockerfile` & `render.yaml` build and serve both frontend + backend together with persistent disk `/data/codepulse.db`.

## Local Setup

```powershell
# 1. Backend (uses local SQLite automatically when DATABASE_URL is unset)
cd backend
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# 2. Frontend
cd frontend
npm install
npm run dev -- --host --port 5173
```

Open `http://127.0.0.1:5173` (or run `launch-studio.bat` / `stop-studio.bat` on Windows).

## Running Tests & Lint

```powershell
# Backend unit tests
cd backend
python -m unittest discover -s tests -v

# Frontend lint, unit tests & production build
cd frontend
npm run lint
node --test tests/utils.test.mjs
npm run build
```

## License

MIT (`LICENSE`)
