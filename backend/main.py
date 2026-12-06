"""
main.py – FastAPI entry point for CodePulse Arena API and optional production SPA static serving.
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from routers import auth, interview, problems, retention, sql

app = FastAPI(title="CodePulse API", version="2.2.0", redirect_slashes=False)

_EXTRA_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CODEPULSE_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_EXTRA_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(interview.router, prefix="/api")
app.include_router(problems.router, prefix="/api")
app.include_router(sql.router, prefix="/api")
app.include_router(retention.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}


_DIST_DIR_ENV = os.environ.get("CODEPULSE_FRONTEND_DIST", "").strip()
_DIST_DIR = Path(_DIST_DIR_ENV) if _DIST_DIR_ENV else (Path(__file__).resolve().parent.parent / "frontend" / "dist")

if (_DIST_DIR / "index.html").is_file():
    _assets_dir = _DIST_DIR / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="static-assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = (_DIST_DIR / full_path).resolve()
        try:
            candidate.relative_to(_DIST_DIR.resolve())
        except ValueError:
            raise HTTPException(status_code=403, detail="Forbidden")
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_DIST_DIR / "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
