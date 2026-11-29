import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export function usePageDetails(title: string) {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = title
  }, [title])
  useEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }, [pathname])
}
