import { initializeApp, getApps } from 'firebase/app'
import {
  initializeFirestore, persistentLocalCache, connectFirestoreEmulator,
  persistentMultipleTabManager, CACHE_SIZE_UNLIMITED,
} from 'firebase/firestore'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { getStorage, connectStorageEmulator } from 'firebase/storage'
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions'
import { getMessaging, isSupported as messagingIsSupported } from 'firebase/messaging'

const firebaseConfig = {
  apiKey: 'AIzaSyDm5I5iCbe3_0IZdtabw4WYTMW1YTaL9R4',
  authDomain: 'p2-dashboard.firebaseapp.com',
  projectId: 'p2-dashboard',
  storageBucket: 'p2-dashboard.firebasestorage.app',
  messagingSenderId: '666712594799',
  appId: '1:666712594799:web:48a3a87f6557fdd5e3b09a',
}

const app = initializeApp(firebaseConfig)

// Secondary app used to create users without signing out the current session
const secondaryApp = getApps().find(a => a.name === 'secondary') || initializeApp(firebaseConfig, 'secondary')

// Offline-first local cache. Multi-tab manager keeps data consistent across
// multiple browser tabs and desktop (Tauri) windows; unlimited cache size lets
// field crews retain full project data with no connection. Writes made offline
// reflect immediately via the local cache (optimistic UI) and flush on reconnect.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
    cacheSizeBytes: CACHE_SIZE_UNLIMITED,
  }),
})
export const auth = getAuth(app)
export const secondaryAuth = getAuth(secondaryApp)
export const storage = getStorage(app)
export const functions = getFunctions(app)

// Local development against the Firebase Emulator Suite. Opt in with
// VITE_USE_EMULATORS=true in .env.local (dev server only, never in a build)
// so local work cannot touch production data. See README "Local emulators".
export const usingEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true'
if (usingEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
}

// Cloud Messaging is only available in browsers with service-worker + push
// support; resolve to null elsewhere so callers can no-op gracefully.
export async function getMessagingIfSupported() {
  try {
    return (await messagingIsSupported()) ? getMessaging(app) : null
  } catch {
    return null
  }
}
