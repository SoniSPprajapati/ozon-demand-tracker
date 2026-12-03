# ozon-trend-radar

A free-source MERN-stack (MongoDB, Express, React, Node.js) trend and search-demand radar for **Ozon.ru** sellers. Discover rising Russian search queries, high-velocity products (using reviews growth as a proxy), and low-competition category opportunities — with cached **Russian → English** translations.

---

## Features

- **Adapter-based Data Collection:** Clean source adapters under `server/src/sources/` so live, CSV, and mock feeds can be swapped independently.
- **Google Trends (`geo=RU`, `hl=ru`):** Daily trending searches RSS + 7-day & 90-day interest-over-time (`0–100` relative index) with same-day MongoDB caching and `429` rate-limit protection.
- **Easy Wordstat & Ozon Seller CSV Imports:** Upload CSV/TSV files **or paste raw copy-pasted text directly from `wordstat.yandex.ru`** with live conversion preview and line-by-line validation.
- **Honest Trend & Opportunity Engine (`TRENDS.md`):**
  - All scores are bounded `0–100` and explicitly labeled **`ESTIMATE`** (no fake exact search volume).
  - Handles `< 2` days (`insufficient data`), minimum review/show baselines (`low confidence`), missing intermediate days, and zero baselines safely.
  - Tunable weights and thresholds stored in MongoDB (`Config`) and editable from the UI.
- **Two-Level Exclusion Filtering:** Category-level include/exclude flags + configurable keyword exclude list (blocks electronics/excluded items inside included categories).
- **Tracked Niches:** High-priority daily monitoring for custom Russian keywords with multi-day history and Google Trends charts.
- **Cached RU → EN Translation:** Pluggable adapters (`mymemory`, `libretranslate`, offline `dictionary`) backed by MongoDB cache; unknown Cyrillic shows `"translation unavailable"` instead of romanized Russian.
- **Dashboard UI (Vite + React + Tailwind + Recharts):** Overview, Category Explorer, Rising Queries, Demanding Products, Opportunity View, Tracked Niches, CSV Upload & Wordstat Paste, Settings, Data-Source Status panel, Worker Status panel, global **Real data only** toggle, **Delete all mock data** button, CSV export, and Dark/Light mode.

---

## Data Sources

| Data Source | Mode / Status | Cost | Flag (`isMock`) | Notes |
|---|---|---|---|---|
| **Google Trends (`geo=RU`)** | **Live** (RSS + 7d/90d interest) | Free | `false` | Labeled *"Google Trends - relative index, not search volume"*. Cached daily per keyword; stops gracefully on HTTP `429`. |
| **Yandex Wordstat** | **CSV / Raw Paste only** | Free | `false` | Copy-paste directly from `wordstat.yandex.ru` or upload CSV/TSV on the CSV Upload page. |
| **Ozon Seller Analytics** | **CSV Upload** | Free | `false` | Upload Seller product/query analytics CSV/TSV exports with sample template & strict validation. |
| **Ozon Live Adapter** | **DISABLED by default** (`ENABLE_OZON_LIVE=false`) | Free (needs RU proxy) | `false` | Direct HTTP from non-RU IPs hits Ozon `403` Antibot Challenge. Proxy-ready; never bypasses anti-bot/captchas. |
| **Mock Ozon Adapter** | **Test data only** | Free | `true` | Generates 7-day sample snapshots for UI/math testing. Every row shows a **`MOCK DATA`** badge and can be deleted in Settings. |

---

## Prerequisites

- **Node.js** v20+ (tested on v22.11.0) and **npm**
- **MongoDB** (local MongoDB Community Server on `mongodb://127.0.0.1:27017` **or** a MongoDB Atlas connection string)

---

## Setup Steps (Windows PowerShell)

Run the backend and frontend in **two separate PowerShell terminals** (do not chain commands with `&&` in Windows PowerShell 5.1).

### 0. Clone the Repository

```powershell
git clone https://github.com/SoniSPprajapati/ozon-demand-tracker.git
cd ozon-demand-tracker
```

### 1. Configure Environment Files

Copy the example env files before starting:

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Edit `server\.env` if using MongoDB Atlas (`MONGO_URI`) or a Russian proxy (`PROXY_URL`).

### 2. Terminal 1 — Start the Backend API (`/server`)

```powershell
cd server
npm install
npm start
```

The API listens on `http://localhost:5000` (health check: `http://localhost:5000/api/health`).

### 3. Terminal 2 — Start the React Dashboard (`/client`)

```powershell
cd client
npm install
npm run dev
```

Open the dashboard at `http://localhost:5173`.

---

## Environment Variables

Reference templates: [.env.example](./.env.example), [server/.env.example](./server/.env.example), and [client/.env.example](./client/.env.example).

### Backend (`server/.env`)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `5000` | Express API port |
| `NODE_ENV` | `development` | Node environment (`development` / `production`) |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/ozon_demand_tracker` | MongoDB local or Atlas URI |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin for the React client |
| `ENABLE_OZON_LIVE` | `false` | Enables live Ozon HTTP scraping (keep `false` unless using a verified RU proxy) |
| `ENABLE_GOOGLE_TRENDS` | `true` | Enables Google Trends (`geo=RU`) RSS & interest-over-time adapter |
| `ENABLE_MOCK_FALLBACK` | `true` | Allows running the Mock Ozon adapter for testing (`isMock=true`) |
| `ENABLE_CRON` | `true` | Enables daily `node-cron` background worker |
| `CRON_SCHEDULE` | `0 6 * * *` | Cron expression for daily worker runs (6:00 AM) |
| `PROXY_URL` | *(empty)* | Optional HTTP/HTTPS proxy URL for live Ozon requests |
| `PROXY_LIST` | *(empty)* | Optional comma-separated list of proxy URLs for rotation |
| `SCRAPER_CONCURRENCY` | `2` | Max concurrent requests in the polite scraper queue |
| `SCRAPER_MIN_DELAY_MS` | `1800` | Minimum random delay (ms) between live scraper requests |
| `SCRAPER_MAX_DELAY_MS` | `3500` | Maximum random delay (ms) between live scraper requests |
| `SCRAPER_MAX_RETRIES` | `2` | Max retries with exponential backoff on transient 5xx errors |
| `TRANSLATOR_PROVIDER` | `mymemory` | RU→EN provider: `mymemory` \| `libretranslate` \| `dictionary` |
| `LIBRETRANSLATE_URL` | `http://127.0.0.1:5001/translate` | Endpoint if using self-hosted LibreTranslate |
| `LIBRETRANSLATE_API_KEY` | *(empty)* | Optional API key for LibreTranslate |
| `MYMEMORY_EMAIL` | *(empty)* | Optional email for higher free MyMemory quota |

### Frontend (`client/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `/api` | Base URL for backend API requests (proxied to port 5000 by Vite in dev; works locally & in Codespaces) |

---

## Seeding & Deleting Mock Data

To populate MongoDB with 7 days of sample mock data (`isMock=true`) and initial trend scores:

```powershell
cd server
npm run seed:mock
```

To remove all mock records (`isMock=true`) at any time while keeping real Google Trends and CSV data:
- Open **Settings** in the dashboard and click **"Delete all mock data"**, or
- Call `DELETE http://localhost:5000/api/mock-data`.

---

## Running Tests & Production Build

From `server/`:

```powershell
npm run test:phase1
npm run test:phase2
npm run test:google-trends
```

From `client/`:

```powershell
npm run build
```

See [TRENDS.md](./TRENDS.md) for all scoring formulas, edge-case rules, and weight-tuning instructions.
