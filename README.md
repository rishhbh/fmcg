# FMCG Secondary Sales & Distribution API

A TypeScript + Express + Mongoose backend for a **three-sided FMCG distribution platform** connecting **Distributors**, **Field Sales Reps**, and **Retail Outlets** — built with an object-oriented layered architecture, atomic inventory/credit enforcement, GPS geofencing, AI-assisted order note parsing, and per-endpoint Redis rate limiting.

---

## 1. What This Product Does

In fast-moving consumer goods (FMCG) distribution, distributors manage regional product inventory and assign field sales reps to cover retail stores along daily beat routes. This backend powers the core field-sales workflow:

- **Distributors (`Distributor`, `Product`):** Maintain regional territories (`region_code`) and SKU catalogs with live `stock_qty` and `unit_price`.
- **Field Sales Reps (`SalesRep`, `Beat`, `Visit`):** Follow day-of-week store routes (`MONDAY`–`SUNDAY`), receive nearest-first store ordering based on their live GPS location, and verify on-site arrival within a 500-meter geofence before taking orders.
- **Retail Outlets (`Outlet`, `Order`):** Have registered GPS coordinates, `credit_limit`, and running `current_due`. Orders lock in historical SKU prices (`unit_price` snapshots), deduct distributor stock, and update outlet dues atomically.

---

## 2. How It Works (End-to-End Flow)

```mermaid
flowchart LR
  A["1. Get Daily Beat Plan<br/>GET /api/v1/reps/:repId/beat-plan"] --> B["2. Check In at Outlet<br/>POST /api/v1/visits/check-in"]
  B -->|"Distance <= 500m"| C["3. Parse Rep Note (Optional AI)<br/>POST /api/v1/orders/parse-note"]
  B -->|"> 500m"| R1["400 Geofence Rejected"]
  C --> D["4. Place Secondary Order<br/>POST /api/v1/orders"]
  D -->|"Checked in today & Stock OK & Credit OK"| E["201 CONFIRMED<br/>Order saved, Stock deducted, Due updated"]
  D -->|"Rule failed"| R2["400 Rejected (Zero DB mutation)"]
```

1. **Plan the Day's Route:** A sales rep requests their beat plan for a date (and optionally passes their current `lat`/`lng`). The API resolves the weekday in UTC, fetches the rep's assigned beat and outlets, batch-checks today's visits, and sorts outlets nearest-to-farthest using the Haversine formula.
2. **Verify Physical Store Presence:** At the outlet, the rep checks in with GPS coordinates. `GeofenceValidator` rejects check-ins farther than **500 meters** from the outlet's registered coordinates (`400 Bad Request`).
3. **Parse Informal Order Notes (Optional):** A rep can submit a free-text or Hinglish message (e.g., *"Bhaiya 10 bath soap aur 20 masala noodles bhej dena"*). `OrderNoteParserService` sends the live catalog to Groq (`openai/gpt-oss-20b`), strips any markdown code fences, validates JSON, and filters strictly against real database SKUs.
4. **Capture Confirmed Orders Atomically:** When placing an order, `OrderService` verifies today's check-in, merges duplicate SKUs, checks `stock_qty`, and checks `order_total + current_due <= credit_limit`. `OrderRepository` then creates the `CONFIRMED` order, deducts product stock, and increases outlet `current_due` atomically.

---

## 3. Setup & Run Commands

### Prerequisites
- **Node.js** v22+ and **npm**
- **MongoDB** (local `mongod`, Docker Compose, or MongoDB Atlas)
- **Groq API Key** *(optional — required only for `POST /api/v1/orders/parse-note`)*
- **Upstash Redis REST URL & Token** *(optional — rate limiting fails open cleanly in local dev/tests when omitted)*

### Environment Configuration
```bash
npm install
cp .env.example .env
```

