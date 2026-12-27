import { useSyncExternalStore, type ReactNode } from 'react'
import type { AccountGate } from '../services'
import { ConnectScreen, SignInScreen } from './account/SignInScreen'
import { App, AppFrame } from './App'

/**
 * The app with Google: the sign-in on a new device, "Weiter als …" when Google needs a tap for a
 * new token, and the app for the signed-in child (D-20).
 */
export function GoogleRoot({ gate, updateBanner }: { gate: AccountGate; updateBanner?: ReactNode }) {
  const state = useSyncExternalStore(gate.subscribe, gate.getSnapshot)
  if (state.kind === 'ready') {
    return <App key={state.account.email} services={state.services} updateBanner={updateBanner} />
  }
  return (
    <AppFrame updateBanner={updateBanner}>
      {state.kind === 'signed-out' ? (
        <SignInScreen auth={gate.auth} />
      ) : (
        <ConnectScreen auth={gate.auth} account={state.account} />
      )}
    </AppFrame>
  )
}
