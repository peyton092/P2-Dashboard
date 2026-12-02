# P2 Field Control — Dashboard

Operational dashboard for **P2 Electrical & Mechanical** (Middle Tennessee).

Live: https://p2-dashboard.web.app

Multi-tenant web app for tracking jobs, inspections, change orders, billing, sub performance, daily reports, and PM workload across the P2 internal team and partner builder portals (QBS, Vision).

## Stack

- **Frontend** — React 19 + Vite, Tailwind v4, shadcn/ui, lucide-react, recharts, jspdf
- **Backend** — Firebase (Firestore, Auth, Storage, Hosting, Cloud Functions v2)
- **Hosting** — `p2-dashboard.web.app` (`firebase deploy --only hosting`)

## Layout

```
src/
  App.jsx                      # Shell, login, routing, sidebar/mobile nav, inline tabs
  DataContext.jsx              # Firestore wiring + first-run seed (44 QBS jobs)
  firebase.js                  # Firebase init (client config — public by design)
  agent/                       # PM-Agent scoring, alerts, zone mapping
  components/
    CommandCenter.jsx          # Default landing — priority jobs, billing queue, crew status, zones, inspection pipeline
    WarRoom.jsx                # Field-status live view
    PMDashboard.jsx            # Per-PM workload + flags
    AlertsPage.jsx
    BillingQueue.jsx           # Invoice-ready jobs + PDF generation
    ChangeOrders.jsx           # COs / Extras (internal side)
    QBSBuilderPortal.jsx       # Mobile-first builder portal — approve/reject COs, submit RFIs
    Analytics.jsx              # Recharts dashboards
    Settings/Auditor/Crew/etc.
  hooks/useFirestore.js        # All collection subscriptions + mutations
  lib/                         # Invoice/CO PDF generators
functions/
  index.js                     # Cloud Functions — QB OAuth (qbAuth/qbCallback/qbDisconnect) + CompanyCam OAuth (ccAuth/ccCallback/ccDisconnect) + photo sync (ccSyncPhotos/ccSyncPhotosScheduled)
  QUICKBOOKS_SETUP.md          # Step-by-step QB connect setup
  COMPANYCAM_SETUP.md          # Step-by-step CompanyCam connect setup
  scripts/grant-public-invoker.js  # IAM helper for Firebase callables
```

## Tenants

- `p2-core` — P2 internal (full access)
- `qbs` — QBS Builder Portal (filtered by builder PM)
- `vision` — Vision Building Group

Routing: signed-in `role === 'builder'` → QBSBuilderPortal; `role === 'internal'` → MainDashboard with tenant switcher. URL `?portal=qbs` forces builder demo view.

## Local development

```bash
npm install
npm run dev          # http://localhost:5173
```

`npm run build` produces `dist/` — `firebase deploy --only hosting` ships it.

### Local emulators (safe sandbox, no production data)

Run the whole app against the Firebase Emulator Suite. Requires Java 11 or newer.

```bash
# Terminal 1: local Auth + Firestore, loading firestore.rules
npx firebase-tools emulators:start --only auth,firestore

# Terminal 2: create one login per role, then start the app pointed at the emulators
node scripts/seed-emulator.mjs
echo "VITE_USE_EMULATORS=true" > .env.local
npm run dev
```

Logins created by the seed script (password `local-dev-only`):
`owner@p2.test`, `pm@p2.test`, `builder@p2.test`, `client@p2.test`.

The emulator switch only works in the dev server. A production build always talks to the real project.
Emulator data is wiped when the emulators stop. The first staff sign in seeds the 44 demo jobs.
File uploads and the QuickBooks or CompanyCam buttons also need the storage and functions emulators, which have not been exercised yet.

## Deploying

Merging to `main` deploys automatically (`.github/workflows/deploy.yml`):
web app, Firestore rules, and Storage rules first, then Cloud Functions.
Pull requests run lint and build (`ci.yml`).

### One time setup

1. Firebase console, Project settings, Service accounts: click
   **Generate new private key** and download the JSON file.
2. GitHub repository, Settings, Secrets and variables, Actions:
   add a repository secret named `FIREBASE_SERVICE_ACCOUNT` and paste the whole JSON file.
   Delete the downloaded file afterwards.
3. Optional, for web push: add a repository **variable** `VITE_FCM_VAPID_KEY`.
4. Actions tab, Deploy, **Run workflow** (or push to `main`).

The service account needs permission to deploy Hosting, rules, and Functions.
If a step fails with a permission error, give that account the
**Firebase Admin** role in Google Cloud IAM.

### The lockout check

Accounts with no role get no access. Before deploying, the workflow lists every
sign in account with no role and stops if it finds any, so no one on the team
is locked out by surprise. The log shows shortened emails only, because the
repository is public; the full list is in the Firebase console, Authentication.

To continue, run the Deploy workflow by hand and fill in:

1. **grant_internal_to**: the staff emails among those accounts (comma
   separated). They get the internal staff role, then the deploy continues.
2. **allow_unprovisioned**: tick it if none of the remaining accounts should
   have access.

### Checks before shipping

```bash
npm run lint      # must be clean
npm run build     # must succeed
```

## Firebase Cloud Functions (QuickBooks + CompanyCam OAuth)

The Connect QuickBooks / Connect CompanyCam buttons in Settings call Cloud Functions. Both use the same OAuth pattern (Cloud Function → provider authorize URL → redirect back → token exchange → tokens in Firestore). Setup steps and required provider config are in [`functions/QUICKBOOKS_SETUP.md`](./functions/QUICKBOOKS_SETUP.md) and [`functions/COMPANYCAM_SETUP.md`](./functions/COMPANYCAM_SETUP.md).

```bash
cd functions
npm install
firebase deploy --only functions:qbAuth,functions:qbCallback,functions:qbDisconnect
firebase deploy --only functions:ccAuth,functions:ccCallback,functions:ccDisconnect
```

Both providers redirect back to the same URL with `?code=…&state=…`; only Intuit appends `&realmId=…`, which is how `src/App.jsx` routes the callback to the right function.

## Conventions

- Dark theme. Brand orange `#F47920`. Background `oklch(0.165 0 0)`.
- Job IDs are `QBS-001` … `QBS-044` (real permits in seed data).
- Status vocab: `on-track | needs-action | at-risk | blocked | active | hold | pending | complete`.
- Inspection vocab: `passed | failed | scheduled | pending | blocked | n/a`.
- Billing vocab: `not-invoiced | invoiced | partial-pay | paid`.
