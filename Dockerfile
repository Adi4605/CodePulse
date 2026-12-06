# Stage 1: Build Vite React Production Frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Python 3.12 FastAPI + Static SPA Runner (Non-Root)
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CODEPULSE_FRONTEND_DIST=/app/frontend/dist \
    CODEPULSE_DB_PATH=/data/codepulse.db \
    PORT=8000

WORKDIR /app/backend

RUN useradd --create-home --shell /bin/bash appuser && \
    mkdir -p /data /app/frontend/dist && \
    chown -R appuser:appuser /app /data

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=appuser:appuser backend/ /app/backend/
COPY --from=frontend-build --chown=appuser:appuser /app/frontend/dist /app/frontend/dist

USER appuser
EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
