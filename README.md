# LogiX Frontend

English | [Tiếng Việt](README.vi.md)

**LogiX Frontend** is the Next.js App Router Experience layer for the **LogiX** multi-tenant B2B logistics and distribution management platform. Backend microservices ([LogiX-Backend](https://github.com/khailearntodev/LogiX-Backend)), accessed through the API Gateway, own business rules, persistence, tenant isolation, RBAC enforcement, and state transitions. This repository owns the web user experience, API contract consumption, and the AG-UI / CopilotKit BFF runtime adapter.


## Table of Contents

- [1. Functional Modules](#1-functional-modules)
- [2. Technology Stack](#2-technology-stack)
- [3. Architecture & Layer Boundaries](#3-architecture--layer-boundaries)
- [4. Prerequisites](#4-prerequisites)
- [5. Getting Started](#5-getting-started)
- [6. Available Scripts & Validation](#6-available-scripts--validation)
- [7. Repository Documentation](#7-repository-documentation)
- [8. Related Repository](#8-related-repository)

---

## 1. Functional Modules

The public landing page at `/` (`src/app/(public)`) provides product overview and an inbound demo request dialog. Authenticated operations and administration are organized into 15 feature modules under `src/features/`:

| Module | Primary Routes | Scope |
|---|---|---|
| `dashboard` | `/dashboard` | Operational overview, KPI summaries, and workflow entry points |
| `identity` | `/login`, `/register`, `/invite`, `/forgot-password`, `/reset-password`, `/settings/account`, `/settings/organization`, `/organization/[orgId]` | Authentication, member invitations, multi-tenant switching, RBAC roles/permissions management, and tenant AI instructions |
| `admin` | `/admin/organizations`, `/admin/users`, `/admin/contacts` | Platform administration for organizations, user accounts, and inbound demo/contact requests |
| `master-data` | `/master-data/customers`, `/master-data/products`, `/master-data/warehouses`, `/master-data/vehicles`, `/master-data/drivers` | Reference data management for customers, SKUs/products, warehouses, fleet vehicles, and drivers (including Vietnam geocoding and driver-account relinking) |
| `orders` | `/orders`, `/orders/new`, `/orders/[orderId]`, `/orders/[orderId]/edit` | Sales order creation, editing, and order lifecycle visibility |
| `inventory` | `/inventory` | Warehouse stock balances, reservations, and stock movement views |
| `shipments` | `/shipments`, `/shipments/[shipmentId]` | Order fulfillment, pick/pack workflows, and shipment tracking |
| `transport` | `/transport`, `/transport/new`, `/transport/[tripId]`, `/driver/trips`, `/driver/trips/[tripId]` | Delivery trip planning, dispatch, stop-sequence management, cancellation preview/confirmation, and responsive assigned-trip execution for drivers |
| `routes` | `/routes` | Interactive delivery route optimization and stop visualization powered by Leaflet (backed by backend VRP/OSRM service) |
| `forecast` | `/forecast` | Demand forecasting execution, horizon charts (Recharts), and stockout-risk analysis |
| `chat` | `/conversations` & global Copilot sidebar | AI Planner Copilot over CopilotKit + AG-UI protocol, featuring human-in-the-loop approval cards (`useInterrupt`), thread history, and local SQLite runner state |
| `schedules` | `/schedules` | Management of scheduled and recurring AI agent tasks |
| `ai-config` | Organization & AI settings | Tenant-level AI model provider and instruction configuration |
| `notifications` | `/notifications`, `/broadcasts` | Real-time Socket.IO event notifications and organization-wide broadcasts |
| `audit` | `/audit-logs` | Immutable system audit trail viewer and filterable activity log |

---

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| **Framework & Language** | Next.js 16.3 (App Router), React 19.2, TypeScript 5 |
| **Styling & UI Components** | Tailwind CSS v4 (`src/app/globals.css`), shadcn/ui (`radix-ui`, `@base-ui/react`, `lucide-react`, `sonner`, `cmdk`, `vaul`) |
| **Data Visualization & Mapping** | Recharts 3.8, Leaflet 1.9 |
| **AI Copilot & Agent Runtime** | CopilotKit 1.77 (`@copilotkit/react-core`, `@copilotkit/runtime`, `@copilotkit/sqlite-runner`, `better-sqlite3`), AG-UI Client (`@ag-ui/client`) |
| **Real-Time & Validation** | Socket.IO Client 4.8, Zod 4.6, `date-fns` 4.4 |
| **Localization & Theming** | JSON locale dictionaries (`src/locales/en.json`, `src/locales/vi.json`), `next-themes` (Light/Dark), `Inter` font (`latin`, `vietnamese`) |
| **Package Manager, Testing & CI** | pnpm 11.9.0, Vitest 5.0, ESLint 9 (`eslint-config-next`), GitHub Actions |

---

## 3. Architecture & Layer Boundaries

### System Integration

```mermaid
flowchart LR
    Browser["Browser Client"] --> AppRouter["Next.js App Router (src/app)"]
    AppRouter --> Features["Domain Features & UI (src/features, src/components)"]
    Features --> Transport["HTTP & WS Client (src/lib/api, Socket.IO)"]
    Features --> BFF["BFF Route Handlers (/api/copilotkit, /api/agent/threads)"]
    BFF --> Sqlite["Local SQLite Runner (.data/threads.db)"]
    Transport --> Gateway["LogiX-Backend API Gateway (REST & Socket.IO)"]
    BFF --> GatewayAgent["LogiX-Backend API Gateway (/api/v1/agent)"]
```

### Directory Structure

```text
LogiX-Frontend/
├── .github/workflows/ci.yml    # Lint, typecheck, and production build CI pipeline
├── docs/                       # Architecture contract, API contracts, ADRs, workflow guides
├── public/                     # Static brand assets (logo_logix.png, fav_logo_logix.png)
├── src/
│   ├── app/
│   │   ├── (public)/           # Public landing page and demo request flow
│   │   ├── (auth)/             # Login, registration, invitation, password recovery
│   │   ├── (workspace)/        # Authenticated operations, admin, and driver routes
│   │   ├── api/                # BFF route handlers (CopilotKit runtime & agent threads)
│   │   └── globals.css         # Tailwind CSS v4 theme and design tokens
│   ├── components/
│   │   ├── ui/                 # Domain-agnostic shadcn/ui primitives
│   │   └── shared/             # Domain-agnostic composed UI components
│   ├── features/               # 15 isolated domain feature modules
│   ├── lib/
│   │   ├── api/                # HTTP transport client, error mapping, generated contracts
│   │   ├── auth/               # Session and token adapters
│   │   ├── config/             # Validated environment and route configuration
│   │   ├── format/             # Formatting utilities
│   │   ├── i18n/               # Localization provider and helpers
│   │   ├── markdown/           # Markdown parsing utilities
│   │   ├── agui-server.ts      # Server-only AG-UI forwarding helper
│   │   └── sqlite-runner.ts    # Server-only CopilotKit SQLite thread persistence
│   └── locales/                # Global EN/VI JSON dictionaries
├── next.config.ts              # Next.js configuration (telemetry disabled)
├── vitest.config.mts           # Vitest unit/schema test configuration
└── package.json                # Workspace scripts and dependencies
```

### Dependency Matrix

| Source | May Import | Must Not Import |
|---|---|---|
| `src/app` | `features`, `components/shared`, `components/ui`, `lib` | Backend implementation |
| `src/features/<domain>` | Own internals, public entrypoints of other features, `components/shared`, `components/ui`, `lib` | `app`, internals of other features |
| `src/components/shared` | `components/shared`, `components/ui`, `lib` | `app`, `features` |
| `src/components/ui` | `components/ui`, `lib` | `app`, `features`, `components/shared` |
| `src/lib` | `lib` | `app`, `features`, `components` |

### Core Engineering Principles

- **Server Components by Default:** Pages and layouts compose features as Server Components; `"use client"` boundaries are isolated to interactive leaves and never import server-only modules.
- **Fail-Closed UI Authorization:** Client-side guards reflect backend RBAC permissions to keep the UI consistent, without substituting for server-side authorization.
- **Strict API Contract Boundary:** The frontend never accesses service databases directly, never invents state transitions, and enforces backend preview/confirmation flows for sensitive or AI-initiated mutations.
- **UI Completeness:** Every screen and component must maintain parity across Vietnamese (`vi.json`) and English (`en.json`) locales, Light and Dark theme tokens, and responsive layouts (mobile, tablet, desktop).

---

## 4. Prerequisites

- **Node.js** `22.x`
- **pnpm** `11.9.0`
- A running **LogiX-Backend** instance reachable through its API Gateway (default `http://localhost:3000/api/v1`) for authentication, business APIs, Socket.IO notifications, and AI agent runs.
- **Native Build Toolchain (OS-dependent):** `better-sqlite3` (used by `@copilotkit/sqlite-runner`) is a native Node.js addon; ensure C/C++ build tools and Python are available if prebuilt binaries are not published for your platform.

---

## 5. Getting Started

### 1. Clone and Install

```bash
git clone https://github.com/Yuhel187/LogiX-Frontend.git
cd LogiX-Frontend
pnpm install --frozen-lockfile
```

### 2. Configure Environment Variables

Create a `.env.local` file in the project root with local/placeholder values (never commit secrets or environment-specific credentials):

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
NEXT_PUBLIC_WS_URL=http://localhost:3000
LOGIX_AGUI_BASE_URL=http://localhost:3000/api/v1/agent
NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL=/api/copilotkit
COPILOTKIT_SQLITE_PATH=.data/threads.db
NEXT_PUBLIC_SHOW_TOOL_RESULTS=true
```

| Variable | Scope | Default | Description |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Client & Server | `http://localhost:3000/api/v1` | LogiX API Gateway base URL. Browser-visible; never place secrets here. |
| `NEXT_PUBLIC_WS_URL` | Client | Origin of `NEXT_PUBLIC_API_URL` (fallback `http://localhost:3000`) | Socket.IO server origin for real-time notifications. |
| `LOGIX_AGUI_BASE_URL` | Server | `http://localhost:3000/api/v1/agent` | Upstream AG-UI agent endpoint used by Next.js Route Handlers (`/api/copilotkit`, `/api/agent/threads`). |
| `NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL` | Client | `/api/copilotkit` | CopilotKit runtime URL consumed by the chat provider. |
| `COPILOTKIT_SQLITE_PATH` | Server | `.data/threads.db` | Local SQLite database path for CopilotKit runner thread persistence. |
| `NEXT_PUBLIC_FORECAST_URL` | Client | `${NEXT_PUBLIC_API_URL}/forecast` | Optional base URL override for demand forecasting endpoints. |
| `NEXT_PUBLIC_SHOW_TOOL_RESULTS` | Client | `true` (dev) / `false` (prod) | Controls visibility of raw AI tool execution payloads in the Copilot sidebar. |

CopilotKit telemetry is explicitly disabled in [`next.config.ts`](next.config.ts) (`COPILOTKIT_TELEMETRY_DISABLED=true`, `DO_NOT_TRACK=1`).

### 3. Run the Application

**Development mode:**

```bash
pnpm dev
```

Open `http://localhost:3009`.

**Production build and start:**

```bash
pnpm build
pnpm start
```

Serves the production bundle on `http://localhost:3009`.

---

## 6. Available Scripts & Validation

| Script | Command | Purpose |
|---|---|---|
| `dev` | `pnpm dev` | Start Next.js development server on port `3009` |
| `build` | `pnpm build` | Build production Next.js application |
| `start` | `pnpm start` | Start production server on port `3009` |
| `lint` | `pnpm lint` | Run ESLint across the repository |
| `typecheck` | `pnpm typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `test` | `pnpm test` | Run Vitest unit and schema test suites (`src/**/*.test.{ts,tsx}`) |
| `validate` | `pnpm validate` | Run `pnpm lint && pnpm typecheck && pnpm build` sequentially |

### CI & Verification Policy

- GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `pnpm lint`, `pnpm typecheck`, and `pnpm build` on every push and pull request (`pnpm validate` runs the same sequence locally).
- Unit, mapper, schema, and permission tests are executed via `pnpm test`.
- Browser-visible changes additionally require manual verification against the running application across Light/Dark themes, VI/EN locales, and mobile/tablet/desktop viewports.

---

## 7. Repository Documentation

- [`AGENTS.md`](AGENTS.md) — Repository scope, production standards, and UI rules
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Layer ownership, directory structure, and dependency contract
- [`docs/WORKFLOW.md`](docs/WORKFLOW.md) — Engineering workflow and validation policy
- [`docs/product/frontend-stack.md`](docs/product/frontend-stack.md) — Frontend stack authority and cross-repository boundaries
- [`docs/product/frontend-api-contract.md`](docs/product/frontend-api-contract.md) — API transport, DTO mapping, error handling, and mutations
- [`docs/product/transport-api.md`](docs/product/transport-api.md) — Transport and dispatch API contract
- [`docs/product/driver-management-api.md`](docs/product/driver-management-api.md) — Driver management and relinking API contract
- [`docs/decisions/0001-frontend-module-api-contract.md`](docs/decisions/0001-frontend-module-api-contract.md) — ADR for frontend module and API boundaries

---

## 8. Related Repository

- [LogiX-Backend](https://github.com/khailearntodev/LogiX-Backend) — Companion 12-service NestJS and FastAPI microservices platform powering LogiX core logistics, event streaming, observability, and AI services.
