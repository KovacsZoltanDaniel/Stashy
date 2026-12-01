import { describe, expect, it } from 'vitest'
import { memberBalance, netDeposits, piggyBalance, planOwnSpending, summarize } from './calc.js'

const deposit = (member_id, amount_cents) => ({ member_id, kind: 'deposit', amount_cents })
const withdraw = (member_id, amount_cents) => ({ member_id, kind: 'withdraw', amount_cents })

describe('persely', () => {
  it('a betét csökkenti a most nálam összeget, és növeli a perselyt', () => {
    const data = {
      incomes: [{ member_id: 'a', amount_cents: 700000 }],
      piggyMoves: [deposit('a', 300000)],
    }
    expect(memberBalance('a', data)).toBe(400000)
    expect(piggyBalance('a', data)).toBe(300000)
  })

  it('a kivétel visszateszi a pénzt a most nálam összegbe', () => {
    const data = {
      incomes: [{ member_id: 'a', amount_cents: 700000 }],
      piggyMoves: [deposit('a', 300000), withdraw('a', 100000)],
    }
    expect(memberBalance('a', data)).toBe(500000)
    expect(piggyBalance('a', data)).toBe(200000)
  })

  it('a perselyek tagonként külön vannak', () => {
    const data = { piggyMoves: [deposit('a', 100), deposit('b', 250)] }
    expect(piggyBalance('a', data)).toBe(100)
    expect(piggyBalance('b', data)).toBe(250)
    expect(netDeposits(data.piggyMoves)).toBe(350)
  })
})

describe('saját költés', () => {
  it('először a nálad lévő pénzből vesz, ha az elég', () => {
    expect(planOwnSpending(5000, 20000, 90000)).toEqual({ fromCurrent: 5000, fromPiggy: 0, ok: true })
  })

  it('ha a nálad lévő pénz nem elég, a maradékot a perselyből veszi', () => {
    expect(planOwnSpending(5000, 2000, 90000)).toEqual({ fromCurrent: 2000, fromPiggy: 3000, ok: true })
  })

  it('negatív vagy nulla nálad lévő pénznél az egészet a perselyből veszi', () => {
    expect(planOwnSpending(5000, -300, 90000)).toEqual({ fromCurrent: 0, fromPiggy: 5000, ok: true })
    expect(planOwnSpending(5000, 0, 90000)).toEqual({ fromCurrent: 0, fromPiggy: 5000, ok: true })
  })

  it('jelzi, ha sem nálad, sem a perselyben nincs elég', () => {
    expect(planOwnSpending(5000, 1000, 1000).ok).toBe(false)
    expect(planOwnSpending(5000, 1000, 4000).ok).toBe(true)
  })

  it('a bontás kiadja a teljes összeget', () => {
    const plan = planOwnSpending(7777, 1234, 99999)
    expect(plan.fromCurrent + plan.fromPiggy).toBe(7777)
  })

  it('a költés a megfelelő helyről vonódik le', () => {
    const data = {
      incomes: [{ member_id: 'a', amount_cents: 10000 }],
      piggyMoves: [deposit('a', 6000)],
      ownSpendings: [{ member_id: 'a', amount_cents: 5000, from_current_cents: 4000, from_piggy_cents: 1000 }],
    }
    // fizetés 10000 - betét 6000 - nálad lévőből 4000 = 0; persely 6000 - 1000 = 5000
    expect(memberBalance('a', data)).toBe(0)
    expect(piggyBalance('a', data)).toBe(5000)
  })
})

describe('összesítés a perselyel és a saját költéssel', () => {
  const members = [{ id: 'a' }, { id: 'b' }]
  const data = {
    incomes: [
      { member_id: 'a', amount_cents: 700000 },
      { member_id: 'b', amount_cents: 500000 },
    ],
    expenses: [{ paid_by: 'a', amount_cents: 12050 }],
    corrections: [{ member_id: 'b', delta_cents: -2500 }],
    piggyMoves: [deposit('a', 300000), withdraw('a', 50000), deposit('b', 100000)],
    ownSpendings: [{ member_id: 'a', amount_cents: 8000, from_current_cents: 8000, from_piggy_cents: 0 }],
  }

  it('a szabad közös pénz a részletező sorokból is kiadódik', () => {
    const s = summarize(members, data)
    expect(s.pot).toBe(
      s.incomesTotal - s.expensesTotal + s.correctionsTotal - s.netDepositsTotal - s.ownFromCurrentTotal,
    )
  })

  it('a perselybe tett pénz kikerül a szabad közös pénzből', () => {
    const withPiggy = summarize(members, data)
    const without = summarize(members, { ...data, piggyMoves: [], ownSpendings: [] })
    expect(without.pot - withPiggy.pot).toBe(350000 + 8000)
    expect(withPiggy.piggyTotal).toBe(350000)
  })

  it('a kilépett tag perselye nem számít bele', () => {
    const s = summarize([{ id: 'a' }], data)
    expect(s.piggyTotal).toBe(250000)
  })

  it('egy saját költés törlése visszaadja a pénzt', () => {
    const before = summarize(members, data)
    const after = summarize(members, { ...data, ownSpendings: [] })
    expect(after.pot - before.pot).toBe(8000)
  })
})
