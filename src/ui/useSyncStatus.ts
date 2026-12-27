import { useSyncExternalStore } from 'react'
import type { Sync, SyncStatus } from '../storage/cache/CachedStore'

const idle: SyncStatus = { state: 'idle', pending: 0 }
const never = () => () => {}

/** How the writes to Drive are getting on; always idle without Drive (demo mode). */
export function useSyncStatus(sync: Sync | undefined): SyncStatus {
  return useSyncExternalStore(
    sync ? (onChange) => sync.onStatus(onChange) : never,
    () => sync?.status ?? idle,
    () => idle,
  )
}
