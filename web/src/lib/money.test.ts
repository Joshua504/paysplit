import { formatNaira, formatBps, koboToPlain, parseNairaToKobo } from './money'

describe('money', () => {
  it('formats kobo as naira', () => {
    expect(formatNaira(0)).toBe('₦0.00')
    expect(formatNaira(123450)).toBe('₦1,234.50')
    expect(formatNaira(125000000)).toBe('₦1,250,000.00')
  })

  it('renders plain decimal strings without locales', () => {
    expect(koboToPlain(0)).toBe('0.00')
    expect(koboToPlain(5)).toBe('0.05')
    expect(koboToPlain(123450)).toBe('1234.50')
    expect(koboToPlain(-100)).toBe('-1.00')
  })

  it('parses naira without floating-point drift', () => {
    expect(parseNairaToKobo('1,250.50')).toBe(125050)
    expect(parseNairaToKobo('₦10,000')).toBe(1000000)
    expect(parseNairaToKobo('0.1')).toBe(10)
    expect(parseNairaToKobo('.5')).toBe(50)
    expect(parseNairaToKobo('12.')).toBe(1200)
  })

  it('rejects invalid input', () => {
    for (const bad of ['', '-1', '1.234', 'abc', '1.2.3', '1e5']) {
      expect(parseNairaToKobo(bad)).toBeNull()
    }
  })

  it('formats basis points as percentages', () => {
    expect(formatBps(3000)).toBe('30%')
    expect(formatBps(3050)).toBe('30.5%')
    expect(formatBps(10000)).toBe('100%')
  })
})
