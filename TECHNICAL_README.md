# DevTools Platform — Technical Documentation

## 1. Architecture Overview

DevTools Platform is a full-stack TypeScript application pairing a **React 19 + Vite 6** frontend with an **Express 5** backend (`server.ts`) running on port `3000`.

- **Development (`npm run dev`)**: `tsx server.ts` starts Express and mounts Vite in `middlewareMode: true` for instant SPA serving alongside `/api/gemini/*` backend routes.
- **Production (`npm run build && npm start`)**: `vite build` compiles static assets to `dist/`, and `node server.ts` (running natively on Node `>= 22`) serves `dist/` plus an Express 5-compatible SPA fallback middleware (excluding `/api/*` paths) alongside the API endpoints.

### Core Stack

| Layer | Technology |
| --- | --- |
| UI & Routing | React 19, TypeScript 5.8, React Router v7 (`HashRouter`), Tailwind CSS 4 |
| Backend Server | Express 5 (`server.ts`), Node.js `>= 22` |
| AI Integration | `@google/genai` Interactions API (`ai.interactions.create`, `gemini-4-hydrogen`) |
| Local Persistence | IndexedDB v2 (`IdeaVaultDB` in `lib/ideaVaultDb.ts`) + `localStorage` (`lib/mockFirebase.ts`) |
| Markdown & Icons | `react-markdown`, `lucide-react`, `motion` |
| Testing & CI | Node native `node:test` (`tsx --test`), GitHub Actions (`ci.yml`, `security.yml`) |

---

## 2. Server-Side Gemini API Layer (`server.ts`)

All `@google/genai` SDK calls execute exclusively on the server via `GoogleGenAI` initialized with `process.env.GEMINI_API_KEY` and `User-Agent: 'aistudio-build'`. Every endpoint uses `ai.interactions.create` with `model: 'gemini-4-hydrogen'`, `store: false`, bounded input validation, and transient retry backoff (`withRetry`):

| Endpoint | Consumer | Purpose |
| --- | --- | --- |
| `POST /api/gemini/pipeline` | `src/services/pipelineService.ts` | Decomposes natural-language prompts into canonical capability arrays (`response_format` JSON schema) and diagnoses execution failures (`feedback`). |
| `POST /api/gemini/doc-assist` | `lib/ideaVaultDb.ts` (`DocAssistService`) | `draft_section` drafts grounded Markdown for one document section (marking missing facts as `[TODO: ...]`); `review_completeness` returns structured strengths & gap recommendations. |
| `POST /api/gemini/assistant` | `components/tools/ScraperExpert.tsx` | Engineering domain assistant using server-side allowlisted `EXPERT_PROMPTS` (`web-scraper`, `security-analyst`, `devops-engineer`, `frontend-architect`) and `thinking_level` (`low` / `high`). |

---

## 3. Tool Registry, Capabilities & Certification

### Tool Catalog (`data/tools.ts` & `components/ToolRegistry.tsx`)
Each tool implements the `Tool` interface in `types.ts` with `capabilities`, `inputTypes`, `outputTypes`, optional `openSpecs`, and an async client-side `run()` function.

### Capability Registry & Duplicate Prevention (`core/capabilities/registry.ts`)
- **`DuplicatePreventionEngine`**: Enforces the `one capability -> one canonical tool` invariant (`detectDuplicates`, `checkToolForConflicts`).
- **`CapabilityRegistry`**: Singleton registry indexing tools by `Capability` ID and throwing `CapabilityConflictError` if a second tool claims an already-registered capability.
- **`CapabilityMatcher`**: Resolves ordered capability arrays (`resolvePipeline`) into executable tools and reports missing capabilities.

### Certification System (`src/services/certificationService.ts`)
`CertificationSystem.evaluateTool(tool)` computes a weighted quality score from `openSpecs` (`0.4 * completeness + 0.4 * testCoverage + 0.2 * stability - knownIssuesPenalty`):
- `>= 0.85`: `stable`
- `>= 0.70`: `certified`
- `>= 0.50`: `candidate`
- `< 0.50` or missing `openSpecs`: `draft`

Tools rated `certified` or `stable` pass `CertificationSystem.isPipelineSafe(cert)`.

---

## 4. Pipeline Engine (`pages/PipelineBuilder.tsx`)

1. **Intent Planning**: `PipelinePlanner.parseIntentToCapabilities()` sends the user's goal and known capability identifiers to `POST /api/gemini/pipeline`.
2. **Resolution & Type Validation**: `CapabilityMatcher` resolves canonical tools and checks `DataType` compatibility (`inputTypes` / `outputTypes`) across adjacent steps, displaying stability/certification badges per step.
3. **Sequential Execution & PoC Export**: Runs each step's `run()` sequentially with intermediate output inspection. Users can click **Save to PoC Report** to create a pre-populated `proof-of-concept-report` `StructuredDocument` linked directly to the pipeline.

