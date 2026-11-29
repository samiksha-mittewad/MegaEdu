import { Outlet } from 'react-router-dom'
import { Brand } from './Brand'

export function AuthenticationLayout() {
  return <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background">
    <header className="border-b border-border bg-white"><div className="site-container py-4"><Brand /></div></header>
    <main className="grid place-items-center px-5 py-12"><Outlet /></main>
  </div>
}
