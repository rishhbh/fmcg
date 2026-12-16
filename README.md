# FMCG Backend API

TypeScript + Express + Mongoose backend for a three-sided FMCG distribution platform connecting **Distributors**, **Retail Outlets**, and **Field Sales Reps**.

---

## 1. Setup & Run Commands

### Prerequisites
- **Node.js** v22+ and **npm**
- **MongoDB** (local `mongod` instance, Docker container, or MongoDB Atlas connection string)

### Install & Configure
```bash
npm install
cp .env.example .env
```

Update `.env` as needed:
```env
PORT=3000
NODE_ENV=development
LOG_LEVEL=debug
MONGODB_URI=mongodb://127.0.0.1:27017/fmcg
```

### Spin Up MongoDB (Local Options)
Using Docker:
```bash
docker run -d --name fmcg-mongo -p 27017:27017 mongo:7
```

Or using a local `mongod` binary:
```bash
mkdir -p /tmp/fmcg-db
mongod --dbpath /tmp/fmcg-db --port 27017 --bind_ip 127.0.0.1
```

### Seed the Database
Populates 1 Distributor (`XYZ Central Distributors`), 2 Sales Reps, 2 Beats (`MONDAY` and `TUESDAY`), 5 Retail Outlets split across the two beats, and 5 Product SKUs. The script clears existing collections first so it can be re-run idempotently:
```bash
npm run seed
```

### Run the Server
Development (watch mode with `tsx` + `pino-pretty`):
```bash
npm run dev
```

Production build & start:
```bash
npm run build
npm start
```

### Typecheck & Tests
Run static type checking and compilation:
```bash
npm run typecheck
npm run build
```

> **Note on automated tests:** No test runner (`vitest`/`jest`/`supertest`) is configured in `package.json` yet. The OOP repository/service boundaries and `app.ts`/`server.ts` split are structured so unit and HTTP integration tests can be added without refactoring route handlers.

---

## 2. Step-by-Step Approach & OOP Architecture

The codebase separates HTTP transport, business logic, domain utilities, and persistence into dedicated layers under `src/`:

```text
src/
├── config/
│   ├── env.ts                  # Centralized, validated frozen env config
│   ├── logger.ts               # Pino logger (pino-pretty in non-production)
│   └── db.ts                   # Mongoose connect/disconnect/status helpers
├── models/                     # Mongoose schemas & TypeScript interfaces
│   ├── distributor.model.ts
│   ├── salesRep.model.ts
│   ├── beat.model.ts
│   ├── outlet.model.ts
│   ├── product.model.ts
│   ├── visit.model.ts
│   ├── order.model.ts
│   └── index.ts
├── repositories/               # Data-access classes behind TS interfaces
│   ├── salesRep.repository.ts
│   ├── beat.repository.ts
│   ├── outlet.repository.ts
│   ├── visit.repository.ts
│   └── index.ts
├── services/                   # Domain/application service classes
│   └── beatPlanner.service.ts
├── controllers/                # Thin HTTP request/query parsing & response mapping
│   └── beatPlanner.controller.ts
├── routes/                     # Express routers & dependency composition
│   ├── rep.routes.ts
│   └── index.ts
├── utils/                      # Pure domain/helper classes
│   ├── haversine.ts            # GeoDistanceCalculator (Haversine formula)
│   └── date.ts                 # DateUtils (UTC weekday & day-range resolution)
├── errors/
│   └── AppError.ts             # Typed HTTP/domain errors (BadRequestError, NotFoundError)
├── scripts/
│   └── seed.ts                 # Idempotent database seed script
├── app.ts                      # Express app, middleware, /health, /api/v1, error handler
└── server.ts                   # Bootstrap, DB connect, SIGTERM/SIGINT graceful shutdown
```

### Layer Responsibilities
1. **Routes (`src/routes/`)**: Wire dependencies via constructor injection (`Repositories` + `GeoDistanceCalculator` -> `BeatPlannerService` -> `BeatPlannerController`) and map URL paths to controller methods.
2. **Controllers (`src/controllers/`)**: Parse and validate HTTP inputs (`repId`, `date`, optional `lat`/`lng`), invoke the service, and return JSON responses. Errors are forwarded via `next(err)` to the centralized error middleware in `src/app.ts`.
3. **Services (`src/services/`)**: `BeatPlannerService` encapsulates all beat-plan orchestration (verifying rep existence, resolving beat for `day_of_week`, checking `visited_today`, computing distances, and sorting nearest-to-farthest) while depending only on repository interfaces (`ISalesRepRepository`, `IBeatRepository`, `IOutletRepository`, `IVisitRepository`) and `GeoDistanceCalculator`.
4. **Repositories (`src/repositories/`)**: Encapsulate all Mongoose queries, `.lean()` reads, `ObjectId` checks, and mapping to plain domain records so services remain decoupled from Mongoose document internals.
5. **Models (`src/models/`)**: Define schemas, indexes, enums, defaults, and non-negative constraints.

