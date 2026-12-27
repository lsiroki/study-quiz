import { de } from '../i18n/de'

/** The quiet way into the parent area, at the foot of the child's screens. */
export function ParentButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="parent-entry">
      <button type="button" className="button button-quiet" title={de.parent.openTitle} onClick={onClick}>
        <span aria-hidden="true">🔒 </span>
        {de.parent.open}
      </button>
    </div>
  )
}
