import { LocalRepository } from './localRepository'

export type { Repository } from './memoryRepository'

/** Satu-satunya instance yang dipakai aplikasi. Panggil `await repository.init()` sebelum render. */
export const repository = new LocalRepository()
