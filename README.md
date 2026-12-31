# AI News Reporter — SRE Portfolio Project

A public-facing, Inshorts-style AI News Reporter built with the **MERN stack** (`MongoDB`, `Express.js`, `React + Vite`, `Node.js`) and designed to be progressively deployed, monitored, and stress-tested using **Docker**, **Kubernetes**, **CI/CD**, **Terraform/AWS**, and **Prometheus + Grafana + Loki**.

## Status

**Phase 1 – MVP Application** is implemented and ready to run locally with MongoDB. See [Track.txt](./Track.txt) for live progress.

## Architecture (Phase 1)

```text
React + Vite Frontend (port 5173)
   └── Single Daily AI News Briefing view
        │  REST API
        ▼
Node.js + Express 5 Backend (port 5000)
   ├── /health, /health/live, /health/ready
   ├── /api/briefing/today (cached daily AI summary)
   ├── /api/news (AI-only articles)
   └── /api/news/ingest (fetch feeds & rebuild briefing)
        │
        ▼
MongoDB Atlas (Article + DailyBriefing collections)
        ▲
        │
AI RSS Ingestion Worker
   ├── TechCrunch AI, MIT Technology Review, The Verge AI, Google News AI
   ├── Runs embedded inside backend when ENABLE_EMBEDDED_WORKER=true
   └── Runs standalone via `npm run worker` (for Docker / Kubernetes)
```

## Local Setup

### 1. Configure MongoDB
Either:
- Create a free **MongoDB Atlas** cluster and copy the connection string, **or**
- Run local MongoDB / Docker MongoDB on `mongodb://localhost:27017/ai_news_reporter`.

### 2. Backend
```bash
cd backend
cp .env.example .env   # then set MONGO_URI in backend/.env
npm install
npm run dev            # starts API on http://localhost:5000
```

Optional standalone worker (set `ENABLE_EMBEDDED_WORKER=false` in `backend/.env`):
```bash
npm run worker
```

### 3. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev            # starts UI on http://localhost:5173
```

## Key SRE Features Already Built

- **Structured JSON logging** ready for Loki/Grafana aggregation.
- **Separate probes:** `/health/live` (process alive) and `/health/ready` (DB connected, returns `503` when DB is down).
- **Resilient RSS ingestion:** `Promise.allSettled` + 8-second timeout so one failing feed never blocks the rest.
- **Deduplication:** Unique index on `originalUrl` + MongoDB `$setOnInsert` upsert.
- **Overlap protection:** In-memory ingestion lock prevents concurrent runs.
- **Graceful shutdown:** Handles `SIGINT` / `SIGTERM` cleanly.
