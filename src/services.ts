import { DemoAuth } from './auth/DemoAuth'
import type { Auth } from './auth/Auth'
import { FakeGenerator } from './ai/FakeGenerator'
import type { QuestionGenerator } from './ai/QuestionGenerator'
import { isDemoMode } from './config'
import { sampleParent, seedSampleData } from './sample/sampleData'
import { MemoryStore } from './storage/MemoryStore'
import type { Store } from './storage/Store'

/** The implementations the app runs on, chosen once at start-up. */
export interface Services {
  demo: boolean
  auth: Auth
  store: Store
  generator: QuestionGenerator
}

export async function createServices(search: string): Promise<Services> {
  if (!isDemoMode(search)) {
    // GoogleAuth and DriveStore arrive with W7; until then every start runs in demo mode.
    console.warn('Google sign-in is not built yet; running in demo mode.')
  }
  return createDemoServices()
}

export async function createDemoServices(): Promise<Services> {
  const store = new MemoryStore()
  await seedSampleData(store)
  return {
    demo: true,
    auth: new DemoAuth(sampleParent),
    store,
    generator: new FakeGenerator({ delayMs: 800 }),
  }
}
