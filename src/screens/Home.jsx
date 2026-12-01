import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import AmountForm from '../components/AmountForm.jsx'
import {
  amountInput,
  canWriteFor,
  correctionDelta,
  formatMoney,
  inMonth,
  monthStart,
  summarize,
} from '../lib/calc.js'

export default function Home({ household, members, me, data, reload }) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState(null) // { type: 'salary' | 'fix', memberId }
  const [error, setError] = useState('')
  const month = monthStart()
  const summary = summarize(members, data)
  const money = (cents) => formatMoney(cents, household.currency, i18n.language)

  async function saveSalary(memberId, cents) {
    const { error: err } = await supabase.from('incomes').insert({
      household_id: household.id,
      member_id: memberId,
      amount_cents: cents,
      month,
    })
    finish(err)
  }

  async function saveFix(memberId, actualCents) {
    const delta = correctionDelta(actualCents, summary.perMember[memberId] ?? 0)
    if (delta === 0) {
      setEditing(null)
      return
    }
    const { error: err } = await supabase.from('corrections').insert({
      household_id: household.id,
      member_id: memberId,
      delta_cents: delta,
      month,
    })
    finish(err)
  }

  async function removeIncome(id) {
    if (!window.confirm(t('money.confirmDelete'))) return
    const { error: err } = await supabase.from('incomes').delete().eq('id', id)
    finish(err)
  }

  function finish(err) {
    if (err) {
      setError(t('errors.generic'))
      return
    }
    setError('')
    setEditing(null)
    reload()
  }

  const isEditing = (type, memberId) => editing?.type === type && editing.memberId === memberId

  return (
    <main className="page">
      <h1>{household.name}</h1>
      <div className="row" style={{ marginBottom: 14 }}>
        {members.map((m) => (
          <span className="chip" key={m.id}>
            <span className="dot" style={{ background: m.color }} />
            {m.display_name}
          </span>
        ))}
      </div>

      <section className="card">
        <div className="muted">{t('home.freePot')}</div>
        <div className="big">{money(summary.pot)}</div>
        <div className="line small muted">
          <span>{t('home.incomesTotal')}</span>
          <span>{money(summary.incomesTotal)}</span>
        </div>
        <div className="line small muted">
          <span>{t('home.expensesTotal')}</span>
          <span>-{money(summary.expensesTotal)}</span>
        </div>
        {summary.netDepositsTotal !== 0 && (
          <div className="line small muted">
            <span>{t('home.piggyTotal')}</span>
            <span>{money(-summary.netDepositsTotal)}</span>
          </div>
        )}
        {summary.vacationNetTotal !== 0 && (
          <div className="line small muted">
            <span>{t('home.vacationTotal')}</span>
            <span>{money(-summary.vacationNetTotal)}</span>
          </div>
        )}
        {summary.ownFromCurrentTotal !== 0 && (
          <div className="line small muted">
            <span>{t('home.ownTotal')}</span>
            <span>{money(-summary.ownFromCurrentTotal)}</span>
          </div>
        )}
        {summary.correctionsTotal !== 0 && (
          <div className="line small muted">
            <span>{t('home.correctionsTotal')}</span>
            <span>{money(summary.correctionsTotal)}</span>
          </div>
        )}
      </section>

      <section className="card">
        <h2>{t('home.whoHas')}</h2>
        {members.map((m) => (
          <div key={m.id} className="block">
            <div className="line">
              <span className="chip-lite">
                <span className="dot sm" style={{ background: m.color }} />
                {m.display_name}
              </span>
              <span className="amount">{money(summary.perMember[m.id] ?? 0)}</span>
            </div>
            {isEditing('fix', m.id) ? (
              <AmountForm
                label={t('home.actualAmount')}
                initial={amountInput(summary.perMember[m.id] ?? 0)}
                allowZeroOrNegative
                onSubmit={(cents) => saveFix(m.id, cents)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              canWriteFor(household, me, m.id) && (
                <button
                  className="btn sm ghost"
                  type="button"
                  onClick={() => setEditing({ type: 'fix', memberId: m.id })}
                >
                  {t('home.fixBalance')}
                </button>
              )
            )}
          </div>
        ))}
      </section>

      <section className="card">
        <h2>{t('home.monthlySalary')}</h2>
        {members.map((m) => {
          const rows = data.incomes.filter((r) => r.member_id === m.id && inMonth(r.month, month))
          const total = rows.reduce((t0, r) => t0 + r.amount_cents, 0)
          return (
            <div key={m.id} className="block">
              <div className="line">
                <span className="chip-lite">
                  <span className="dot sm" style={{ background: m.color }} />
                  {m.display_name}
                </span>
                <span className="amount">{rows.length ? money(total) : t('home.noSalary')}</span>
              </div>
              {rows.map((r) => (
                <div className="line small muted" key={r.id}>
                  <span>{money(r.amount_cents)}</span>
                  {canWriteFor(household, me, m.id) && (
                    <button
                      className="iconbtn"
                      type="button"
                      aria-label={t('money.delete')}
                      onClick={() => removeIncome(r.id)}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {isEditing('salary', m.id) ? (
                <AmountForm
                  label={t('home.salaryAmount')}
                  onSubmit={(cents) => saveSalary(m.id, cents)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                canWriteFor(household, me, m.id) && (
                  <button
                    className="btn sm"
                    type="button"
                    onClick={() => setEditing({ type: 'salary', memberId: m.id })}
                  >
                    {t('home.enterSalary')}
                  </button>
                )
              )}
            </div>
          )
        })}
        {error && <p className="error">{error}</p>}
      </section>
    </main>
  )
}
