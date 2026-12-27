import { useEffect, useState } from 'react'
import { checkPin, hashPin } from '../../auth/pin'
import { readApp, updateApp } from '../../storage/app'
import type { AppFile } from '../../storage/files'
import { de } from '../i18n/de'
import { useServices } from '../ServicesContext'
import { ParentArea } from './ParentArea'
import { PinPad } from './PinPad'
import { PinSetup } from './PinSetup'

type State =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'locked'; app: AppFile; attempt: number; error?: string }
  | { kind: 'open'; app: AppFile }

/**
 * The parent area (W6): behind the PIN, which is set on first use and kept as a hash in
 * `app.json`. It opens for one child, the one on this device (D-20); closing it locks it again.
 */
export function ParentApp({ childId, onClose }: { childId?: string; onClose: (childId?: string) => void }) {
  const { store } = useServices()
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    readApp(store).then(
      (app) => !cancelled && setState({ kind: 'locked', app, attempt: 0 }),
      (error: unknown) => {
        console.error(error)
        if (!cancelled) setState({ kind: 'failed' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [store])

  switch (state.kind) {
    case 'loading':
      return <p className="muted">{de.status.loading}</p>
    case 'failed':
      return <p className="error">{de.status.loadFailed}</p>
    case 'locked': {
      const { app } = state
      const cancel = () => onClose(childId)
      if (!app.pin) {
        const set = async (pin: string) => {
          try {
            const hash = await hashPin(pin)
            setState({ kind: 'open', app: await updateApp(store, (fresh) => ({ ...fresh, pin: hash })) })
          } catch (error) {
            console.error(error)
            setState({ kind: 'failed' })
          }
        }
        return <PinSetup onSet={(pin) => void set(pin)} onCancel={cancel} />
      }
      const pin = app.pin
      const enter = async (entered: string) => {
        if (await checkPin(entered, pin)) setState({ kind: 'open', app })
        else setState({ kind: 'locked', app, attempt: state.attempt + 1, error: de.parent.pin.wrong })
      }
      return (
        <PinPad
          key={state.attempt}
          title={de.parent.pin.enterTitle}
          intro={de.parent.pin.enterIntro}
          error={state.error}
          onCancel={cancel}
          onComplete={(entered) => void enter(entered)}
        />
      )
    }
    case 'open':
      return (
        <ParentArea
          app={state.app}
          childId={childId}
          onAppChange={(app) => setState({ kind: 'open', app })}
          onClose={onClose}
        />
      )
  }
}
