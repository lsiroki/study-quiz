import type { Child } from '../../storage/files'
import { de } from '../i18n/de'

/** "Wer lernt heute?": one big button per child. */
export function ProfilePicker({ children, onPick }: { children: Child[]; onPick: (child: Child) => void }) {
  return (
    <div className="profiles">
      <h1>{de.profiles.title}</h1>
      {children.length === 0 ? (
        <p className="muted">{de.profiles.none}</p>
      ) : (
        <>
          <p className="muted">{de.profiles.intro}</p>
          <ul className="profile-list">
            {children.map((child) => (
              <li key={child.id}>
                <button type="button" className="profile" onClick={() => onPick(child)}>
                  <span className="profile-avatar" aria-hidden="true">
                    {child.avatar}
                  </span>
                  <span className="profile-name">{child.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
