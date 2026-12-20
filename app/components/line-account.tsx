'use client'

import { createContext, type ReactNode } from 'react'

export const LineAccount = createContext<string | null>(null)

export function LineProvider({ account, children }: { account: string | null; children: ReactNode }) {
  return <LineAccount value={account}>{children}</LineAccount>
}
