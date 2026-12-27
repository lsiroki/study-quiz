import { useState } from 'react'
import type { AppFile } from '../../storage/files'
import { classes } from '../classes'
import { de } from '../i18n/de'
import { GoalTab } from './GoalTab'
import { OverviewTab } from './OverviewTab'
import { ProfileTab } from './ProfileTab'
import { SettingsTab } from './SettingsTab'
import { TopicsTab } from './TopicsTab'

const TABS = ['overview', 'goal', 'topics', 'profile', 'settings'] as const
type Tab = (typeof TABS)[number]

const ICONS: Record<Tab, string> = { overview: '📊', goal: '🎁', topics: '📚', profile: '🙂', settings: '⚙️' }

/** The open parent area for the child on this device: one tab per part. */
export function ParentArea({
  app,
  childId,
  onAppChange,
  onClose,
}: {
  app: AppFile
  childId?: string
  onAppChange: (app: AppFile) => void
  onClose: (childId?: string) => void
}) {
  const [tab, setTab] = useState<Tab>('overview')
  // On Google an account holds one child (D-20); demo mode's sample children share one file.
  const child = app.children.find((c) => c.id === childId) ?? (app.children.length === 1 ? app.children[0] : undefined)

  const header = (
    <div className="parent-head">
      <h1>{child ? de.parent.titleFor(child.name) : de.parent.title}</h1>
      <button type="button" className="button button-quiet" title={de.parent.closeTitle} onClick={() => onClose(child?.id)}>
        {de.parent.close}
      </button>
    </div>
  )

  if (!child) {
    return (
      <div className="parent">
        {header}
        <ProfileTab onSaved={onAppChange} />
      </div>
    )
  }

  return (
    <div className="parent">
      {header}
      <div className="parent-tabs" role="tablist" aria-label={de.parent.tabs.label}>
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`tab-${name}`}
            aria-selected={tab === name}
            aria-controls="parent-panel"
            className={classes('parent-tab', tab === name && 'parent-tab-on')}
            onClick={() => setTab(name)}
          >
            <span aria-hidden="true">{ICONS[name]}</span>
            <span>{de.parent.tabs[name]}</span>
          </button>
        ))}
      </div>
      <div id="parent-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="parent-panel">
        {tab === 'overview' && <OverviewTab child={child} />}
        {tab === 'goal' && <GoalTab child={child} />}
        {tab === 'topics' && <TopicsTab child={child} />}
        {tab === 'profile' && <ProfileTab child={child} onSaved={onAppChange} />}
        {tab === 'settings' && <SettingsTab onAppChange={onAppChange} />}
      </div>
    </div>
  )
}
