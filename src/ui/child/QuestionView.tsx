import { useState, type FormEvent } from 'react'
import type {
  Answer,
  FillInQuestion,
  MatchQuestion,
  MultipleChoiceQuestion,
  OrderQuestion,
  Question,
  TrueFalseQuestion,
} from '../../quiz/model'
import { isCorrect } from '../../quiz/grade'
import { scramble, shuffle } from '../../quiz/random'
import { classes } from '../classes'
import { de } from '../i18n/de'
import { ArrangeBoard } from './ArrangeBoard'

interface Props<Q extends Question> {
  question: Q
  /** The child's answer once given: the question is locked and shows what was right. */
  answer?: Answer
  onAnswer: (answer: Answer) => void
}

/**
 * One question, by its type. Multiple choice and true/false are answered with one tap; fill-in,
 * matching and ordering with "Prüfen". Mount it with a `key` per question, since it keeps the
 * shown order of choices and tiles and the child's unfinished answer.
 */
export function QuestionView({ question, answer, onAnswer }: Props<Question>) {
  return (
    <div className="question">
      <h1 className="question-prompt">{question.prompt}</h1>
      {answer === undefined && <p className="hint question-hint">{de.quiz.typeHint[question.type]}</p>}
      <Body question={question} answer={answer} onAnswer={onAnswer} />
    </div>
  )
}

function Body(props: Props<Question>) {
  const { question } = props
  switch (question.type) {
    case 'mc':
      return <ChoiceQuestion {...props} question={question} />
    case 'tf':
      return <StatementQuestion {...props} question={question} />
    case 'fill':
      return <FillQuestion {...props} question={question} />
    case 'match':
      return <MatchBoard {...props} question={question} />
    case 'order':
      return <OrderBoard {...props} question={question} />
  }
}

/** The class of a choice once answered: green for the right one, red for a wrong pick. */
function choiceClass(answered: boolean, right: boolean, picked: boolean) {
  return classes('choice', answered && right && 'choice-right', answered && picked && !right && 'choice-wrong')
}

function ChoiceQuestion({ question, answer, onAnswer }: Props<MultipleChoiceQuestion>) {
  const [order] = useState(() => shuffle(question.choices.map((_, i) => i)))
  const answered = answer !== undefined
  return (
    <div className="choices">
      {order.map((i) => (
        <button
          key={i}
          type="button"
          className={choiceClass(answered, i === question.answer, answer === i)}
          disabled={answered}
          onClick={() => onAnswer(i)}
        >
          {question.choices[i]}
        </button>
      ))}
    </div>
  )
}

function StatementQuestion({ question, answer, onAnswer }: Props<TrueFalseQuestion>) {
  const answered = answer !== undefined
  return (
    <div className="choices choices-two">
      {[true, false].map((value) => (
        <button
          key={String(value)}
          type="button"
          className={choiceClass(answered, value === question.answer, answer === value)}
          disabled={answered}
          onClick={() => onAnswer(value)}
        >
          {value ? de.quiz.statementTrue : de.quiz.statementFalse}
        </button>
      ))}
    </div>
  )
}

function FillQuestion({ question, answer, onAnswer }: Props<FillInQuestion>) {
  const [text, setText] = useState('')
  const answered = answer !== undefined
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!answered && text.trim() !== '') onAnswer(text)
  }
  return (
    <form className="fill" onSubmit={submit}>
      <label className="sr-only" htmlFor="fill-answer">
        {de.quiz.fillLabel}
      </label>
      <input
        id="fill-answer"
        className={classes('fill-input', answered && (isCorrect(question, answer) ? 'fill-right' : 'fill-wrong'))}
        value={text}
        onChange={(event) => setText(event.target.value)}
        readOnly={answered}
        placeholder={de.quiz.fillPlaceholder}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        autoFocus
      />
      {!answered && (
        <button type="submit" className="button button-primary" disabled={text.trim() === ''}>
          {de.quiz.check}
        </button>
      )}
    </form>
  )
}

/** Matching and ordering: slots and tiles, checked with "Prüfen". */
function useArrangement(tiles: readonly string[]) {
  const [shown] = useState(() => scramble(tiles))
  const [slots, setSlots] = useState<(number | null)[]>(() => tiles.map(() => null))
  const placed = slots.map((slot) => (slot === null ? '' : shown[slot]!))
  return { shown, slots, setSlots, placed, complete: slots.every((slot) => slot !== null) }
}

function CheckButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className="button button-primary" disabled={disabled} onClick={onClick}>
      {de.quiz.check}
    </button>
  )
}

function MatchBoard({ question, answer, onAnswer }: Props<MatchQuestion>) {
  const rights = question.pairs.map((pair) => pair.right)
  const { shown, slots, setSlots, placed, complete } = useArrangement(rights)
  const given = Array.isArray(answer) ? answer : undefined
  return (
    <>
      <ArrangeBoard
        tiles={shown}
        slots={slots}
        onChange={setSlots}
        labels={question.pairs.map((pair) => pair.left)}
        results={given && rights.map((right, i) => given[i] === right)}
      />
      {!given && <CheckButton disabled={!complete} onClick={() => onAnswer(placed)} />}
    </>
  )
}

function OrderBoard({ question, answer, onAnswer }: Props<OrderQuestion>) {
  const { shown, slots, setSlots, placed, complete } = useArrangement(question.items)
  const given = Array.isArray(answer) ? answer : undefined
  return (
    <>
      <ArrangeBoard
        tiles={shown}
        slots={slots}
        onChange={setSlots}
        results={given && question.items.map((item, i) => given[i] === item)}
      />
      {!given && <CheckButton disabled={!complete} onClick={() => onAnswer(placed)} />}
    </>
  )
}
