import { ArrowLeft, SearchX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/ui/PageHeader'
import { buttonClasses } from '@/components/ui/buttonStyles'
import { EmptyState } from '@/components/ui/EmptyState'

export function NotFoundPage() {
  return (
    <>
      <PageHeader
        eyebrow="404"
        title="This page slipped away."
        description="The route does not exist, or it moved while the build was in progress."
      />
      <div className="mt-7">
        <EmptyState
          icon={<SearchX />}
          title="Nothing here"
          description="Check the address, or head back to your dashboard."
          action={
            <Link to="/dashboard" className={buttonClasses({ size: 'md' })}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to dashboard
            </Link>
          }
        />
      </div>
    </>
  )
}
