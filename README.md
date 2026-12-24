# NEB's Fun World — AttractionsEmbed rebuild

Phase 1 foundation, Phase 2 mocked admission charging, and Phase 3 mocked refunds, merges, and daily stats for replacing `AttractionsEmbed.fmp12` with a self-hosted web stack.

## Stack

- PostgreSQL 16
- Node.js + TypeScript API (Express)
- React + TypeScript + Tailwind CSS (Vite)

## Ride iPad layout

Attendant screens are designed for **iPad 10th generation in landscape** (about 1180×820 CSS pixels). Touch targets stay large and high-contrast on that smaller canvas. Desktop browsers can use the same layout for admin and device setup.

## Phase 1 includes

- Docker Compose Postgres 16, `.env.example`, SQL migrations, and seed data
- Hashed 4-digit PIN login
- FileMaker XML sync for employees, shifts/breaks, rides/games, and ride rules
- Read-only Embed lookups: card details and history
- iPad UI matching the FileMaker home layouts: assigned ride or ARCADE header, left-side actions, quick card check, Previous Refunds / Merge History panels, and a masked PIN keypad
- Attendant login defaults to Front Counter (`192.168.1.99`). Bar, Mini Golf, and other device choices are admin-only.
- Admin includes camera Front/Back, admission timeout, scan type, IP presets, and which attraction this iPad runs

## Phase 2 includes

- Ride rules card after an Admission PIN, then the live admission screen
- Scan or type a card, quantity capped at 10 in the UI and API
- Mocked Embed `virtual_swipe` charges only (`EMBED_MOCK=true`). A real Embed host is never called for charges
- Full-history logging of `ride_sessions`, `ride_admissions`, and `swipe_results`
- Admission timers stay hidden. After 2 minutes with no button press, the admission screen returns to the main screen.
- Card numbers stay `TEXT`. No waivers.

## Phase 3 includes

- Single-swipe refund from the admission swipe list. Credits use mocked `<adjust>`. Play Privilege uses mocked `<add_play>`. Time Play is marked refunded with no Embed money call.
- Previous Refunds reopens a prior ride session after PIN so an attendant can refund a swipe or refund by ride, quantity max 4.
- Arcade Refund: scan a card, enter a reason, pick a category and game, then mocked `<adjust>`. The refund is logged in Postgres and reported to FileMaker with a mocked `xml_save_refund` call.
- Merge Cards: original card, destination card, balances, transfer confirmation, and merge history. Repeat transfers to the same destination are reported with a mocked FileMaker call.
- Daily ride stats job for yesterday's successful swipes, stored in Postgres and pushed with mocked `process_daily_ride`.
- Refund alerts are recorded server-side. Live Pushover is not called.

Phase 3 does **not** send live `virtual_swipe`, `adjust`, `add_play`, `refund`, or `merge_cards` to a real Embed server. FileMaker writes for arcade refunds, daily stats, and repeat transfers stay mocked and are refused unless `FILEMAKER_MOCK=true`.

## Standing rules

- Card numbers are stored and sent as `TEXT` so leading zeros survive
- History tables are kept; views filter by date
- No waivers
- Embed, FileMaker, and session secrets stay in `.env` and never go to the browser
- PINs are hashed with bcrypt

## Run locally

```bash
cp .env.example .env
# For a machine that cannot reach the venue LAN, set:
# FILEMAKER_MOCK=true
# EMBED_MOCK=true

docker compose up -d
npm install
npm run migrate
npm run seed
npm run dev:api
npm run dev:web
```

Open `http://localhost:5173`.

If Docker is unavailable, point `DATABASE_URL` at a local PostgreSQL 16 instance and run the same migrate/seed/dev commands.

### Local seed PINs (development only)

These exist so the UI can be tested before a FileMaker sync:

- Attendant Alex Rivera: `1234`
- Manager Jordan Hale: `2468`
- Lead Sam Nguyen: `1357`

A successful employee sync replaces seed accounts with FileMaker employees. PINs from FileMaker are hashed immediately and never stored in plaintext.

## Venue network

FileMaker Server (`192.168.1.2`) and Embed IPs (`192.168.1.99`, `192.168.1.89`, `192.168.1.88`) live on the venue LAN. Cloud or off-site machines cannot complete live sync or card calls. Set `FILEMAKER_MOCK=true` and `EMBED_MOCK=true` for off-LAN development. Leave both `false` on the Mac mini at the park.

The live clients, XML payloads, and error handling are implemented either way. A network miss is reported as a 502; it does not skip the client code. Charges, refunds, adjusts, add-play, and merges stay mocked and are refused unless `EMBED_MOCK=true`. Arcade refund, daily stats, and repeat-transfer FileMaker writes stay mocked and are refused unless `FILEMAKER_MOCK=true`.

## Tests

```bash
npm test
```

API tests expect Postgres at `DATABASE_URL` / `TEST_DATABASE_URL`. They use mocked FileMaker and Embed responses.