### Assumptions Made
- **Date & Timezone Handling:** The `date` query parameter (`YYYY-MM-DD`) defaults to the current UTC date if omitted and is evaluated in UTC (`00:00:00.000Z` to `23:59:59.999Z`) to determine both `day_of_week` and `visited_today` visit ranges consistently regardless of server timezone.
- **Coordinates Pair:** `lat` and `lng` are optional together; providing only one returns `400 Bad Request`. When omitted, `distance_from_rep_meters` is `null` and outlets retain repository order.
- **Rep ID Lookup:** Non-`ObjectId` `repId` strings are treated as non-existent reps (`404 Not Found`) rather than throwing a Mongoose `CastError`.
- **Empty Beat Payload:** When a valid rep has no beat scheduled on the resolved `day_of_week`, the endpoint returns `200 OK` with `"beat": null`.

---

## 3. Key Technical Decisions & Justifications

### Preventing N+1 Queries
When building the outlet list for a beat, checking `Visit` per outlet inside a loop would cause `N + 1` database round-trips. Instead, `VisitRepository.findVisitedOutletIdsInRange` executes a single indexed `Visit.distinct('outlet_id', ...)` query using `$in` over all beat outlet IDs and a `checked_in_at` range filter (`$gte`/`$lte`), returning a `Set<string>` for `O(1)` `visited_today` lookups in `BeatPlannerService`.

### Schema & Future Order Atomicity Decisions
- **Targeted Indexes:** Foreign keys (`distributor_id`, `sales_rep_id`, `beat_id`, `outlet_id`), `Visit.checked_in_at`, `Distributor.region_code` (unique), and `Product.sku_code` (unique) are indexed for beat lookups, `"visited today"` range queries, and SKU/region uniqueness.
- **Order Price Snapshot:** `Order.items` uses embedded subdocuments (`_id: false`) storing `sku_code`, `qty`, and `unit_price` at order creation time so historical orders remain accurate if catalog prices change later.
- **Invariant Guards for Atomic Orders:** `Product.stock_qty` and `Outlet.credit_limit` / `current_due` enforce `min: 0` at the schema level. When `OrderService` is implemented, stock decrements and outlet `current_due` increments are designed to use conditional atomic updates (e.g., `stock_qty >= qty` / `current_due + total <= credit_limit`) inside a MongoDB session/transaction to prevent overselling or exceeding credit limits under concurrent requests.

### Haversine Separation & Edge Cases
- `GeoDistanceCalculator` (`src/utils/haversine.ts`) isolates the Haversine calculation (`EARTH_RADIUS_METERS = 6_371_000`, rounded to 2 decimal places) and validates latitude (`-90..90`) and longitude (`-180..180`) bounds so it can be reused by both `BeatPlannerService` and future `GeofenceValidator` check-in logic.
- `DateUtils.resolveDateAndDay` (`src/utils/date.ts`) verifies calendar round-tripping in UTC (rejecting invalid dates such as `2026-02-30`).

### Lifecycle, Config & Logging
- **`app.ts` / `server.ts` Separation:** Express configuration lives in `src/app.ts`; server binding, database connection, and `SIGTERM`/`SIGINT` graceful shutdown (closing the HTTP server if listening, calling `disconnectDB()`, exiting with `0`, plus a 10s force-exit timeout) live in `src/server.ts`.
- **Centralized Env (`src/config/env.ts`):** Loads `dotenv/config` once and freezes validated `NODE_ENV`, `PORT`, `LOG_LEVEL`, and `MONGODB_URI` values so no other module reads `process.env` directly.

### Dependency Choices
| Dependency | Purpose | Justification |
| --- | --- | --- |
| `express` (`^5.3.0`) | HTTP server & routing | Lightweight, widely adopted, native async error forwarding in v5 |
| `mongoose` (`^9.13.6`) | MongoDB ODM | Schema validation, enums/min constraints, index management, `.lean()` queries |
| `dotenv` (`^18.0.10`) | Environment loading | Loads `.env` into centralized `src/config/env.ts` with custom TS validation (zero extra schema library overhead) |
| `pino` (`^10.4.0`) + `pino-pretty` (`^13.2.0`) | Structured logging | High-throughput JSON logs in production and readable colorized output in dev |
| `typescript` (`^7.0.2`), `tsx` (`^4.23.16`) | Type safety & runtime | Strict compilation (`tsc`) and fast TypeScript execution for `dev` and `seed` scripts |

---

## 4. Sample API Requests

### Health Check
```bash
curl -s http://localhost:3000/health | jq
```

### Get Rep Beat Plan (With Coordinates — Sorted Nearest to Farthest)
Replace `<REP_ID>` with a `SalesRep` `_id` from the seeded database (e.g., `Rahul Verma` is assigned the `MONDAY` beat):
```bash
curl -s "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-12-14&lat=28.6080&lng=77.1990" | jq
```

### Get Rep Beat Plan (Without Coordinates)
Returns `distance_from_rep_meters: null` for each outlet:
```bash
curl -s "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-12-14" | jq
```

### Day With No Scheduled Beat (`200 OK`, `"beat": null`)
```bash
curl -s "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-12-16" | jq
```

### Error Cases (`404 Not Found` / `400 Bad Request`)
```bash
# Non-existent rep -> 404
curl -i "http://localhost:3000/api/v1/reps/000000000000000000000000/beat-plan?date=2026-12-14"

# Invalid date -> 400
curl -i "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-99-99"

# Partial coordinates (lat without lng) -> 400
curl -i "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-12-14&lat=28.6080"
```
