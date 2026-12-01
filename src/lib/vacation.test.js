import { describe, expect, it } from 'vitest'
import { goalPercent, memberBalance, summarize, vacationBalance, vacationNet } from './calc.js'

const move = (member_id, kind, amount_cents) => ({ member_id, kind, amount_cents })
const fund = { starting_cents: 50000, goal_cents: 400000 }

describe('nyaralási keret', () => {
  it('az egyenleg: kezdőösszeg + betétek - visszavétel - elköltött', () => {
    const moves = [move('a', 'deposit', 100000), move('b', 'deposit', 50000), move('a', 'return', 20000), move('a', 'spent', 30000)]
    expect(vacationBalance(fund, moves)).toBe(50000 + 150000 - 20000 - 30000)
  })

  it('keret nélkül az egyenleg 0', () => {
    expect(vacationBalance(null, [])).toBe(0)
  })

  it('a betét csökkenti, a visszavétel növeli a tag most nálam összegét, az elköltés nem érinti', () => {
    const data = {
      incomes: [{ member_id: 'a', amount_cents: 500000 }],
      vacationMoves: [move('a', 'deposit', 200000), move('a', 'return', 50000), move('a', 'spent', 100000)],
    }
    expect(memberBalance('a', data)).toBe(500000 - 200000 + 50000)
    expect(vacationNet(data.vacationMoves)).toBe(150000)
  })

  it('a szabad közös pénz a betéttel csökken, az elköltéssel nem változik tovább', () => {
    const members = [{ id: 'a' }, { id: 'b' }]
    const base = { incomes: [{ member_id: 'a', amount_cents: 300000 }, { member_id: 'b', amount_cents: 300000 }] }
    const afterDeposit = summarize(members, { ...base, vacationFund: fund, vacationMoves: [move('a', 'deposit', 100000)] })
    expect(afterDeposit.pot).toBe(500000)
    expect(afterDeposit.vacationTotal).toBe(150000)
    const afterSpent = summarize(members, {
      ...base,
      vacationFund: fund,
      vacationMoves: [move('a', 'deposit', 100000), move('b', 'spent', 120000)],
    })
    expect(afterSpent.pot).toBe(500000)
    expect(afterSpent.vacationTotal).toBe(30000)
  })

  it('kilépett tag betétje a keretben marad, de a közös pénzbe nem számít', () => {
    const members = [{ id: 'a' }]
    const s = summarize(members, {
      incomes: [{ member_id: 'a', amount_cents: 100000 }],
      vacationFund: { starting_cents: 0 },
      vacationMoves: [move('gone', 'deposit', 70000)],
    })
    expect(s.pot).toBe(100000)
    expect(s.vacationTotal).toBe(70000)
  })

  it('a cél százaléka 0 és 100 közé esik, cél nélkül null', () => {
    expect(goalPercent(fund, 200000)).toBe(50)
    expect(goalPercent(fund, 900000)).toBe(100)
    expect(goalPercent(fund, -5)).toBe(0)
    expect(goalPercent({ goal_cents: null }, 100)).toBeNull()
  })
})
