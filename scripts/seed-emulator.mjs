// Seeds the local Firebase emulators with one login per role so the app can be
// exercised end to end without touching production.
//
//   npx firebase-tools emulators:start --only auth,firestore,storage
//   node scripts/seed-emulator.mjs
//
// Talks only to 127.0.0.1. The "Bearer owner" header is an emulator-only
// convention that bypasses security rules for seeding.

const PROJECT = 'p2-dashboard'
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`
const PASSWORD = 'local-dev-only'

const USERS = [
  { email: 'owner@p2.test',   role: 'owner',    tenantId: 'p2-core', displayName: 'Local Owner' },
  { email: 'pm@p2.test',      role: 'internal', tenantId: 'p2-core', displayName: 'Local PM' },
  { email: 'builder@p2.test', role: 'builder',  tenantId: 'qbs',     displayName: 'Local Builder' },
  { email: 'client@p2.test',  role: 'client',   tenantId: 'p2-core', displayName: 'Local Client',
    clientName: 'Local Client', clientJobIds: ['QBS-001', 'QBS-002'] },
]

const toValue = (v) =>
  Array.isArray(v) ? { arrayValue: { values: v.map(toValue) } } : { stringValue: String(v) }

async function post(url, body, headers = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`)
  return json
}

for (const { email, ...profile } of USERS) {
  let uid
  try {
    uid = (await post(`${AUTH}/accounts:signUp?key=emulator`, { email, password: PASSWORD, returnSecureToken: true })).localId
  } catch (e) {
    if (!String(e.message).includes('EMAIL_EXISTS')) throw e
    uid = (await post(`${AUTH}/accounts:signInWithPassword?key=emulator`, { email, password: PASSWORD, returnSecureToken: true })).localId
  }
  const fields = Object.fromEntries(Object.entries({ email, ...profile }).map(([k, v]) => [k, toValue(v)]))
  const res = await fetch(`${FS}/users/${uid}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields }),
  })
  if (!res.ok) throw new Error(`users/${uid}: HTTP ${res.status}`)
  console.log(`${profile.role.padEnd(8)} ${email}  (password: ${PASSWORD})`)
}
