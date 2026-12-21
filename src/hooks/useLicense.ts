import { useSyncExternalStore } from 'react'
import { license } from '../services/licenseInstance'

export function useLicense() {
  return useSyncExternalStore(license.subscribe, license.getState, license.getState)
}
