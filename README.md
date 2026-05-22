# AI-Powered Voice & WhatsApp Ordering System

Production-ready, multi-tenant SaaS for restaurants to take orders via **AI voice calls**,
**WhatsApp**, and a **web storefront** — with a real-time kitchen dashboard, owner analytics,
and Razorpay payments.

## Stack

- **Frontend / API**: Next.js 14 (App Router), TypeScript, Tailwind CSS, shadcn-style UI primitives
- **Database**: **MongoDB** via the official `mongodb` Node driver (no ORM)
- **Cache / State**: Redis (with in-memory fallback for dev)
- **Auth**: NextAuth.js (credentials, JWT) with role-based middleware
- **Voice AI**: Twilio Voice + OpenAI Whisper + ElevenLabs (TTS)
- **WhatsApp**: Twilio WhatsApp Business API
- **NLP**: OpenAI GPT-4o (with deterministic fallback when no key)
- **Payments**: Razorpay (with dev mock-pay fallback)
- **Queue**: Bull (Redis-backed) for payment reminders
- **Real-time**: Socket.io standalone server, Redis pub/sub bridge

## Roles

| Role     | Access                                                                 |
|----------|------------------------------------------------------------------------|
| ADMIN    | Full dashboard, menu, orders, reports, settings                        |
| CHEF     | `/kitchen` only — live orders, status transitions                      |
| CUSTOMER | No login — orders via voice/WhatsApp/`/order/<restaurantId>` web page  |

## Data layer (MongoDB)

Collections (all string `_id`s — cuid/uuid):

| Collection   | Purpose                                                         |
|--------------|-----------------------------------------------------------------|
| restaurants  | Tenant config (hours, taxPercent, phone numbers, integrations)  |
| users        | Admin / Chef / Staff with bcrypt-hashed password                |
| customers    | One per (restaurantId, phone) — order history attaches by ref   |
| categories   | Menu categories                                                 |
| menuItems    | Menu items with availability flag                               |
| orders       | Order header **with embedded order items** (atomic, fast reads) |

Indexes are created automatically on first DB access (also via `npm run db:indexes`).
The `attachCustomers()` / `attachCategories()` helpers in `lib/db.ts` batch-resolve
the foreign-key references in a single round trip.

## Project structure

```
app/
  (admin)/                 # Admin/Staff routes: dashboard, menu, orders, reports, settings
  kitchen/                 # Chef-only real-time board
  order/[restaurantId]/    # Customer storefront + tracking
  api/                     # Route handlers
  api/webhooks/whatsapp    # Twilio WhatsApp inbound
  api/webhooks/voice       # Twilio Voice inbound (TwiML)
  api/webhooks/razorpay    # Payment webhook
components/
  ui/                      # Button, Card, Input, Badge, Label, Textarea
  menu/  orders/  kitchen/  analytics/  customer/  settings/  layout/
lib/
  db.ts                    # MongoClient + typed collections + index ensure
  types.ts                 # Domain entity types
  auth.ts  redis.ts  openai.ts  twilio.ts  elevenlabs.ts  razorpay.ts
  whatsapp.ts (state machine) menu-match.ts (fuzzy match) recommend.ts
  order-service.ts events.ts utils.ts i18n.ts
scripts/
  seed.ts                  # `npm run db:seed`
  ensure-indexes.ts        # `npm run db:indexes`
server/socket.ts           # Socket.io standalone server (port 3001)
workers/orderWorker.ts     # Bull worker (payment reminders)
middleware.ts              # NextAuth + role-based route guards
```

## Quick start

```bash
# 1. Install
cp .env.example .env       # then edit DATABASE_URL, REDIS_URL, etc.
npm install

# 2. Database (MongoDB — Atlas free tier works, or any reachable MongoDB)
#    Set DATABASE_URL in .env to your cluster URI.
npm run db:indexes          # creates indexes (optional — also done lazily on first request)
npm run db:seed             # creates Spice Garden + admin/chef users + 19-item menu

# 3. Run all three processes (in three terminals)
npm run dev                # Next.js — http://localhost:3000
npm run socket             # Socket.io — http://localhost:3001
npm run worker             # Bull worker (payment reminders)
```

### Demo accounts (after seed)