| Variable | Default | Required | Description |
| --- | --- | --- | --- |
| `PORT` | `3000` | No | HTTP server port (`1`–`65535`) |
| `NODE_ENV` | `development` | No | `development`, `production`, or `test` |
| `LOG_LEVEL` | `debug` (dev) / `info` (prod) | No | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`) |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/fmcg` | No | MongoDB connection URI |
| `GROQ_API_KEY` | — | For `/parse-note` | Groq API key for LLM note extraction |
| `GROQ_MODEL` | `openai/gpt-oss-20b` | No | Groq model ID |
| `UPSTASH_REDIS_REST_URL` | — | For Redis RL | Upstash Redis REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | — | For Redis RL | Upstash Redis REST auth token |

### Option A: Run with Docker Compose (Recommended)
Starts `mongo` (`mongo:7`), runs a one-shot `seed` container (`node dist/scripts/seed.js --if-empty`) once MongoDB is healthy, and starts `api` on port `3000`:
```bash
docker compose up --build
```
`--if-empty` seeds fresh databases automatically while preserving existing orders and visits across subsequent container restarts.

### Option B: Run Locally
Start MongoDB locally (Docker or `mongod`):
```bash
docker run -d --name fmcg-mongo -p 27017:27017 mongo:7
```

Seed sample data (1 Distributor, 2 Sales Reps, 2 Beats on `MONDAY` & `TUESDAY`, 5 Outlets, and 5 Product SKUs):
```bash
npm run seed
```
*(Running `npm run seed` without `--if-empty` clears existing collections and performs a clean reset.)*

Start the server:
```bash
# Development (tsx watch + pino-pretty)
npm run dev

# Production build & start
npm run build
npm start
```

### Tests, Typecheck & Build
```bash
# Run unit & isolated integration tests (Jest + @swc/jest + Supertest + mongodb-memory-server)
npm test

# Typecheck both src/ and tests/
npm run typecheck

# Compile TypeScript to dist/
npm run build
```

---

## 4. API Reference

