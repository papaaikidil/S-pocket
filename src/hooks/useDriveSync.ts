import { useSyncExternalStore } from 'react'
import { driveSync } from '../services/sync'

export function useDriveSync() {
  return useSyncExternalStore(driveSync.subscribe, driveSync.getState, driveSync.getState)
}
