import type { ReactNode } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { AuthenticationLayout } from '@/components/layout/AuthenticationLayout'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { publicPages, site } from '@/config/site'
import { adminPages } from '@/features/admin-dashboard/navigation'
import { usePageDetails } from '@/hooks/usePageDetails'
import { AdminLoginPage, AdminPage } from '@/pages/admin/AdminPages'
import { NotFoundPage } from '@/pages/public/NotFoundPage'

function Page({ title, children }: { title: string; children: ReactNode }) {
  usePageDetails(title + ' | ' + site.name + ' ' + site.descriptor)
  return children
}

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    hydrateFallbackElement: <p role="status" className="site-container py-8">Loading page…</p>,
    children: [
      { index: true, lazy: async () => {
        const { HomePage } = await import('@/pages/public/HomePage')
        return { Component: () => <Page title="Home"><HomePage /></Page> }
      } },
      ...publicPages.map(({ path, title }) => ({
        path,
        lazy: async () => {
          const { PlaceholderPage } = await import('@/pages/public/PlaceholderPage')
          return { Component: () => <Page title={title}><PlaceholderPage path={path} title={title} /></Page> }
        },
      })),
      { path: '*', element: <Page title="Page not found"><NotFoundPage /></Page> },
    ],
  },
  {
    path: '/admin/login',
    element: <AuthenticationLayout />,
    children: [{ index: true, element: <Page title="Admin sign-in"><AdminLoginPage /></Page> }],
  },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate replace to="/admin/dashboard" /> },
      ...adminPages.map(({ path, title }) => ({ path, element: <Page title={title}><AdminPage title={title} /></Page> })),
      { path: '*', element: <Page title="Page not found"><NotFoundPage /></Page> },
    ],
  },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}
