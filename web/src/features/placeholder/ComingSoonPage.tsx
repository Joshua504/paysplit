import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Hammer } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { buttonClasses } from '@/components/ui/buttonStyles'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'

export function ComingSoonPage({
  title,
  description,
  phase,
  icon,
  bullets,
}: {
  title: string
  description: string
  phase: string
  icon: ReactNode
  bullets: string[]
}) {
  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title={title}
        description={description}
        actions={<Badge tone="outline">{phase}</Badge>}
      />
      <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <EmptyState
            icon={icon}
            title={`${title} arrives in ${phase}`}
            description="The foundation is in place: schema, provider adapters and this shell. This screen is wired into the router now so the product structure does not shift later."
            action={
              <Link to="/dashboard" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
                Back to dashboard
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            }
          />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center gap-2 text-brand">
            <Hammer className="size-4" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-[0.12em]">Planned here</h2>
          </div>
          <ul className="mt-4 space-y-2.5">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex gap-2.5 text-[0.8125rem] leading-relaxed text-ink-soft">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand/50" aria-hidden="true" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}
