import { createContext, useContext } from 'react'
import type { TxType } from '../types'

export interface UiApi {
  /** Buka form Tambah Transaksi (bottom sheet). */
  openAdd: (type?: TxType) => void
  openEdit: (id: string) => void
  openDetail: (id: string) => void
  openNotifications: () => void
}

export const UiContext = createContext<UiApi | null>(null)

export function useUi(): UiApi {
  const v = useContext(UiContext)
  if (!v) throw new Error('useUi harus di dalam UiProvider')
  return v
}
