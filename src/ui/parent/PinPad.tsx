import { useEffect, useEffectEvent, useState } from 'react'
import { PIN_LENGTH } from '../../auth/pin'
import { classes } from '../classes'
import { de } from '../i18n/de'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

/**
 * Four dots and a keypad (the keyboard's digits work too). Calls `onComplete` once four digits
 * are in; the parent remounts it (a new `key`) for the next attempt.
 */
export function PinPad({
  title,
  intro,
  error,
  onComplete,
  onCancel,
  heading: Heading = 'h1',
}: {
  /** `h2` when the pad sits inside a page section. */
  heading?: 'h1' | 'h2'
  title: string
  intro: string
  error?: string
  onComplete: (pin: string) => void
  onCancel?: () => void
}) {
  const [digits, setDigits] = useState('')
  const full = digits.length >= PIN_LENGTH

  function press(digit: string) {
    if (full) return
    const next = digits + digit
    setDigits(next)
    if (next.length === PIN_LENGTH) onComplete(next)
  }
  const back = () => !full && setDigits((d) => d.slice(0, -1))

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (/^\d$/.test(event.key)) press(event.key)
    else if (event.key === 'Backspace') back()
    else if (event.key === 'Escape') onCancel?.()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <section className="pin" aria-labelledby="pin-title">
      <span className="pin-lock" aria-hidden="true">
        🔒
      </span>
      <Heading id="pin-title">{title}</Heading>
      <p className="muted">{intro}</p>
      <div
        className={classes('pin-dots', error && 'pin-dots-error')}
        role="img"
        aria-label={`${de.parent.pin.digits}: ${de.parent.pin.digitsFilled(digits.length, PIN_LENGTH)}`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={classes('pin-dot', i < digits.length && 'pin-dot-on')} />
        ))}
      </div>
      <p className="pin-error" role="alert">
        {error}
      </p>
      <div className="pin-keys">
        {KEYS.map((key) => (
          <button key={key} type="button" className="pin-key" onClick={() => press(key)}>
            {key}
          </button>
        ))}
        {onCancel ? (
          <button type="button" className="pin-key pin-key-quiet" onClick={onCancel}>
            {de.parent.pin.cancel}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="pin-key" onClick={() => press('0')}>
          0
        </button>
        <button
          type="button"
          className="pin-key pin-key-quiet"
          aria-label={de.parent.pin.deleteTitle}
          onClick={back}
        >
          ⌫
        </button>
      </div>
    </section>
  )
}
