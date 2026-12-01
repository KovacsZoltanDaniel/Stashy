import { describe, expect, it } from 'vitest'
import {
  canWriteFor,
  correctionDelta,
  inMonth,
  memberBalance,
  monthStart,
  shiftMonth,
  summarize,
  toCents,
} from './calc.js'

describe('toCents', () => {
  it('egész és tizedes összegeket is érvényesen olvas', () => {
    expect(toCents('1234')).toBe(123400)
    expect(toCents('1234,5')).toBe(123450)
    expect(toCents('1234.50')).toBe(123450)
    expect(toCents('0,05')).toBe(5)
    expect(toCents(' 7 000 ')).toBe(700000)
  })

  it('negatív összeget is elfogad', () => {
    expect(toCents('-12,3')).toBe(-1230)
  })

  it('érvénytelen szövegre NaN-t ad', () => {
    expect(toCents('')).toBeNaN()
    expect(toCents('abc')).toBeNaN()
    expect(toCents('1,234,5')).toBeNaN()
    expect(toCents('12,345')).toBeNaN()
  })

  it('nem csinál lebegőpontos hibát', () => {
    expect(toCents('0,1') + toCents('0,2')).toBe(30)
    expect(toCents('19,99')).toBe(1999)
  })
})

describe('memberBalance', () => {
  const a = 'a'
  const b = 'b'
  const data = {
    incomes: [
      { member_id: a, amount_cents: 700000 },
      { member_id: b, amount_cents: 500000 },
    ],
    expenses: [
      { paid_by: a, amount_cents: 12050 },
      { paid_by: b, amount_cents: 30000 },
      { paid_by: a, amount_cents: 1000 },
    ],
    corrections: [{ member_id: b, delta_cents: -2500 }],
  }

  it('fizetés mínusz a saját fizetésű kiadások', () => {
    expect(memberBalance(a, data)).toBe(700000 - 12050 - 1000)
  })

  it('beleszámolja az egyenleg-javítást', () => {
    expect(memberBalance(b, data)).toBe(500000 - 30000 - 2500)
  })

  it('üres adatra nullát ad', () => {
    expect(memberBalance('x')).toBe(0)
  })
})

describe('summarize', () => {
  const members = [{ id: 'a' }, { id: 'b' }]
  const data = {
    incomes: [
      { member_id: 'a', amount_cents: 700000 },
      { member_id: 'b', amount_cents: 500000 },
    ],
    expenses: [
      { paid_by: 'a', amount_cents: 12050 },
      { paid_by: 'b', amount_cents: 30000 },
    ],
    corrections: [{ member_id: 'b', delta_cents: -2500 }],
  }

  it('a szabad közös pénz a tagok összegeinek összege', () => {
    const s = summarize(members, data)
    expect(s.pot).toBe(s.perMember.a + s.perMember.b)
  })

  it('a részletező sorok összege kiadja a szabad közös pénzt', () => {
    const s = summarize(members, data)
    expect(s.pot).toBe(s.incomesTotal - s.expensesTotal + s.correctionsTotal)
    expect(s.pot).toBe(1200000 - 42050 - 2500)
  })

  it('a kilépett tag sorait nem számolja bele', () => {
    const s = summarize([{ id: 'a' }], data)
    expect(s.incomesTotal).toBe(700000)
    expect(s.expensesTotal).toBe(12050)
    expect(s.correctionsTotal).toBe(0)
    expect(s.pot).toBe(700000 - 12050)
  })

  it('szerkesztés vagy törlés után is helyes marad, mert mindig a sorokból számol', () => {
    const before = summarize(members, data)
    const edited = { ...data, expenses: data.expenses.filter((e) => e.amount_cents !== 30000) }
    const after = summarize(members, edited)
    expect(after.pot - before.pot).toBe(30000)
  })

  it('az átvitel automatikus: a hónapok összeadódnak', () => {
    const twoMonths = {
      incomes: [
        { member_id: 'a', amount_cents: 500000, month: '2026-10-01' },
        { member_id: 'a', amount_cents: 500000, month: '2026-11-01' },
      ],
      expenses: [{ paid_by: 'a', amount_cents: 200000, spent_on: '2026-10-20' }],
      corrections: [],
    }
    expect(summarize([{ id: 'a' }], twoMonths).pot).toBe(800000)
  })
})

describe('egyenleg-javítás', () => {
  it('a különbséget adja, hogy a most nálam a valós összeg legyen', () => {
    const current = 90000
    const delta = correctionDelta(85000, current)
    expect(current + delta).toBe(85000)
    expect(delta).toBe(-5000)
  })
})

describe('hónapok', () => {
  it('a hónap első napját adja', () => {
    expect(monthStart(new Date(2026, 10, 26))).toBe('2026-11-01')
  })

  it('hónapot léptet évhatáron át is', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01')
  })

  it('felismeri, melyik hónapba esik egy dátum', () => {
    expect(inMonth('2026-11-30', '2026-11-01')).toBe(true)
    expect(inMonth('2026-12-01', '2026-11-01')).toBe(false)
  })
})

describe('canWriteFor', () => {
  const me = { id: 'me', role: 'member' }
  it('Pár módban mindenki mindent írhat', () => {
    expect(canWriteFor({ usage_mode: 'couple' }, me, 'other')).toBe(true)
  })
  it('Barátok módban csak a sajátját', () => {
    expect(canWriteFor({ usage_mode: 'friends' }, me, 'other')).toBe(false)
    expect(canWriteFor({ usage_mode: 'friends' }, me, 'me')).toBe(true)
  })
  it('a létrehozó mindent írhat', () => {
    expect(canWriteFor({ usage_mode: 'friends' }, { id: 'c', role: 'creator' }, 'other')).toBe(true)
  })
})
