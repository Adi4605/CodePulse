"""
resume_parser.py – Safe PDF/text extraction, PII redaction, and skill/project signal extraction.
"""
from __future__ import annotations

import base64
import io
import re
from typing import Any

from pypdf import PdfReader

MAX_PDF_BYTES = 3 * 1024 * 1024  # 3 MB decoded cap
MAX_RESUME_CHARS = 14_000
MAX_PDF_PAGES = 6

KNOWN_TECH_KEYWORDS = [
    "Python", "JavaScript", "TypeScript", "Java", "C++", "Go", "Rust", "SQL",
    "React", "Next.js", "Vue", "Node.js", "Express", "FastAPI", "Django", "Flask",
    "Spring Boot", "PostgreSQL", "MySQL", "MongoDB", "SQLite", "Redis", "Kafka",
    "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Linux", "Git", "GraphQL",
    "REST", "gRPC", "Microservices", "System Design", "CI/CD", "Terraform",
    "PyTorch", "TensorFlow", "Scikit-learn", "LangChain", "Pandas", "NumPy",
    "Tailwind", "WebRTC", "WebSockets", "OAuth", "JWT",
]

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_PHONE_RE = re.compile(
    r"(?<!\d)(?:\+\d{1,3}[\s.-]?(?:\(?\d{2,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}|\d{7,12})|\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\d{3}[\s.-]\d{3}[\s.-]\d{4})(?!\d)"
)


def extract_text_from_pdf_base64(b64_data: str) -> str:
    """Decode base64 PDF safely in memory and extract bounded readable text."""
    raw_b64 = (b64_data or "").strip()
    if "," in raw_b64 and raw_b64.lower().startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    if not raw_b64:
        raise ValueError("Empty PDF upload.")
    try:
        pdf_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise ValueError("Invalid base64 PDF payload.")

    if len(pdf_bytes) > MAX_PDF_BYTES:
        raise ValueError("PDF file exceeds 3 MB limit.")
    if not pdf_bytes.startswith(b"%PDF"):
        raise ValueError("Uploaded file is not a valid PDF document.")

    reader = PdfReader(io.BytesIO(pdf_bytes))
    if len(reader.pages) == 0:
        raise ValueError("PDF has no readable pages.")

    chunks: list[str] = []
    for page in reader.pages[:MAX_PDF_PAGES]:
        txt = page.extract_text() or ""
        if txt.strip():
            chunks.append(txt.strip())

    combined = "\n\n".join(chunks).strip()
    if not combined:
        raise ValueError("Could not extract readable text from this PDF (it may be a scanned image). Please paste resume text directly.")
    return combined[:MAX_RESUME_CHARS]


def redact_sensitive_pii(text: str) -> str:
    """Strip personal emails and phone numbers before sending resume content to external LLMs."""
    cleaned = _EMAIL_RE.sub("[EMAIL_REDACTED]", text or "")
    cleaned = _PHONE_RE.sub("[PHONE_REDACTED]", cleaned)
    return cleaned.strip()[:MAX_RESUME_CHARS]


def analyze_resume_text(raw_text: str) -> dict[str, Any]:
    """Produce a sanitized resume digest with detected skills and section preview."""
    sanitized = redact_sensitive_pii(raw_text)
    if len(sanitized) < 40:
        raise ValueError("Resume text is too short. Please include at least your skills and a project or experience.")

    lower_text = sanitized.lower()
    detected_skills: list[str] = []
    for kw in KNOWN_TECH_KEYWORDS:
        kw_l = kw.lower()
        pattern = rf"(?<![a-z0-9]){re.escape(kw_l)}(?![a-z0-9])"
        if re.search(pattern, lower_text):
            detected_skills.append(kw)

    lines = [ln.strip() for ln in sanitized.splitlines() if ln.strip()]
    summary_preview = "\n".join(lines[:14])[:1200]

    return {
        "sanitized_text": sanitized,
        "detected_skills": detected_skills[:20],
        "preview": summary_preview,
        "char_count": len(sanitized),
    }
