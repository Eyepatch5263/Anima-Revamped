# ANIMA — Narrative Anime & Manga Index

![React 19](https://img.shields.io/badge/React-19-20232a?style=flat&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646cff?style=flat&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?style=flat&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-11110f?style=flat&logo=express&logoColor=white)
![tRPC](https://img.shields.io/badge/tRPC-v11-2596be?style=flat&logo=trpc&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-Vector_DB-f14337?style=flat)
![Transformers.js](https://img.shields.io/badge/Transformers.js-GTE_Small-ffd21e?style=flat&logo=huggingface&logoColor=black)
![WebLLM](https://img.shields.io/badge/WebLLM-Qwen2.5_3B-4f46e5?style=flat)
![AniList](https://img.shields.io/badge/AniList-GraphQL-02a9ff?style=flat&logo=anilist&logoColor=white)
![MangaDex](https://img.shields.io/badge/MangaDex-Reader-ff6740?style=flat)

An editorial-grade anime and manga discovery, reading, and recommendation platform built with a **Midnight Editorial** aesthetic. Combines live **AniList** and **MangaDex** integrations with a **browser-native hybrid AI recommendation engine** and **2D latent vector atlas** backed by **Qdrant**.

## Features & Functionalities

### 1. Anime Search, Discovery & Collections (`/`, `/collection/:collection`, `/anime/:id`)
- **Live AniList Index**: Fetches real-time trending anime, instant title/genre search, and four curated archive rails (**04 Seasonal**, **05 Upcoming**, **06 Popular**, **07 Top Rated**) with dedicated collection views (`/collection/seasonal`, `/collection/upcoming`, `/collection/popular`, `/collection/top`).
- **Anime Detail Files (`/anime/:id`)**: Full synopsis, studio/format/episode/score metadata, embedded YouTube trailers, related works rail, AniList community recommendations, and direct watchlist controls.

### 2. Manga Search & Print Archive (`/manga`, `/manga/:id`)
- **AniList Manga Catalog (`/manga`)**: Live search and multi-facet filtering by **Genre**, **Release Year**, **Publication Status** (`Releasing`, `Finished`, `Not yet released`, `Hiatus`, `Cancelled`), and **Format** (`Manga`, `Light Novel`, `Novel`, `One-shot`), with paginated loading.
- **Manga Detail Files (`/manga/:id`)**: Chapter/volume counts, genres, synopsis, related works, and one-click favorite saving.

### 3. MangaDex Reading Room (`/reader`)
- **Catalog Search & Chapter Ledger**: Search MangaDex titles (filtered to safe/suggestive records with English chapters) and browse/filter the full numerically ordered chapter list.
- **Proxied Image Delivery**: Server-side proxies (`/api/mangadex/cover/:mangaId/:filename` and `/api/mangadex/page/:chapterId/:pageIndex`) handle MangaDex headers and cover fallbacks cleanly.
- **Reader Controls**: Switch between `Data saver` and `Original` image quality, step through chapters with Previous/Next controls, and automatically resume from your last read chapter on the Home **Return to the page** desk.

### 4. Personal Watchlist & Reading Library (`/library`, `/watchlist`, `/manga/favorites`)
- **Watchlist & Episode Tracking (`/watchlist`)**: Maintain anime status (`Watching`, `Plan to watch`, `Completed`) and track episode progress locally in the browser.
- **Manga Favorites (`/manga/favorites`)**: Dedicated shelf for saved print titles.
- **Unified Library (`/library`)**: Combines saved anime and favorite manga in one filterable ledger (filter by medium `All / Anime / Manga`, anime watch status, and sort by `Recently saved`, `Title A–Z`, or `AniList index`).

### 5. Browser-Native AI Recommendation Engine (`/recommendations`, `/vector-engine`)
- **Query Complexity Routing (`isSimpleQuery`)**: Simple keyword/genre queries skip the LLM and embed directly; complex multi-clause queries decompose into 8 semantic dimensions (`strict_relationships`, `core_concepts`, `character_archetypes`, `conflict_types`, `power_systems`, `strategic_elements`, `philosophical_elements`, `world_elements`).
- **In-Browser Workers**:
  - **LLM Worker**: `Qwen2.5-3B-Instruct-q4f16_1-MLC` via WebLLM (WebGPU) with deterministic rule-based fallback.
  - **Embedding Worker**: `Xenova/gte-small` (384D, mean pooling, L2-normalized) via Transformers.js (WebGPU / ONNX WASM).
  - **Reranker Worker**: `Xenova/ms-marco-MiniLM-L-6-v2` cross-encoder (`x^0.3` calibrated) + genre/tag Jaccard MMR (`lambda = 0.85`) to produce the **Top 16** results.
- **Backend Qdrant Retrieval (`POST /api/recommendations`)**: Qdrant batch search + exact missing-vector cosine completion, Reciprocal Rank Fusion (RRF), native `is_adult` / `Hentai` filtering (controlled by the **Adult 18+** switch), popularity log-scaling, and `start_year` recency boosting.
- **Execution Console & WebGPU Setup Modal**: Live stage-by-stage log stream, JSON export, and 1-click copy modal for Linux Chrome WebGPU flags.

### 6. Latent Vector Atlas (`/discover`)
- **Interactive 2D Embedding Space**: Projects all `14,321` vectors from Qdrant (`anime-semantic-multivector-gte`) to 2D via PCA on a high-DPI HTML5 canvas (`/api/qdrant/points`).
- **Explore & Inspect**: Smooth drag-to-pan, cursor-centered scroll-wheel zoom, title/genre/studio search, genre cluster highlighting, floating hover metadata cards, and click-to-trace nearest semantic neighbors.

---

## Recommendation Pipeline Architecture

![Recommendation Pipeline Architecture](docs/architecture-diagram.svg)

---

## Route Map

| Route | Purpose |
| :--- | :--- |
| `/` | Home editorial index, AniList trending search, continue desks, and collection rails |
| `/collection/:collection` | Full paginated AniList collection (`seasonal`, `upcoming`, `popular`, `top`) |
| `/anime/:id` | Anime detail page, trailer, relations, and watchlist controls |
| `/manga` | Filterable AniList manga & light novel archive |
| `/manga/:id` | Manga detail page and favorite toggle |
| `/reader` | MangaDex search, chapter ledger, and page-by-page reading room |
| `/library` | Unified personal anime + manga library |
| `/watchlist` | Dedicated anime watchlist & episode tracker |
| `/manga/favorites` | Dedicated favorite manga shelf |
| `/recommendations` | Browser-native AI anime recommendation engine + Execution Console |
| `/discover` | 2D PCA Qdrant embedding-space explorer |

---

## Tech Stack

- **Frontend**: React 19, Vite 7, Tailwind CSS v4, Wouter, Lucide React
- **Browser AI**: `@huggingface/transformers` (`Xenova/gte-small`, `Xenova/ms-marco-MiniLM-L-6-v2`), `@mlc-ai/web-llm` (`Qwen2.5-3B-Instruct-q4f16_1-MLC`)
- **Backend**: Express, tRPC v11, Zod, Drizzle ORM (`mysql2`)
- **Vector DB & APIs**: Qdrant (`anime-semantic-multivector-gte`), AniList GraphQL API, MangaDex API
- **Testing & Tooling**: TypeScript, Vitest, `tsx`, pnpm

---

## Quick Start

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Environment Variables (Optional)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `QDRANT_URL` | `http://localhost:6333` | Local or Qdrant Cloud endpoint URL |
| `QDRANT_API_KEY` | *(empty)* | Qdrant Cloud API key (`api-key` header) |
| `QDRANT_COLLECTION` | `anime-semantic-multivector-gte` | Target Qdrant multivector collection |
| `PORT` | `5173` | Express + Vite server port |

### 3. Run & Verify

```bash
npm run dev      # Start Express + Vite dev server
npm run check    # TypeScript type check (tsc --noEmit)
npm test         # Run Vitest unit tests
npm run build    # Build production client bundle
```

> **Note (Linux Chrome/Chromium):** To enable `Qwen2.5-3B` WebLLM acceleration, enable `chrome://flags/#enable-unsafe-webgpu` and `chrome://flags/#enable-vulkan` and relaunch the browser. Without WebGPU, embeddings and cross-encoder reranking run on ONNX WASM with rule-based query decomposition.
