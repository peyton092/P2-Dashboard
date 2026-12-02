# Security — Firestore & Storage Rules

## What the rules enforce today

`firestore.rules` + `storage.rules` (wired in `firebase.json`):

- **Auth required for everything.** No unauthenticated read/write to any path.
- **OAuth tokens locked down.** `qb_config/**` and `cc_config/**` (QuickBooks +
  CompanyCam access/refresh tokens) are readable/writable only by staff
  (`owner`/`internal`). Previously any signed-in user could have read them.
- **Settings + agent config:** anyone signed in can read; only staff can write.
- **User records (`users/{uid}`):** a user can read their own; only staff can
  write. This prevents a user from escalating their own `role` or widening their
  `clientJobIds`. (Builders may write their own `termsAcceptances`.)
- **Push tokens (`fcm_tokens`):** a user registers their own; staff read all.
- **Operational data** (jobs, extras, notifications, subs, materials, permits,
  submits, daily_reports, urgent_items, history, supplier_invoices): read/write
  for accounts with a role (owner, internal, builder, client).
- **Storage:** auth required; uploads capped at 25 MB.

Role resolution uses a custom claim (`request.auth.token.role`) when present,
otherwise the `users/{uid}` doc.

## Verified in the emulator

Each role (signed out, owner, internal, builder, client, and a self registered
account with no user record) was exercised against these rules in the Firestore
emulator:

- Signed out: no access to anything.
- Owner and internal: can read user records, OAuth config, team scores, app
  settings, and error logs.
- Builder, client, unprovisioned: denied on all of the above, and cannot edit
  their own user record to raise their role.
- Any signed in account: can create an error log entry in the fixed shape, and
  cannot read logs back.

Staff checks previously failed for every account without a custom `role` claim,
because reading a missing claim raises an error in rules. `userRole()` now reads
the claim with `.get('role', null)`.

## Unprovisioned accounts

An account with no role (no `role` claim and no `users/{uid}` document) gets
no project data: the rules require `isMember()` for operational collections,
and the app shows a "not set up" screen instead of treating it as staff. The
deploy workflow refuses to ship while any existing account lacks a role (see
README, "The lockout check").

Still recommended: Firebase console, Authentication, Settings, User actions,
turn off "Enable create (sign up)". Staff create accounts from inside the app,
so public sign up is not needed, and a stranger's empty account is noise.

## Integrations

QuickBooks and CompanyCam callables require a staff role (owner or internal),
not just a signed in account. Settings reads connection status through the
`integrationStatus` function, which returns no secrets.

Follow up once that function is live: remove the token document fallback in
`SettingsPage.jsx` and change `qb_config` / `cc_config` rules so clients can
read only the `sync` document. Cloud Functions use the Admin SDK and are not
affected by rules.

## Known limitation — read isolation

The builder and client portals scope **what each user sees in JavaScript**
(`DataContext`: `tenantId`, `clientJobIds`), not at the database layer, because
the portals issue **unscoped** collection queries (e.g. `useJobs()` reads all
jobs, then filters). Firestore rejects a query if it isn't guaranteed to return
only docs the user may read — so locking job reads per-document would break
those portals.

**Result:** a signed-in builder or client could, in theory, read operational
data outside their scope via the API (not through the UI).

### To fully close it (follow-up)

1. Add a server-trusted owner key to each job — e.g. `tenantId` (already exists)
   and a `clientUids` array — set by staff/Cloud Functions.
2. Scope the portal queries: builders `where('tenantId','==', tid)`, clients
   `where('clientUids','array-contains', uid)`.
3. Tighten the rules so `jobs`/`extras`/etc. reads require the doc's
   `tenantId`/`clientUids` to match the requester, and allow the matching query.

This is a query refactor in `useFirestore.js` + `DataContext.jsx` + the portals,
best done as its own change so it can be tested in the emulator.

## Deploy & test

```bash
# Test locally first (never deploy untested rules):
firebase emulators:start --only firestore,storage

# Deploy:
firebase deploy --only firestore:rules,storage:rules
```

Rules have not been exercised in an emulator in CI — validate before deploying,
especially the `users` write path used by the Create User flow and the builder
Terms acceptance write.
