import { redirect } from 'next/navigation'
import { returnPath } from '../return-path'

export default async function SignupPage({ searchParams }: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const { next } = await searchParams
  const path = typeof next === 'string' ? returnPath(next, '') : ''
  redirect(path ? `/login?next=${encodeURIComponent(path)}` : '/login')
}
