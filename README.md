# AI News Reporter — SRE Portfolio Project

A public-facing, Inshorts-style AI News Reporter built with the **MERN stack** (`MongoDB`, `Express.js`, `React + Vite`, `Node.js`) and designed to be progressively deployed, monitored, and stress-tested using **Docker**, **Kubernetes**, **CI/CD**, **Terraform/AWS**, and **Prometheus + Grafana + Loki**.

## Status

Currently building **Phase 1 – MVP Application**. See [Track.txt](./Track.txt) for live progress.

## Planned Architecture

- **Frontend:** React + Vite (responsive short news cards)
- **Backend:** Node.js + Express REST API (`/health`, `/api/news`)
- **Worker:** Scheduled news ingestion & deduplication
- **Database:** MongoDB
- **AI (Phase 2):** Server-side summarization and daily briefing
