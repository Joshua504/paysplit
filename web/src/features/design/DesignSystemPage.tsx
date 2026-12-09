import { useState } from 'react'
import { ArrowUpRight, Plus, Send, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader } from '@/components/ui/Card'
import { Progress } from '@/components/ui/Progress'
import { TextAreaField, TextField } from '@/components/ui/TextField'
import { Alert } from '@/components/ui/Alert'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Skeleton } from '@/components/ui/Skeleton'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'

const colours = [
  { name: 'Paper', hex: '#F5F3EC', token: 'paper' },
  { name: 'Surface', hex: '#FFFFFF', token: 'surface' },
  { name: 'Ink', hex: '#101815', token: 'ink' },
  { name: 'Brand', hex: '#0E5C46', token: 'brand' },
  { name: 'Brand soft', hex: '#E4F0E9', token: 'brand-soft' },
  { name: 'Accent', hex: '#E7B54A', token: 'accent' },
  { name: 'Success', hex: '#067647', token: 'success' },
  { name: 'Warning', hex: '#A35A06', token: 'warning' },
  { name: 'Danger', hex: '#B42318', token: 'danger' },
  { name: 'Info', hex: '#175CD3', token: 'info' },
]

export function DesignSystemPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const [email, setEmail] = useState('ada@example.com')

  return (
    <>
      <PageHeader
        eyebrow="Foundation"
        title="Design system"
        description="The tokens, type, controls and states every PaySplit screen is built from. Components are accessible by default and map directly to the product language."
        actions={<Badge tone="outline">Phase 1</Badge>}
      />

      <div className="mt-7 space-y-4">
        <Card>
          <CardHeader
            title="Colour"
            description="Warm paper, deep pine and a single marigold accent. Tokens live in src/index.css."
          />
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {colours.map((colour) => (
                <div key={colour.token} className="overflow-hidden rounded-xl border border-line">
                  <div className="h-16" style={{ backgroundColor: colour.hex }} />
                  <div className="bg-surface px-3 py-2">
                    <p className="text-xs font-bold text-ink">{colour.name}</p>
                    <p className="tabular text-2xs uppercase text-muted">
                      {colour.hex} · {colour.token}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Typography" description="Manrope for the interface, Instrument Serif for moments." />
            <CardContent className="space-y-5">
              <div>
                <p className="text-2xs font-bold uppercase tracking-[0.12em] text-muted">Display · 42/40</p>
                <p className="mt-1 font-display text-[2.6rem] leading-[1.02] tracking-[-0.015em]">
                  Split pay, not promises.
                </p>
              </div>
              <div>
                <p className="text-2xs font-bold uppercase tracking-[0.12em] text-muted">Heading · 15</p>
                <p className="mt-1 text-[0.9375rem] font-bold tracking-[-0.01em]">
                  Every rule runs in priority order
                </p>
              </div>
              <div>
                <p className="text-2xs font-bold uppercase tracking-[0.12em] text-muted">Body · 14</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  Percentages use the original salary. A rule that cannot be fully funded is skipped, and later
                  rules still run.
                </p>
              </div>
              <div>
                <p className="text-2xs font-bold uppercase tracking-[0.12em] text-muted">Numeric · tabular</p>
                <p className="tabular mt-1 font-display text-[2rem] leading-none">₦1,850,000.00</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Buttons" description="One primary action per view. Loading and disabled states included." />
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Button>Primary</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="accent">Accent</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm">Small</Button>
                <Button size="md">Medium</Button>
                <Button size="lg">Large</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button loading>Saving</Button>
                <Button disabled>Disabled</Button>
                <Button variant="secondary">
                  <Plus className="size-4" aria-hidden="true" />
                  Add wallet
                </Button>
                <Button variant="secondary">
                  Send
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Fields" description="Labels stay visible. Errors are announced, hints are described." />
            <CardContent className="space-y-4">
              <TextField
                label="Email address"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                hint="We send salary receipts here."
                autoComplete="email"
              />
              <TextField
                label="Account number"
                defaultValue="01234"
                error="Enter the 10-digit account number."
                inputMode="numeric"
              />
              <TextAreaField
                label="Narration"
                optional
                placeholder="What should the recipient see?"
                hint="Up to 200 characters."
              />
              <TextField label="Salary day" type="number" min={1} max={31} defaultValue={25} disabled />
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Badges and progress" description="Status is never colour alone: every badge carries a word." />
            <CardContent className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge tone="neutral">Draft</Badge>
                <Badge tone="brand">Active</Badge>
                <Badge tone="success" dot>
                  Approved
                </Badge>
                <Badge tone="warning">Pending review</Badge>
                <Badge tone="danger">Failed</Badge>
                <Badge tone="info">Processing</Badge>
                <Badge tone="outline">Phase 1</Badge>
              </div>
              <div className="space-y-4 rounded-xl bg-brand-tint/60 p-4">
                <Progress value={64} label="Emergency fund target" />
                <Progress value={33} label="Salary allocated" tone="accent" />
                <Progress value={100} label="KYC complete" tone="success" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader title="Feedback" description="Alerts, empty and loading states used across every data screen." />
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <Alert tone="success" title="Salary received">
                ₦1,850,000.00 landed in your salary account. Your split is running now.
              </Alert>
              <Alert tone="warning" title="Transfer pending">
                We are confirming this transfer with the bank before retrying anything.
              </Alert>
              <Alert tone="danger" title="Rule skipped">
                Rent 2027 needed ₦555,000 but only ₦500,000 was available.
              </Alert>
              <Alert tone="info" title="Verification in progress">
                Liveness checks usually finish in under a minute.
              </Alert>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <EmptyState
                icon={<Wallet />}
                title="No wallets yet"
                description="Create a wallet for rent, emergency savings or anything you are saving toward."
                action={
                  <Button size="sm">
                    <Plus className="size-4" aria-hidden="true" />
                    Create a wallet
                  </Button>
                }
                className="py-8"
              />
              <div className="rounded-2xl border border-line bg-surface p-5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-3 h-8 w-40" />
                <Skeleton className="mt-4 h-2 w-full" />
                <Skeleton className="mt-2 h-2 w-2/3" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Table" description="Tabular numbers, quiet headers and status text." />
          <div className="mt-3">
            <Table>
              <THead>
                <TR className="hover:bg-transparent">
                  <TH>Destination</TH>
                  <TH>Method</TH>
                  <TH className="text-right">Requested</TH>
                  <TH className="text-right">Status</TH>
                </TR>
              </THead>
              <TBody>
                <TR>
                  <TD className="font-semibold text-ink">Rent 2027</TD>
                  <TD className="text-muted">30% of salary</TD>
                  <TD className="tabular text-right font-semibold">₦555,000.00</TD>
                  <TD className="text-right">
                    <Badge tone="success" dot>
                      Successful
                    </Badge>
                  </TD>
                </TR>
                <TR>
                  <TD className="font-semibold text-ink">Mum</TD>
                  <TD className="text-muted">Fixed · Family</TD>
                  <TD className="tabular text-right font-semibold">₦150,000.00</TD>
                  <TD className="text-right">
                    <Badge tone="warning">Pending</Badge>
                  </TD>
                </TR>
              </TBody>
            </Table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Dialog"
            description="Native dialog element: focus is trapped and Escape closes it."
            action={
              <Button variant="secondary" size="sm" onClick={() => setModalOpen(true)}>
                Open dialog
              </Button>
            }
          />
          <CardContent>
            <p className="text-[0.8125rem] leading-relaxed text-muted">
              Confirmation dialogs explain the money movement, then ask for one clear action. Destructive
              actions use the danger variant and never sit next to the primary action without spacing.
            </p>
          </CardContent>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create a rule"
        description="This is a design-system preview; nothing is saved yet."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>
              <Send className="size-4" aria-hidden="true" />
              Save draft
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField label="Rule name" defaultValue="Rent 2027" />
          <TextField label="Amount" inputMode="decimal" defaultValue="30%" hint="Percentage of the original salary." />
        </div>
      </Modal>
    </>
  )
}
