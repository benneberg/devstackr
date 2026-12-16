# DevTools Platform

[![CI](https://img.shields.io/github/actions/workflow/status/OWNER/REPO/ci.yml?branch=main&label=CI%20Build%20%26%20Tests&logo=github)](./.github/workflows/ci.yml)
[![Security Audit](https://img.shields.io/github/actions/workflow/status/OWNER/REPO/security.yml?branch=main&label=Security%20Audit&logo=github)](./.github/workflows/security.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?logo=nodedotjs&logoColor=white)](./package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](./package.json)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](./vite.config.ts)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](./server.ts)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](./index.css)
[![Storage](https://img.shields.io/badge/Local--First-IndexedDB_v2-F59E0B)](./lib/ideaVaultDb.ts)

> Replace `OWNER/REPO` in the CI and Security badge URLs above with your GitHub `<owner>/<repo>` slug after pushing to enable live workflow status badges.

A unified **Developer Operating Layer** bringing together **50+ engineering utilities**, **capability-driven pipeline orchestration**, **local-first project & idea tracking (IdeaVault)**, and **structured technical documentation (12 built-in templates)** in one fast, responsive workspace.

---

## Core Capabilities

- **Modular Tool Catalog (50+ Tools)**: Security, Data, Design, Infrastructure, and Utility tools running locally in your browser (`JWT Decoder`, `JSON/YAML/CSV` converters, `Cron` parser, `Diff` checker, regex tester, and more).
- **Capability Registry & Duplicate Prevention**: Canonical `one capability -> one tool` mapping (`core/capabilities/registry.ts`) paired with automated tool certification badges (`Stable`, `Certified`, `Candidate`, `Draft`).
- **AI-Assisted Pipeline Builder**: Decomposes natural-language intent into validated multi-step tool pipelines, executes transformations sequentially, and exports runs directly into a **Proof of Concept Report** via **Save to PoC Report**.
- **Projects & Ideas (IdeaVault)**: Local-first **IndexedDB (`IdeaVaultDB` v2)** project tracker with lifecycle stage graduation (`Spark` -> `Paper` -> `PoC` -> `Active` -> `Shipped` -> `Archived`), client-side JPEG screenshot compression, DevTools Pipeline/Workset linking, and full **IdeaVault v1 & v2 JSON import/export** with conflict handling (`copy`, `overwrite`, `skip`).
- **Technical Documents & Templates**: Two-pane Markdown section workspace seeded with **12 built-in engineering templates** (*Technical Paper, Research Notes, Feasibility Study, Technology Comparison, Engineering RFC, Technical Design Document, ADR, Engineering Specification, SRS, Implementation Plan, API / Protocol Specification, Proof of Concept Report*) plus custom templates, `.md` export with YAML front matter, and optional Gemini section drafting & completeness review.
- **DevToolbox Worksets**: Slide-over widget drawer with contextual tool suggestions and persisted workspace layouts.

---

## Quick Start

### Prerequisites

- **Node.js `>= 22.0.0`** (runs `server.ts` directly in production via native TypeScript support)
- **npm** (`npm ci` / `npm install`)

### Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. *(Optional for AI features)* Copy `.env.example` to `.env` and set your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```
   > All local tools, Projects/IdeaVault, and manual Markdown authoring work without an API key. Setting `GEMINI_API_KEY` enables the Pipeline AI Planner, Document AI Draft/Review Assist, and Expert Assistant.

3. Start the full-stack development server (Express 5 + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```

### Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts `server.ts` with Vite HMR/middleware on `http://localhost:3000` |
| `npm run lint` | Runs strict TypeScript typechecking (`tsc --noEmit`) |
| `npm test` | Runs unit tests (`tsx --test tests/*.test.ts`) |
| `npm run build` | Builds the Vite production bundle into `dist/` |
| `npm start` | Starts the production Node + Express server (`node server.ts`) |

---

## Project Structure

```text
/
├── .github/
│   ├── dependabot.yml              # Automated weekly npm & Actions dependency updates
│   └── workflows/
│       ├── ci.yml                  # Typecheck, unit tests, Vite build & production server smoke test
│       └── security.yml            # Server-only secret boundary check & npm audit
├── components/
│   ├── common/                     # Safe MarkdownRenderer & shared UI primitives
│   ├── dashboard/                  # Dashboard widgets & workset cards
│   ├── documents/                  # NewDocumentModal & TemplateLibraryModal
│   ├── projects/                   # IdeaFormModal & BackupImportModal (v1/v2 JSON)
│   ├── toolbox/                    # Slide-over ToolboxPanel & widget chrome
│   ├── tools/                      # Individual tool UIs (including IdeaVaultTool & DocumentTemplatesTool)
│   └── ToolRegistry.tsx            # Dynamic tool component loader
├── core/
│   └── capabilities/               # CapabilityRegistry, DuplicatePreventionEngine & types
├── data/
│   ├── documentTemplates.ts        # 12 built-in structured technical document templates
│   └── tools.ts                    # Central Tool catalog, capabilities, I/O types & runners
├── lib/
│   ├── ideaVaultDb.ts              # IndexedDB v2 store, write queue, compression, backup & Markdown export
│   ├── mockFirebase.ts             # LocalStorage-backed user state & workset persistence
│   └── pipelineService.ts          # Pipeline execution & validation helpers
├── pages/
│   ├── Dashboard.tsx               # Workspace overview (tools, projects, documents, worksets)
│   ├── Projects.tsx                # IdeaVault Projects workspace & detail view
│   ├── Documents.tsx               # Documents catalog & filters
│   ├── DocumentEditor.tsx          # Two-pane Markdown section editor + optional Gemini AI assist
│   ├── PipelineBuilder.tsx         # Multi-step pipeline composer + "Save to PoC Report"
│   ├── ToolCatalog.tsx             # Searchable tool directory
│   └── ToolDetail.tsx              # Tool runner, metadata & Open-Spec details
├── src/
│   └── services/                   # Capability, Certification & AI Pipeline API client services
├── tests/
│   └── platform.test.ts            # Unit tests for registry, certification, templates, backups & URLs
├── server.ts                       # Express 5 server & server-side @google/genai Interactions API routes
├── types.ts                        # Shared TypeScript interfaces & Capability union
├── App.tsx                         # HashRouter routes & unified dark-sidebar layout shell
└── TECHNICAL_README.md             # Deep-dive architecture & data layer documentation
```

---

## CI/CD & Quality Checks

The repository includes automated GitHub Actions workflows in `.github/workflows/`:

- **CI (`ci.yml`)**: Runs on every push and pull request to `main`/`master`:
  1. `npm run lint` (`tsc --noEmit`)
  2. `npm test` (unit test suite in `tests/platform.test.ts`)
  3. `npm run build` (`vite build`)
  4. Live production boot smoke test (`NODE_ENV=production node server.ts`, verifying `/`, SPA routing, and `/api/*` validation)
  5. Uploads the `dist/` production bundle artifact
- **Security & Code Hygiene (`security.yml`)**: Runs on pushes, PRs, and a weekly Monday schedule:
  1. Verifies `@google/genai` and `GEMINI_API_KEY` are never referenced in client-side source files
  2. Runs `npm audit --omit=dev --audit-level=high`

---

## Documentation

- **[TECHNICAL_README.md](./TECHNICAL_README.md)** — Full-stack runtime, Express 5 + Gemini Interactions API routes, Capability Registry, Certification scoring, IndexedDB v2 schema, and Backup v1/v2 specs.
- **[open-specs.md](./open-specs.md)** — Original v1.0 functional and non-functional specification contract.

---

## Security & Privacy

- **Local-First Workspace Data**: Tool transformations, DevToolbox state (`localStorage`), and Projects/Documents (`IdeaVaultDB` IndexedDB v2) stay strictly on your device.
- **Server-Side AI Boundary**: All Gemini API calls run exclusively through `server.ts` (`/api/gemini/*`) using `process.env.GEMINI_API_KEY` and `store: false`. No API secrets are exposed to browser bundles.
- **Safe Markdown & Links**: Rendered Markdown sanitizes link protocols via `safeExternalUrl` (`http:` / `https:` only) without raw HTML injection.