---

## 5. Projects (IdeaVault) & Document Templates (`lib/ideaVaultDb.ts`)

### IndexedDB Schema (`IdeaVaultDB`, version `2`)
Upgrades additively while preserving v1 `ideas` records:
- **`ideas`**: Stores `IdeaItem` records (`id`, `status`, `category`, `shortDescription`, `notes`, `tags`, links, compressed JPEG `images`, legacy `docs`, `linkedDocumentIds`, `linkedPipelineIds`, `linkedWorksetIds`).
- **`documents`**: Stores `StructuredDocument` records with `templateSnapshot`, ordered `DocumentSection[]`, `metadata`, and bidirectional `relationships` (`ideaIds`, `documentIds`, `pipelineIds`).
- **`templates`**: Stores `DocumentTemplate` records; idempotently seeded on first database open with the **12 built-in templates** from `data/documentTemplates.ts` (`isBuiltIn: true`) alongside user-created custom templates.

### Key Engineering Safeguards in `lib/ideaVaultDb.ts`
- **Serialized Per-Document Save Queue (`enqueueDocSave`)**: Guarantees rapid debounced autosaves in `DocumentEditor.tsx` never overwrite newer edits out of order.
- **Client-Side Image Compression (`IdeaService.compressImageFile`)**: Scales uploaded images (max `1400px`) and compresses them as JPEG (`0.8` quality) via `<canvas>` to keep IndexedDB payloads compact.
- **Non-Destructive Legacy Conversion (`DocumentService.createFromLegacyDoc`)**: Converts legacy `idea.docs` attachments into standalone `StructuredDocument` records without deleting or mutating the original attachment.
- **IdeaVault v1 & v2 Backup Engine (`BackupService`)**: Parses both v1 (`{ app: 'IdeaVault', version: 1, ideas }`, raw arrays, or single idea objects) and v2 (`backupVersion: 2` bundles with ideas, documents, and custom templates) with user-selectable conflict resolution (`copy`, `overwrite`, `skip`).
- **Safe Markdown Assembly & Rendering**: `DocumentService.assembleMarkdown()` compiles YAML front matter + enabled sections in order; `components/common/MarkdownRenderer.tsx` enforces `safeExternalUrl` (`http:` / `https:` only) so unsafe schemes like `javascript:` or `data:` cannot become clickable links.

---

## 6. Routing & Navigation (`App.tsx`)

| Route | Page | Purpose |
| --- | --- | --- |
| `/` | `Dashboard` | Workspace overview: stats, Smart Workset banner, Projects summary, Documents summary, Favorites & Recent tools |
| `/projects`, `/projects/:id` | `Projects` | IdeaVault Cards/Compact catalog, stage graduation, image uploads, PoC links, and JSON backup import/export |
| `/documents` | `Documents` | Document catalog, status/type filters, template creation modal, and Markdown exports |
| `/documents/:id` | `DocumentEditor` | Two-pane outline + section Markdown editor, full preview, `.md` export, and optional Gemini AI draft/review drawer |
| `/tools`, `/tools/:id` | `ToolCatalog` / `ToolDetail` | 50+ tools discovery and standalone tool execution |
| `/pipelines`, `/pipelines/:id` | `PipelineBuilder` | Visual & AI-assisted multi-tool pipeline orchestration |

---

## 7. Automated Testing & CI/CD

- **Unit Tests (`npm test`)**: Executes `tests/platform.test.ts` via `tsx --test`, validating:
  - Zero duplicate capability conflicts across `TOOLS` and `CapabilityRegistry` enforcement
  - `CertificationSystem` scoring and pipeline safety gates
  - Integrity of all 12 built-in `DocumentTemplate` definitions
  - `DocumentService.assembleMarkdown` output and `BackupService.parseBackupJson` v1/v2 parsing
  - `safeExternalUrl` protocol allowlisting
- **GitHub Actions Workflows**:
  - `.github/workflows/ci.yml`: Runs `npm run lint`, `npm test`, `npm run build`, and a live `NODE_ENV=production node server.ts` HTTP smoke test.
  - `.github/workflows/security.yml`: Enforces the server-only Gemini SDK boundary and runs `npm audit --omit=dev --audit-level=high`.
  - `.github/dependabot.yml`: Schedules weekly npm and GitHub Actions version updates.
