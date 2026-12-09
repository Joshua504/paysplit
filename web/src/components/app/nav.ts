import {
  ArrowLeftRight,
  LayoutDashboard,
  Layers,
  Settings,
  SlidersHorizontal,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  phase?: string
}

export type NavGroup = {
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/wallets', label: 'Wallets', icon: Wallet, phase: 'Phase 3' },
      { to: '/beneficiaries', label: 'Beneficiaries', icon: Users, phase: 'Phase 3' },
      { to: '/rules', label: 'Rules', icon: SlidersHorizontal, phase: 'Phase 4' },
    ],
  },
  {
    label: 'Activity',
    items: [
      { to: '/splits', label: 'Splits', icon: Layers, phase: 'Phase 4' },
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, phase: 'Phase 5' },
      { to: '/settings', label: 'Settings', icon: Settings, phase: 'Phase 6' },
    ],
  },
]

export const allNavItems = navGroups.flatMap((group) => group.items)
