import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDemoServices } from '../services'
import { App } from './App'
import { de } from './i18n/de'

describe('App', () => {
  it('shows the home screen with the newest topic as "Heute"', async () => {
    const services = await createDemoServices()
    render(<App services={services} />)
    expect(await screen.findByRole('heading', { name: 'Flüsse Europas' })).toBeInTheDocument()
    expect(screen.getByText(de.home.todayLabel)).toBeInTheDocument()
    expect(screen.getByText(de.home.questionCount(8))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: de.home.startQuiz })).toBeDisabled()
    expect(screen.getByText(de.home.moreTopics(2))).toBeInTheDocument()
    expect(screen.getByText('Mia')).toBeInTheDocument()
    expect(screen.getByText(de.app.demoBadge)).toBeInTheDocument()
  })

  it('says so when the device goes offline', async () => {
    const services = await createDemoServices()
    render(<App services={services} />)
    await screen.findByRole('heading', { name: 'Flüsse Europas' })
    expect(screen.queryByText(de.status.offline)).not.toBeInTheDocument()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByText(de.status.offline)).toBeInTheDocument()
    onLine.mockRestore()
  })
})
