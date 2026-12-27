import { createContext, useContext } from 'react'
import type { Services } from '../services'

export const ServicesContext = createContext<Services | null>(null)

/** The app's `Store`, `QuestionGenerator` and `Auth`; screens get them only from here. */
export function useServices(): Services {
  const services = useContext(ServicesContext)
  if (!services) throw new Error('useServices outside ServicesContext')
  return services
}
