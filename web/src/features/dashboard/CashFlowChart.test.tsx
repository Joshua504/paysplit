import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CashFlowChart } from './CashFlowChart'

describe('CashFlowChart', () => {
  it('keeps the maximum inflow within the upper half of the plot', () => {
    const { container } = render(
      <CashFlowChart data={[{ date: '2026-12-15', in: 150_000, out: 0 }]} />,
    )

    const maximumInflow = container.querySelector<HTMLElement>('.bg-ps-blue')

    expect(maximumInflow).not.toBeNull()
    expect(maximumInflow).toHaveStyle({ top: '0%', height: '50%' })
  })
})