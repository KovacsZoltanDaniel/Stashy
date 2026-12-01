// Minden pénzösszeget egész számként, centben (fillérben) kezelünk, hogy ne legyen kerekítési hiba.

// "1234,5" vagy "1234.50" -> 123450. Érvénytelen szövegre NaN.
export function toCents(input) {
  const text = String(input ?? '').trim().replace(/\s/g, '')
  const match = text.match(/^(-?)(\d+)(?:[.,](\d{1,2}))?$/)
  if (!match) return NaN
  const cents = Number(match[2]) * 100 + Number((match[3] || '').padEnd(2, '0') || 0)
  return match[1] ? -cents : cents
}

// 123450 -> "1234.5" (beviteli mezőbe)
export function amountInput(cents) {
  return String(cents / 100)
}

export function formatMoney(cents, currency, language) {
  const whole = cents % 100 === 0
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

const pad = (n) => String(n).padStart(2, '0')

export function todayISO(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// A hónap első napja, "2026-11-01" alakban.
export function monthStart(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-01`
}

export function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number)
  return monthStart(new Date(year, mon - 1 + delta, 1))
}

export function inMonth(dateText, month) {
  return String(dateText).slice(0, 7) === month.slice(0, 7)
}

const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0)

// A perselybe tett pénz: betétek mínusz kivételek.
export function netDeposits(moves = []) {
  return moves.reduce(
    (total, move) => total + (move.kind === 'deposit' ? move.amount_cents : -move.amount_cents),
    0,
  )
}

// A nyaralási keret egyenlege: kezdőösszeg + betétek - visszavételek - elköltött pénz.
export function vacationBalance(fund, moves = []) {
  const by = (kind) => sum(moves.filter((m) => m.kind === kind), 'amount_cents')
  return (fund?.starting_cents ?? 0) + by('deposit') - by('return') - by('spent')
}

// Egy tag nettó betétje a nyaralási keretbe (betét - visszavétel; az elköltés nem a tagé).
export function vacationNet(moves = []) {
  return moves.reduce((total, m) => {
    if (m.kind === 'deposit') return total + m.amount_cents
    if (m.kind === 'return') return total - m.amount_cents
    return total
  }, 0)
}

// Cél teljesítése százalékban (0-100), cél nélkül null.
export function goalPercent(fund, balance) {
  if (!fund?.goal_cents) return null
  return Math.max(0, Math.min(100, Math.floor((balance / fund.goal_cents) * 100)))
}

// "Most nálam": a beírt fizetések + az egyenleg-javítások - az általa fizetett közös kiadások
// - a perselybe és a nyaralási keretbe tett pénz + a visszavett pénz - a saját költések nálad lévő pénzből fizetett része.
// A hónapok között az összeg automatikusan átvihető, mert az egész időszakot összeadjuk.
export function memberBalance(
  memberId,
  { incomes = [], expenses = [], corrections = [], piggyMoves = [], ownSpendings = [], vacationMoves = [] } = {},
) {
  const mine = (rows, key) => rows.filter((r) => r[key] === memberId)
  return (
    sum(mine(incomes, 'member_id'), 'amount_cents') +
    sum(mine(corrections, 'member_id'), 'delta_cents') -
    sum(mine(expenses, 'paid_by'), 'amount_cents') -
    netDeposits(mine(piggyMoves, 'member_id')) -
    vacationNet(mine(vacationMoves, 'member_id')) -
    sum(mine(ownSpendings, 'member_id'), 'from_current_cents')
  )
}

// A tag perselye: betétek - kivételek - a saját költések perselyből fizetett része.
export function piggyBalance(memberId, { piggyMoves = [], ownSpendings = [] } = {}) {
  return (
    netDeposits(piggyMoves.filter((r) => r.member_id === memberId)) -
    sum(
      ownSpendings.filter((r) => r.member_id === memberId),
      'from_piggy_cents',
    )
  )
}

// Saját költés bontása: először a nálad lévő pénzből, ha az nem elég, a perselyből.
export function planOwnSpending(amountCents, cashCents, piggyCents) {
  const fromCurrent = Math.min(amountCents, Math.max(cashCents, 0))
  const fromPiggy = amountCents - fromCurrent
  return { fromCurrent, fromPiggy, ok: fromPiggy <= Math.max(piggyCents, 0) }
}

// A háztartás összesítése az aktív tagokra. A szabad közös pénz a tagonkénti "most nálam" összegek összege.
export function summarize(members, data = {}) {
  const ids = new Set(members.map((m) => m.id))
  const incomes = (data.incomes || []).filter((r) => ids.has(r.member_id))
  const expenses = (data.expenses || []).filter((r) => ids.has(r.paid_by))
  const corrections = (data.corrections || []).filter((r) => ids.has(r.member_id))
  const piggyMoves = (data.piggyMoves || []).filter((r) => ids.has(r.member_id))
  const ownSpendings = (data.ownSpendings || []).filter((r) => ids.has(r.member_id))
  const vacationMoves = (data.vacationMoves || []).filter((r) => ids.has(r.member_id))
  const scoped = { incomes, expenses, corrections, piggyMoves, ownSpendings, vacationMoves }

  const perMember = Object.fromEntries(members.map((m) => [m.id, memberBalance(m.id, scoped)]))
  const perMemberPiggy = Object.fromEntries(members.map((m) => [m.id, piggyBalance(m.id, scoped)]))
  const pot = Object.values(perMember).reduce((total, value) => total + value, 0)
  const piggyTotal = Object.values(perMemberPiggy).reduce((total, value) => total + value, 0)

  return {
    perMember,
    perMemberPiggy,
    pot,
    piggyTotal,
    incomesTotal: sum(incomes, 'amount_cents'),
    expensesTotal: sum(expenses, 'amount_cents'),
    correctionsTotal: sum(corrections, 'delta_cents'),
    netDepositsTotal: netDeposits(piggyMoves),
    ownFromCurrentTotal: sum(ownSpendings, 'from_current_cents'),
    // A keret egyenlege az összes mozgásból jön (kilépett tag betétje is a keretben marad).
    vacationTotal: vacationBalance(data.vacationFund, data.vacationMoves || []),
    vacationNetTotal: vacationNet(vacationMoves),
  }
}

// Ennyivel kell javítani, hogy a "most nálam" a valós összeg legyen.
export function correctionDelta(actualCents, currentCents) {
  return actualCents - currentCents
}

// Ki írhat egy tag nevében (az adatbázis szabályával egyező logika, csak a gombok megjelenítéséhez).
export function canWriteFor(household, me, memberId) {
  return me.role === 'creator' || household.usage_mode !== 'friends' || memberId === me.id
}
