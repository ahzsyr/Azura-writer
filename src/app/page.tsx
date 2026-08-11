import { Workspace } from '@/components/Workspace'
import { ErrorBoundary } from '@/components/shell/ErrorBoundary'

/** Prevent Next from emitting year-long s-maxage on the HTML shell (Hostinger CDN). */
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default function HomePage() {
  return (
    <ErrorBoundary>
      <Workspace />
    </ErrorBoundary>
  )
}
