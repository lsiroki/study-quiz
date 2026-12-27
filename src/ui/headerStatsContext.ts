import { createContext, useContext } from 'react'

/** The child's stars and streak, shown in the app's header while a child is picked. */
export interface HeaderStatsValue {
  stars: number
  streak: number
}

/** Lets the child's screens put their stars and streak into the header (`null` hides them). */
export const HeaderStatsContext = createContext<(stats: HeaderStatsValue | null) => void>(() => {})

export const useSetHeaderStats = () => useContext(HeaderStatsContext)
