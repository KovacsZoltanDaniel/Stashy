import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import AmountForm from '../components/AmountForm.jsx'
import {
  canWriteFor,
  formatMoney,
  inMonth,
  monthStart,
  netDeposits,
  planOwnSpending,
  summarize,
  todayISO,
  toCents,
} from '../lib/calc.js'

function OwnSpendingForm({ household, members, me, summary, money, onDone }) {
  const { t } = useTranslation()
  const writable = members.filter((m) => canWriteFor(household, me, m.id))
  const [who, setWho] = useState(writable.find((m) => m.id === me.id)?.id || writable[0]?.id || '')
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cents = toCents(amount)
  const valid = !Number.isNaN(cents) && cents > 0
  const plan = valid ? planOwnSpending(cents, summary.perMember[who] ?? 0, summary.perMemberPiggy[who] ?? 0) : null

  async function submit(e) {
    e.preventDefault()
    if (!valid) {
      setError(t('money.invalidAmount'))
      return
    }
    if (!plan.ok) {
      setError(t('piggy.notEnoughAll'))
      return
    }
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('own_spendings').insert({
      household_id: household.id,
      member_id: who,
      title: title.trim(),
      amount_cents: cents,
      from_current_cents: plan.fromCurrent,
      from_piggy_cents: plan.fromPiggy,
      spent_on: date,
    })
    setBusy(false)
    if (err) setError(t('errors.generic'))
    else {
      setTitle('')
      setAmount('')
      onDone()
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="ow">{t('piggy.ownWho')}</label>
      <select id="ow" value={who} onChange={(e) => setWho(e.target.value)}>
        {writable.map((m) => (
          <option key={m.id} value={m.id}>
            {m.display_name}
          </option>
        ))}
      </select>
      <label htmlFor="ot">{t('piggy.ownName')}</label>
      <input id="ot" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="oa">{t('expenses.amount')}</label>
      <input id="oa" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      <label htmlFor="od">{t('expenses.date')}</label>
      <input id="od" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      {plan && plan.ok && (
        <p className="muted small">
          {t('piggy.fromCurrent', { amount: money(plan.fromCurrent) })}
          {plan.fromPiggy > 0 && (
            <>
              <br />
              <strong>{t('piggy.fromPiggy', { amount: money(plan.fromPiggy) })}</strong>
            </>
          )}
        </p>
      )}
      {plan && !plan.ok && <p className="error">{t('piggy.notEnoughAll')}</p>}
      {error && <p className="error">{error}</p>}
      <button className="btn sm" type="submit" disabled={busy}>
        {t('piggy.add')}
      </button>
    </form>
  )
}

export default function Piggy({ household, members, me, data, reload }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(me.id)
  const [action, setAction] = useState(null) // { memberId, kind }
  const [error, setError] = useState('')
  const month = monthStart()
  const summary = summarize(members, data)
  const money = (cents) => formatMoney(cents, household.currency, i18n.language)

  async function saveMove(memberId, kind, cents) {
    const { error: err } = await supabase.from('piggy_moves').insert({
      household_id: household.id,
      member_id: memberId,
      kind,
      amount_cents: cents,
      moved_on: todayISO(),
    })
    finish(err)
  }

  async function remove(table, id) {
    if (!window.confirm(t('money.confirmDelete'))) return
    const { error: err } = await supabase.from(table).delete().eq('id', id)
    finish(err)
  }

  function finish(err) {
    if (err) {
      setError(t('errors.generic'))
      return
    }
    setError('')
    setAction(null)
    reload()
  }

  const memberName = (id) => members.find((m) => m.id === id)?.display_name || '?'

  return (
    <main className="page">
      <h1>{t('nav.piggy')}</h1>

      <section className="card">
        <div className="muted">{t('piggy.together')}</div>
        <div className="big">{money(summary.piggyTotal)}</div>
      </section>

      {members.map((m) => {
        const isOpen = open === m.id
        const piggy = summary.perMemberPiggy[m.id] ?? 0
        const cash = summary.perMember[m.id] ?? 0
        const pay = data.incomes
          .filter((r) => r.member_id === m.id && inMonth(r.month, month))
          .reduce((total, r) => total + r.amount_cents, 0)
        const setAside = netDeposits(
          data.piggyMoves.filter((r) => r.member_id === m.id && inMonth(r.moved_on, month)),
        )
        const percent = pay > 0 ? Math.max(0, Math.min(100, Math.round((setAside / pay) * 100))) : 0
        const moves = data.piggyMoves.filter((r) => r.member_id === m.id).slice(0, 5)
        const writable = canWriteFor(household, me, m.id)

        return (
          <section className="card" key={m.id}>
            <button className="item head" type="button" onClick={() => setOpen(isOpen ? null : m.id)}>
              <span className="chip-lite">
                <span className="dot sm" style={{ background: m.color }} />
                {m.display_name}
              </span>
              <span className="amount">{money(piggy)}</span>
            </button>

            {isOpen && (
              <div className="block">
                {writable &&
                  (action?.memberId === m.id ? (
                    <AmountForm
                      label={action.kind === 'deposit' ? t('piggy.depositAmount') : t('piggy.withdrawAmount')}
                      validate={(cents) => {
                        if (action.kind === 'deposit' && cents > Math.max(cash, 0)) {
                          return t('piggy.notEnoughCash', { amount: money(cash) })
                        }
                        if (action.kind === 'withdraw' && cents > Math.max(piggy, 0)) {
                          return t('piggy.notEnoughPiggy', { amount: money(piggy) })
                        }
                        return ''
                      }}
                      onSubmit={(cents) => saveMove(m.id, action.kind, cents)}
                      onCancel={() => setAction(null)}
                    />
                  ) : (
                    <div className="row">
                      <button
                        className="btn sm"
                        type="button"
                        onClick={() => setAction({ memberId: m.id, kind: 'deposit' })}
                      >
                        {t('piggy.deposit')}
                      </button>
                      <button
                        className="btn sm ghost"
                        type="button"
                        onClick={() => setAction({ memberId: m.id, kind: 'withdraw' })}
                      >
                        {t('piggy.withdraw')}
                      </button>
                    </div>
                  ))}

                <h2 style={{ marginTop: 16 }}>{t('piggy.thisMonth')}</h2>
                <div className="line small">
                  <span className="muted">{t('piggy.salary')}</span>
                  <span className="amount">{money(pay)}</span>
                </div>
                <div className="line small">
                  <span className="muted">{t('piggy.setAside')}</span>
                  <span className="amount">{money(setAside)}</span>
                </div>
                <div className="line small">
                  <span className="muted">{t('piggy.nowWithMe')}</span>
                  <span className="amount">{money(cash)}</span>
                </div>
                {pay > 0 && (
                  <>
                    <div className="bar" aria-hidden="true">
                      <div className="bar-fill" style={{ width: `${percent}%` }} />
                    </div>
                    <div className="muted small">{t('piggy.percentSet', { percent })}</div>
                  </>
                )}

                {moves.length > 0 && <h2 style={{ marginTop: 16 }}>{t('piggy.lastMoves')}</h2>}
                {moves.map((r) => (
                  <div className="line small" key={r.id}>
                    <span>
                      {r.kind === 'deposit' ? '+' : '−'}
                      {money(r.amount_cents)}
                      <span className="muted"> · {r.moved_on}</span>
                    </span>
                    {writable && (
                      <button
                        className="iconbtn"
                        type="button"
                        aria-label={t('money.delete')}
                        onClick={() => remove('piggy_moves', r.id)}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      })}

      <section className="card">
        <h2>{t('piggy.ownTitle')}</h2>
        <p className="muted small">{t('piggy.ownHint')}</p>
        <OwnSpendingForm
          household={household}
          members={members}
          me={me}
          summary={summary}
          money={money}
          onDone={reload}
        />
        {data.ownSpendings.slice(0, 5).map((r) => (
          <div className="line small" key={r.id}>
            <span>
              {r.title}
              <span className="muted">
                {' '}
                · {memberName(r.member_id)} · {r.spent_on}
              </span>
            </span>
            <span className="amount">{money(r.amount_cents)}</span>
            {canWriteFor(household, me, r.member_id) && (
              <button
                className="iconbtn"
                type="button"
                aria-label={t('money.delete')}
                onClick={() => remove('own_spendings', r.id)}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </section>
      {error && <p className="error">{error}</p>}
    </main>
  )
}
