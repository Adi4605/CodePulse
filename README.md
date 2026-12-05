# CodePulse Arena

Interactive coding interview prep platform combining **Python DSA execution & step-by-step dry-run visualization**, a **35-challenge SQL Studio**, **Spaced Repetition**, **Multi-User Accounts & Cloud Sync**, and a **BYOK AI Mock Interviewer** powered by the student's own resume and API key.

## Core Modules

- **Python Studio & Dry-Run Visualizer (`backend/`, `frontend/`)**
  - Curated 12-day DSA curriculum with in-browser code execution, test runner, custom test input, complexity checks, and step-by-step Python execution trace / variable inspection.
  - Personal coding notes, custom problem sharing (`owner_id`-scoped), and Ctrl+K **Quick Revise** flashcards & pattern drills.
- **SQL Studio (`backend/routers/sql.py`)**
  - 35 SQL challenges powered by isolated in-memory SQLite databases across core joins, aggregations, window functions, CTEs, and analytics queries.
- **AI Mock Interviewer — BYOK (`backend/routers/interview.py`, `backend/llm_client.py`)**
  - **Bring Your Own Key (BYOK):** Students use their own **Google Gemini**, **OpenAI**, or **Groq** API key (never stored on the server; sent per request via `X-LLM-Api-Key`).
  - **Resume Upload & PII Redaction:** Supports PDF & text resumes (`backend/resume_parser.py`), automatically redacts emails/phones, detects technical skills, and lets students preview or edit extracted text.
  - **Adaptive Technical Rounds:** Resume Deep-Dive, Resume + Paired CodePulse Python/SQL Live Challenge (with problem statement & table context), and Behavioral & System Design rounds, complete with voice dictation/read-aloud, live elapsed timer, and structured AI scorecard.
- **Multi-User Accounts & JSON Backups (`backend/routers/auth.py`, `backend/database.py`)**
  - PBKDF2 password hashing, HMAC-signed session tokens, one-time recovery key reset, guest-to-account progress merge, and full Version 2 JSON export/import (Python & SQL progress, notes, resume, and mock interview scorecards).

## Local Setup

### Prerequisites
- Python 3.11+
- Node.js 18+

### 1. Backend
```powershell
cd backend
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev -- --host --port 5173
```

Open `http://127.0.0.1:5173` in your browser (or use `launch-studio.bat` / `stop-studio.bat` on Windows).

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

## Deployment (Docker / Render)

- Root `Dockerfile` builds the Vite frontend bundle and serves both API + SPA cleanly via FastAPI/Uvicorn (`PORT` defaults to `8000`).
- `render.yaml` is pre-configured for single-service deployment with persistent SQLite disk mount (`/var/data`) and `CODEPULSE_AUTH_SECRET`. See `.env.example` for optional environment variables.

## License

MIT (`LICENSE`)
