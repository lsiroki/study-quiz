import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Answer, Question } from '../../quiz/model'
import { sampleTopics } from '../../sample/sampleData'
import { de } from '../i18n/de'
import { ArrangeBoard } from './ArrangeBoard'
import { QuestionView } from './QuestionView'

const question = (id: string) => sampleTopics.flatMap((t) => t.questions).find((q) => q.id === id)!

/** A question that records its answer, as the quiz screen does. */
function Harness({ q, onAnswer }: { q: Question; onAnswer: (answer: Answer) => void }) {
  const [answer, setAnswer] = useState<Answer>()
  return (
    <QuestionView
      question={q}
      answer={answer}
      onAnswer={(value) => {
        setAnswer(value)
        onAnswer(value)
      }}
    />
  )
}

const pool = () => within(screen.getByRole('group', { name: de.quiz.pool }))

describe('QuestionView', () => {
  it('answers multiple choice with one tap, giving the original index', () => {
    const onAnswer = vi.fn()
    render(<Harness q={question('q-fluesse-1')} onAnswer={onAnswer} />)
    fireEvent.click(screen.getByRole('button', { name: 'Donau' }))
    expect(onAnswer).toHaveBeenCalledWith(1)
    expect(screen.getByRole('button', { name: 'Donau' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Donau' })).toHaveClass('choice-right')
  })

  it('answers true/false with "Stimmt" and "Stimmt nicht"', () => {
    const onAnswer = vi.fn()
    render(<Harness q={question('q-fluesse-2')} onAnswer={onAnswer} />)
    fireEvent.click(screen.getByRole('button', { name: de.quiz.statementFalse }))
    expect(onAnswer).toHaveBeenCalledWith(false)
    expect(screen.getByRole('button', { name: de.quiz.statementFalse })).toHaveClass('choice-wrong')
  })

  it('checks a fill-in only once something is typed', () => {
    const onAnswer = vi.fn()
    render(<Harness q={question('q-fluesse-3')} onAnswer={onAnswer} />)
    const check = screen.getByRole('button', { name: de.quiz.check })
    expect(check).toBeDisabled()
    fireEvent.change(screen.getByLabelText(de.quiz.fillLabel), { target: { value: 'wolga' } })
    fireEvent.click(check)
    expect(onAnswer).toHaveBeenCalledWith('wolga')
    expect(screen.getByLabelText(de.quiz.fillLabel)).toHaveClass('fill-right')
  })

  it('matches by tapping a slot, then a tile', () => {
    const onAnswer = vi.fn()
    render(<Harness q={question('q-fluesse-4')} onAnswer={onAnswer} />)
    fireEvent.click(screen.getByRole('button', { name: de.quiz.slot('Moldau') }))
    fireEvent.click(pool().getByRole('button', { name: 'Prag' }))
    fireEvent.click(pool().getByRole('button', { name: 'Paris' })) // the first free slot: Seine
    fireEvent.click(pool().getByRole('button', { name: 'London' }))
    fireEvent.click(screen.getByRole('button', { name: de.quiz.check }))
    expect(onAnswer).toHaveBeenCalledWith(['Paris', 'London', 'Prag'])
  })

  it('orders by tapping the tiles one after the other', () => {
    const onAnswer = vi.fn()
    render(<Harness q={question('q-fluesse-5')} onAnswer={onAnswer} />)
    expect(screen.getByRole('button', { name: de.quiz.check })).toBeDisabled()
    for (const river of ['Wolga', 'Rhein', 'Donau', 'Elbe']) fireEvent.click(pool().getByRole('button', { name: river }))
    fireEvent.click(screen.getByRole('button', { name: de.quiz.check }))
    expect(onAnswer).toHaveBeenCalledWith(['Wolga', 'Rhein', 'Donau', 'Elbe'])
    expect(screen.getAllByRole('listitem').map((li) => li.querySelector('.slot')!.className)).toEqual([
      expect.stringContaining('slot-right'),
      expect.stringContaining('slot-wrong'),
      expect.stringContaining('slot-wrong'),
      expect.stringContaining('slot-right'),
    ])
  })
})

describe('ArrangeBoard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function Board({ onChange }: { onChange?: (slots: (number | null)[]) => void }) {
    const [slots, setSlots] = useState<(number | null)[]>([null, null, null])
    return (
      <ArrangeBoard
        tiles={['A', 'B', 'C']}
        slots={slots}
        onChange={(next) => {
          setSlots(next)
          onChange?.(next)
        }}
      />
    )
  }

  it('takes a tile out again when its slot is tapped, and fills that slot next', () => {
    const onChange = vi.fn()
    render(<Board onChange={onChange} />)
    fireEvent.click(pool().getByRole('button', { name: 'A' }))
    fireEvent.click(pool().getByRole('button', { name: 'B' }))
    fireEvent.click(screen.getByRole('button', { name: `${de.quiz.position(1)}: A` }))
    expect(onChange).toHaveBeenLastCalledWith([null, 1, null])
    fireEvent.click(pool().getByRole('button', { name: 'C' }))
    expect(onChange).toHaveBeenLastCalledWith([2, 1, null])
  })

  /** Drags a tile to the element `target`, with `elementFromPoint` pointing at it. */
  function drag(tile: HTMLElement, target: Element) {
    document.elementFromPoint = vi.fn(() => target)
    fireEvent.pointerDown(tile, { pointerId: 1, clientX: 0, clientY: 0, button: 0, pointerType: 'touch' })
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 40, clientY: 40, pointerType: 'touch' })
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 40, clientY: 40, pointerType: 'touch' })
  }

  it('drops a dragged tile into a slot, swaps two placed ones and drags one back to the pool', () => {
    const onChange = vi.fn()
    const { container } = render(<Board onChange={onChange} />)
    const slot = (i: number) => container.querySelector(`[data-drop="${i}"]`)!
    drag(pool().getByRole('button', { name: 'C' }), slot(2))
    expect(onChange).toHaveBeenLastCalledWith([null, null, 2])
    drag(pool().getByRole('button', { name: 'A' }), slot(0))
    drag(screen.getByRole('button', { name: `${de.quiz.position(1)}: A` }), slot(2))
    expect(onChange).toHaveBeenLastCalledWith([2, null, 0])
    drag(screen.getByRole('button', { name: `${de.quiz.position(1)}: C` }), container.querySelector('[data-drop="pool"]')!)
    expect(onChange).toHaveBeenLastCalledWith([null, null, 0])
  })
})