All routes under `/api/v1` and `/health` apply:
- `helmet()` HTTP security headers
- `RequestValidationMiddleware` (Zod schemas on `params`, `query`, `body`)
- `RateLimitMiddleware` (sliding-window per-IP rate limiting via `@upstash/ratelimit`, setting `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on `429`)

### `GET /health`
- **Rate Limit:** `120` requests / `1 m`
- **200 OK:**
  ```json
  {
    "status": "ok",
    "db": "connected",
    "timestamp": "2026-12-16T18:00:00.000Z"
  }
  ```

---

### `GET /api/v1/reps/:repId/beat-plan`
Returns the rep's scheduled beat for the requested date's weekday (`MONDAY`–`SUNDAY`), along with its outlets, `visited_today` flags, and optional nearest-to-farthest Haversine distance sorting.

- **Rate Limit:** `60` requests / `1 m`
- **Path Params:** `repId` (required string)
- **Query Params:**
  - `date` *(optional, `YYYY-MM-DD`)* — defaults to today's UTC date; rejected with `400` if invalid format or calendar date (e.g., `2026-02-30`)
  - `lat`, `lng` *(optional pair)* — if provided, both must be valid coordinates (`lat` `-90..90`, `lng` `-180..180`); outlets are sorted nearest-to-farthest by `distance_from_rep_meters`
- **200 OK (Beat Found):**
  ```json
  {
    "date": "2026-12-14",
    "day_of_week": "MONDAY",
    "beat": {
      "id": "6b22b8c53c1a9d79a78213b7",
      "name": "North Market Beat",
      "outlets": [
        {
          "id": "6b22b8c53c1a9d79a78213bb",
          "name": "City Corner Kirana",
          "lat": 28.6082,
          "lng": 77.1995,
          "distance_from_rep_meters": 53.64,
          "credit_limit": 10000,
          "current_due": 0,
          "visited_today": false
        }
      ]
    }
  }
  ```
- **200 OK (No Beat Scheduled for Day):** `{ "date": "2026-12-16", "day_of_week": "WEDNESDAY", "beat": null }`
- **Errors:** `400` invalid query params | `404` rep not found | `429 RATE_LIMIT_EXCEEDED`

```bash
curl -s "http://localhost:3000/api/v1/reps/<REP_ID>/beat-plan?date=2026-12-14&lat=28.6080&lng=77.1990" | jq
```

---

### `POST /api/v1/visits/check-in`
Records a sales rep's arrival at an outlet after enforcing a **500-meter Haversine geofence**.

- **Rate Limit:** `30` requests / `1 m`
- **Request Body:**
  ```json
  {
    "sales_rep_id": "<REP_ID>",
    "outlet_id": "<OUTLET_ID>",
    "lat": 28.6145,
    "lng": 77.2095
  }
  ```
- **201 Created:**
  ```json
  {
    "id": "6b22bf0357c7f62de6da5f9a",
    "sales_rep_id": "<REP_ID>",
    "outlet_id": "<OUTLET_ID>",
    "lat": 28.6145,
    "lng": 77.2095,
    "distance_meters": 82.66,
    "checked_in_at": "2026-12-16T16:40:35.652Z"
  }
  ```
- **400 Bad Request (Out of Geofence):**
  ```json
  {
    "error": "Check-in rejected: rep is 2087.52m away from the outlet, exceeding the 500m geofence limit.",
    "code": "BAD_REQUEST",
    "details": { "distance_meters": 2087.52, "max_distance_meters": 500 }
  }
  ```
- **Errors:** `400` validation or `> 500m` geofence failure | `404` rep or outlet not found | `429 RATE_LIMIT_EXCEEDED`

```bash
curl -s -X POST http://localhost:3000/api/v1/visits/check-in \
  -H "Content-Type: application/json" \
  -d '{"sales_rep_id":"<REP_ID>","outlet_id":"<OUTLET_ID>","lat":28.6145,"lng":77.2095}' | jq
```

---

### `POST /api/v1/orders`
Captures a secondary order for an outlet and atomically updates inventory and dues.

- **Rate Limit:** `20` requests / `1 m`
- **Business Rules:**
  1. **Check-in Prerequisite:** Rep must have a `Visit` at this outlet today (`400 CHECK_IN_REQUIRED`).
  2. **SKU & Stock Validation:** Every `sku_code` must exist (`400 PRODUCT_NOT_FOUND`) and combined `qty <= stock_qty` (`400 INSUFFICIENT_STOCK`).
  3. **Credit Limit Check:** `order_total + outlet.current_due <= outlet.credit_limit` (`400 CREDIT_LIMIT_EXCEEDED`).
- **Atomic Execution:**
  1. Deducts `qty` from each `Product.stock_qty`.
  2. Adds `order_total` to `Outlet.current_due`.
  3. Creates the `Order` (`status: "CONFIRMED"`) with snapshotted `unit_price` per item.
- **Request Body:**
  ```json
  {
    "sales_rep_id": "<REP_ID>",
    "outlet_id": "<OUTLET_ID>",
    "items": [
      { "sku_code": "SKU-FMCG-001", "qty": 10 },
      { "sku_code": "SKU-FMCG-004", "qty": 20 }
    ]
  }
  ```
- **201 Created:**
  ```json
  {
    "id": "6b22c287d82e73ee9d06ee6e",
    "outlet_id": "<OUTLET_ID>",
    "sales_rep_id": "<REP_ID>",
    "status": "CONFIRMED",
    "total_amount": 650,
    "items": [
      { "sku_code": "SKU-FMCG-001", "qty": 10, "unit_price": 35 },
      { "sku_code": "SKU-FMCG-004", "qty": 20, "unit_price": 15 }
    ],
    "created_at": "2026-12-16T16:55:35.418Z"
  }
  ```
- **400 Bad Request (Credit Limit Exceeded):**
  ```json
  {
    "error": "CREDIT_LIMIT_EXCEEDED",
    "message": "Order total (8160) plus current due (2000) exceeds outlet credit limit (10000).",
    "details": { "order_total": 8160, "current_due": 2000, "credit_limit": 10000 }
  }
  ```
- **Errors:** `400` validation or business rule rejection | `404` rep or outlet not found | `429 RATE_LIMIT_EXCEEDED`

```bash
curl -s -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{"sales_rep_id":"<REP_ID>","outlet_id":"<OUTLET_ID>","items":[{"sku_code":"SKU-FMCG-001","qty":10}]}' | jq
```

---

### `POST /api/v1/orders/parse-note`
Parses an unstructured or Hinglish sales note into validated catalog SKUs using Groq (`openai/gpt-oss-20b`).

- **Rate Limit:** `10` requests / `1 m`
- **Request Body:**
  ```json
  {
    "note": "Bhaiya 10 bath soap aur 20 masala noodles bhej dena"
  }
  ```
- **200 OK:**
  ```json
  {
    "items": [
      { "sku_code": "SKU-FMCG-001", "qty": 10 },
      { "sku_code": "SKU-FMCG-004", "qty": 20 }
    ]
  }
  ```
- **Errors:** `400` empty/invalid `note` | `500 GROQ_NOT_CONFIGURED` | `502 LLM_INVALID_JSON` / `LLM_INVALID_SCHEMA` | `429 RATE_LIMIT_EXCEEDED`

```bash
curl -s -X POST http://localhost:3000/api/v1/orders/parse-note \
  -H "Content-Type: application/json" \
  -d '{"note":"Bhaiya 10 bath soap aur 20 masala noodles bhej dena"}' | jq
```

---

## 5. OOP Architecture & Project Structure

```text
src/
├── clients/                    # External SDK adapters (GroqClient, UpstashRedisClient)
├── config/                     # Frozen env config, Pino logger, Mongoose DB, rateLimits
├── controllers/                # Thin HTTP controllers reading validated data
├── errors/                     # AppError, BadRequestError, NotFoundError, BusinessRuleError
├── middleware/                 # Zod RequestValidationMiddleware & RateLimitMiddleware
├── models/                     # 7 Mongoose schemas & interfaces
├── rateLimit/                  # IRateLimiter abstraction, UpstashRateLimiter, RateLimiterFactory
├── repositories/               # Data-access classes behind TS interfaces (zero N+1 queries)
├── routes/                     # Express v1 routers & constructor-injected composition
├── schemas/                    # Zod schemas for params, query, and body
├── scripts/                    # Idempotent seed script (--if-empty supported)
├── services/                   # BeatPlannerService, VisitService, OrderService, OrderNoteParserService
├── types/                      # Centralized TS type definitions & Express Locals augmentation
├── utils/                      # GeoDistanceCalculator (Haversine) & DateUtils (UTC weekday/bounds)
├── validators/                 # GeofenceValidator (500m radius rule)
├── app.ts                      # Express setup, helmet, Pino HTTP logging, routes, error handler
└── server.ts                   # DB startup & SIGTERM/SIGINT graceful shutdown

tests/
├── setup.ts                    # Sets NODE_ENV=test and LOG_LEVEL=silent
├── helpers/mongoMemory.ts      # InMemoryMongoHelper wrapping MongoMemoryServer (wiredTiger)
├── unit/
│   ├── beatPlanner.sorting.test.ts
│   └── rateLimit.test.ts
└── integration/
    ├── visitCheckIn.test.ts
    └── orderCreation.test.ts
```

---

## 6. Key Technical Decisions & Dependencies

### Technical Decisions

| Area | Implementation | Why / Edge Cases Covered |
| --- | --- | --- |
| **N+1 Query Prevention** | `VisitRepository.findVisitedOutletIdsInRange` (`Visit.distinct` + `$in` + `Set`) & `ProductRepository.findBySkuCodes` (`$in` + `Map`) | Resolves `visited_today` for all outlets on a beat in 1 query and loads all ordered SKUs in 1 query regardless of item/outlet count. |
| **Atomic Orders** | `OrderRepository.executeAtomicOrder` (`ClientSession` transaction + `$gte` / `$expr` conditional updates with rollback) | Guarantees all-or-nothing stock deduction, `current_due` increment, and `CONFIRMED` order creation on both Atlas/replica sets and standalone `mongod` (e.g., Docker). |
| **Price & Stock Integrity** | Embedded `Order.items` (`unit_price` snapshot, `_id: false`) & `OrderService.mergeDuplicateItems` | Historical order totals stay immutable if catalog prices change, and duplicate SKU lines in one request cannot bypass stock checks. |
| **Swappable Rate Limiting** | `IRateLimiter` interface (`src/types/rateLimit.types.ts`) isolating `UpstashRedisClient` & `UpstashRateLimiter` | Routes and middleware have zero Upstash coupling; switching to self-hosted Redis (`ioredis`) only requires swapping the implementation in `RateLimiterFactory`. Fails open on missing config or Redis errors. |
| **LLM Grounding** | `OrderNoteParserService` + `GroqClient.stripMarkdownCodeFences` (`openai/gpt-oss-20b`, `temperature: 0`) | Strips ```` ```json ```` fences via regex, validates JSON with Zod, and drops any hallucinated `sku_code` not present in the live database catalog. |
| **Express 5 Validation** | `RequestValidationMiddleware` storing parsed inputs in `res.locals.validated` (`src/types/express.d.ts`) | Avoids Express 5's read-only `req.query` and `req.params` getters while keeping typed request data in controllers. |
| **Process Lifecycle** | `app.ts` / `server.ts` separation with `SIGTERM` & `SIGINT` handlers | Drains active HTTP requests (`server.close`), closes Mongoose (`disconnectDB()`), and exits with `0` (10s force-exit fallback). |

### Per-Endpoint Rate Limits

| Endpoint | Policy Key | Limit | Window | Redis Key Prefix |
| --- | --- | --- | --- | --- |
| `GET /health` | `health` | `120` | `1 m` | `fmcg:rl:health` |
| `GET /api/v1/reps/:repId/beat-plan` | `beatPlan` | `60` | `1 m` | `fmcg:rl:beat-plan` |
| `POST /api/v1/visits/check-in` | `visitCheckIn` | `30` | `1 m` | `fmcg:rl:visit-checkin` |
| `POST /api/v1/orders` | `createOrder` | `20` | `1 m` | `fmcg:rl:orders-create` |
| `POST /api/v1/orders/parse-note` | `parseOrderNote` | `10` | `1 m` | `fmcg:rl:orders-parse-note` |

### Dependencies

| Dependency | Version | Purpose |
| --- | --- | --- |
| `express` | `^5.3.0` | HTTP server & routing with native async error forwarding |
| `mongoose` | `^9.13.6` | MongoDB ODM, schema validation, indexes, and transactions |
| `zod` | `^4.6.7` | Route input & LLM structured output validation |
| `groq-sdk` | `^1.6.0` | Groq API client (`openai/gpt-oss-20b`) |
| `@upstash/redis` & `@upstash/ratelimit` | `^1.41.1` / `^2.2.4` | Sliding-window per-endpoint rate limiting |
| `helmet` | `^9.0.0` | HTTP security headers |
| `pino` & `pino-pretty` | `^10.4.0` / `^13.2.0` | Structured JSON logging (prod) and formatted logs (dev) |
| `dotenv` | `^18.0.10` | Centralized environment loading in `src/config/env.ts` |
| `typescript`, `tsx`, `jest`, `@swc/jest`, `supertest`, `mongodb-memory-server` | devDeps | Strict compilation (`src/` + `tests/`) and isolated unit/integration testing |
