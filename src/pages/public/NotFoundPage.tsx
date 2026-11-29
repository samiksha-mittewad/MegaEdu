import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/primitives'

export function NotFoundPage() {
  return <div className="site-container py-20 text-center">
    <p className="font-semibold text-primary">404</p>
    <h1 tabIndex={-1} className="mt-3 text-4xl font-semibold tracking-tight">Page not found</h1>
    <p className="mt-4 text-muted-foreground">Check the address or return to the homepage.</p>
    <Button asChild className="mt-6"><Link to="/">Back to home</Link></Button>
  </div>
}
