import { useState } from 'react'
import { de } from '../i18n/de'
import { PinPad } from './PinPad'

type Stage = { step: 'first'; attempt: number; error?: string } | { step: 'repeat'; first: string }

/** Choosing a PIN: enter it, enter it again; a mismatch starts over. */
export function PinSetup({
  title = de.parent.pin.setTitle,
  intro = de.parent.pin.setIntro,
  heading,
  onSet,
  onCancel,
}: {
  heading?: 'h1' | 'h2'
  title?: string
  intro?: string
  onSet: (pin: string) => void
  onCancel?: () => void
}) {
  const [stage, setStage] = useState<Stage>({ step: 'first', attempt: 0 })
  if (stage.step === 'first') {
    return (
      <PinPad
        key={`first-${stage.attempt}`}
        heading={heading}
        title={title}
        intro={intro}
        error={stage.error}
        onCancel={onCancel}
        onComplete={(first) => setStage({ step: 'repeat', first })}
      />
    )
  }
  return (
    <PinPad
      key="repeat"
      heading={heading}
      title={de.parent.pin.repeatTitle}
      intro={de.parent.pin.repeatIntro}
      onCancel={onCancel}
      onComplete={(again) =>
        again === stage.first
          ? onSet(again)
          : setStage({ step: 'first', attempt: Date.now(), error: de.parent.pin.mismatch })
      }
    />
  )
}
