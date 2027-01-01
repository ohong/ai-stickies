'use client'

import { createContext, useContext } from 'react'

export const Availability = createContext({ library: false, portraits: false })

export function useAvailability() {
  return useContext(Availability)
}
