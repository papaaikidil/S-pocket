import { useMemo, useSyncExternalStore } from 'react'
import { repository } from '../services/repository'
import type { AppState } from '../types'

export function useAppState(): AppState {
  return useSyncExternalStore(repository.subscribe, repository.getState, repository.getState)
}

/** Waktu "sekarang" yang stabil selama komponen hidup (cukup untuk tampilan harian). */
export function useNow(): Date {
  return useMemo(() => new Date(), [])
}
