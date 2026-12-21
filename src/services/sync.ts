import { repository } from './repository'
import { createDriveApi } from './drive'
import { DriveSync } from './driveSync'
import { googleAuth } from './googleAuth'

const store = (() => {
  try {
    localStorage.getItem('x')
    return localStorage
  } catch {
    return undefined
  }
})()

export const driveSync = new DriveSync({ repo: repository, drive: createDriveApi(), auth: googleAuth, ...(store ? { store } : {}) })
