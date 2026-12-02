// Pre-deploy safety check, run by .github/workflows/deploy.yml.
//
// The app and firestore.rules give NO access to an account that has no role
// (no `role` custom claim and no users/{uid} document). Before shipping that,
// make sure no real person is left without a role, or they are locked out.
//
//   GOOGLE_APPLICATION_CREDENTIALS=sa.json node scripts/check-accounts.mjs
//
// Options (environment variables):
//   GRANT_INTERNAL_TO  comma separated emails to give the `internal` role
//                      first (only accounts that have no role yet).
//   ALLOW_UNPROVISIONED=true  deploy anyway and leave those accounts locked.
//
// The repository is public, so the log never prints full email addresses.

import { createRequire } from 'node:module'

const require = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getFirestore } = require('firebase-admin/firestore')

const ROLES = new Set(['owner', 'internal', 'builder', 'client'])
const mask = (email = '') => {
  const [user, domain = ''] = String(email).split('@')
  return `${user.slice(0, 2)}***@${domain.slice(0, 2)}***`
}

initializeApp({ projectId: process.env.FIREBASE_PROJECT || 'p2-dashboard' })
const auth = getAuth()
const db = getFirestore()

const accounts = []
let pageToken
do {
  const page = await auth.listUsers(1000, pageToken)
  accounts.push(...page.users)
  pageToken = page.pageToken
} while (pageToken)

const docs = accounts.length
  ? await db.getAll(...accounts.map((u) => db.collection('users').doc(u.uid)))
  : []
const roleOf = new Map(docs.map((d) => [d.id, d.exists ? d.get('role') : null]))

const grant = new Set(
  (process.env.GRANT_INTERNAL_TO || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
)

const missing = []
for (const u of accounts) {
  const role = u.customClaims?.role || roleOf.get(u.uid)
  if (ROLES.has(role)) continue
  const email = (u.email || '').toLowerCase()
  if (email && grant.has(email)) {
    await db.collection('users').doc(u.uid).set({
      email: u.email,
      displayName: u.displayName || u.email,
      role: 'internal',
      tenantId: 'p2-core',
      createdAt: new Date().toISOString(),
      provisionedBy: 'deploy workflow',
    }, { merge: true })
    grant.delete(email)
    console.log(`Granted internal role: ${mask(u.email)}`)
    continue
  }
  missing.push(u)
}

for (const email of grant) console.log(`::warning::No account found for ${mask(email)}; nothing granted.`)

console.log(`Accounts: ${accounts.length} total, ${accounts.length - missing.length} with a role, ${missing.length} without.`)
if (!missing.length) process.exit(0)

for (const u of missing) {
  const last = u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString().slice(0, 10) : 'never'
  console.log(`  no role: ${mask(u.email)}  created ${new Date(u.metadata.creationTime).toISOString().slice(0, 10)}  last sign in ${last}`)
}

if (process.env.ALLOW_UNPROVISIONED === 'true') {
  console.log('::warning::Deploying anyway (allow_unprovisioned). The accounts above will see "not set up" and get no data.')
  process.exit(0)
}

console.log(`::error::${missing.length} account(s) have no role and would be locked out by this release. ` +
  'Re-run the Deploy workflow with grant_internal_to listing the staff emails among them, ' +
  'or with allow_unprovisioned checked if none of them should have access.')
process.exit(1)