- **Admin**: `admin@spicegarden.com` / `admin@123`
- **Chef**: `chef@spicegarden.com` / `chef@123`
- **Customer storefront**: <http://localhost:3000/order/demo-restaurant>

## MongoDB notes

- **No replica set required.** Unlike Prisma, the native driver works with a plain standalone
  `mongod` or any cluster. The easiest path is **MongoDB Atlas (M0 free tier)**.
- The `DATABASE_URL` must include the database name in the path, e.g.
  `mongodb+srv://user:pass@cluster.example/ai_ordering?retryWrites=true&w=majority`.
- Order items are embedded inside the `orders` document (denormalized) — this matches how
  orders are read (always full document, never partial) and removes a join. Analytics
  aggregations use `$unwind` on `items` for top-selling-item reports.
- Cross-collection lookups (orders → customer) are batched in code via `attachCustomers()`
  rather than `$lookup`, which is simpler and faster for small N (≤ 100 orders per page).

## Wiring the integrations

### Twilio WhatsApp
In WhatsApp sandbox / production set:
```
Inbound Webhook (POST): https://<your-app>/api/webhooks/whatsapp
```
The webhook verifies `x-twilio-signature` in production.

### Twilio Voice
Configure your number with:
```
A CALL COMES IN — Webhook (POST): https://<your-app>/api/webhooks/voice
```
Flow: greet → gather speech → GPT parse → repeat → confirm → place order → send WhatsApp
payment link → hang up. Uses Twilio Speech Gather for low-latency telephony.

### Razorpay
Create a webhook in Razorpay dashboard:
```
POST https://<your-app>/api/webhooks/razorpay
Events: payment_link.paid, payment.captured, payment.failed
Secret: matches RAZORPAY_WEBHOOK_SECRET
```
If `RAZORPAY_KEY_ID/SECRET` are missing, a `/mock-pay/<orderId>` dev fallback is used.

### OpenAI
Set `OPENAI_API_KEY`. Without it, the system uses a deterministic regex
fallback parser so the WhatsApp/voice flows still work in dev.

### ElevenLabs (optional)
Premium TTS voice. Without it, Twilio's built-in `Polly.Aditi` is used.

## Key flows

### WhatsApp state machine
```
IDLE → BROWSING → ORDERING → CONFIRMING → PAYMENT_PENDING → DONE
```
Stored in Redis under `whatsapp:<phone>`, TTL 6h. Reply `STOP` to opt out,
`MENU` / `CART` / `CANCEL` for quick commands.

### Real-time kitchen
`order-service.ts` → `emitOrderEvent` → Redis pub/sub channel `restaurant:<id>` →
Socket.io server fan-out → kitchen page receives `order:new`, `order:paid`, `order:update`.
Audio alert on new orders. Optimistic UI on status transitions.

### Payments
- Order is created with `paymentStatus=PENDING` + Razorpay short URL.
- WhatsApp / Voice send the link to the customer.
- Razorpay webhook updates the order on success.
- Bull worker retries reminders 2× at 10-min intervals.
- Reminders **auto-stop** the moment `paymentStatus === PAID` or `status === CANCELLED`.

### Recommendations (MVP rule-based)
- Morning (6–11 AM) → breakfast items (via `$lookup` to category by regex)
- Repeat customer → their previous top items (aggregation: `$unwind items` + `$group sum quantity`)
- Otherwise → best-selling items across the restaurant
Shown in WhatsApp chit-chat and on the customer web header.

## Security & production rules

- All webhooks verify provider signatures (`x-twilio-signature`, `x-razorpay-signature`).
  Dev mode is permissive so local testing works without HTTPS.
- Role-based middleware enforces routes: CHEF is hard-redirected to `/kitchen`.
- Multi-tenant isolation: every domain entity carries `restaurantId`, and every
  authenticated query is scoped by `session.user.restaurantId`.
- Out-of-stock items are filtered at parse, order creation, and customer storefront.
- Customers can always opt out via `STOP`.
- Currency formatted as INR (₹) throughout.

## Deploying

- App: Vercel / Render / Fly.io (Next.js).
- MongoDB: MongoDB Atlas (free tier works for MVP).
- Redis: Upstash / Redis Cloud.
- Socket.io server: run as a separate Node process (Fly.io / Render worker).
- Worker: separate Node process for `npm run worker`.
- Set `APP_URL` so webhook signature validation locks to your prod URL.
