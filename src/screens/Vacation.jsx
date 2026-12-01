import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import {
  amountInput,
  canWriteFor,
  formatMoney,
  goalPercent,
  summarize,
  todayISO,
  toCents,
  vacationNet,
} from '../lib/calc.js'

// Üres vagy hiányzó szövegre null, különben cent. Érvénytelenre NaN.
function optionalCents(text) {
  return String(text).trim() === '' ? null : toCents(text)
}

function FundForm({ initial, onSubmit, onCancel }) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(initial?.title || '')
  const [goal, setGoal] = useState(initial?.goal_cents ? amountInput(initial.goal_cents) : '')
  const [starting, setStarting] = useState(initial?.starting_cents ? amountInput(initial.starting_cents) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const goalCents = optionalCents(goal)
    const startCents = optionalCents(starting) ?? 0
    if (Number.isNaN(goalCents) || (goalCents !== null && goalCents <= 0) || Number.isNaN(startCents) || startCents < 0) {
      setError(t('money.invalidAmount'))
      return
    }
    setError('')
    setBusy(true)
    const ok = await onSubmit({ title: title.trim(), goal_cents: goalCents, starting_cents: startCents })
    setBusy(false)
    if (!ok) setError(t('errors.generic'))
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="vt">{t('vacation.name')}</label>
      <input id="vt" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="vg">{t('vacation.goal')}</label>
      <input id="vg" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
      <label htmlFor="vs">{t('vacation.starting')}</label>
      <input id="vs" inputMode="decimal" value={starting} onChange={(e) => setStarting(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn sm" type="submit" disabled={busy}>
          {t('money.save')}
        </button>
        {onCancel && (
          <button className="btn sm ghost" type="button" onClick={onCancel}>
            {t('money.cancel')}
          </button>
        )}
      </div>
    </form>
  )
}

function MoveForm({ kind, household, members, me, summary, fundBalance, money, onSave, onCancel }) {
  const { t } = useTranslation()
  const writable = members.filter((m) => canWriteFor(household, me, m.id))
  const [who, setWho] = useState(writable.find((m) => m.id === me.id)?.id || writable[0]?.id || '')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const needsMember = kind !== 'spent'

  async function submit(e) {
    e.preventDefault()
    const cents = toCents(amount)
    if (Number.isNaN(cents) || cents <= 0) {
      setError(t('money.invalidAmount'))
      return
    }
    if (kind === 'deposit' && cents > Math.max(summary.perMember[who] ?? 0, 0)) {
      setError(t('piggy.notEnoughCash', { amount: money(summary.perMember[who] ?? 0) }))
      return
    }
    if (kind !== 'deposit' && cents > Math.max(fundBalance, 0)) {
      setError(t('vacation.notEnoughFund', { amount: money(fundBalance) }))
      return
    }
    setError('')
    setBusy(true)
    await onSave(kind === 'spent' ? me.id : who, kind, cents)
    setBusy(false)
  }

  return (
    <form onSubmit={submit}>
      {needsMember && (
        <>
          <label htmlFor="vw">{kind === 'deposit' ? t('vacation.depositWho') : t('vacation.returnTo')}</label>
          <select id="vw" value={who} onChange={(e) => setWho(e.target.value)}>
            {writable.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </>
      )}
      <label htmlFor="va">{t(`vacation.amount_${kind}`)}</label>
      <input
        id="va"
        inputMode="decimal"
        autoFocus
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn sm" type="submit" disabled={busy}>
          {t('money.save')}
        </button>
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {t('money.cancel')}
        </button>
      </div>
    </form>
  )
}

export default function Vacation({ household, members, me, data, reload }) {
  const { t, i18n } = useTranslation()
  const [action, setAction] = useState(null) // 'edit' | 'deposit' | 'spent' | 'return'
  const [error, setError] = useState('')
  const summary = summarize(members, data)
  const money = (cents) => formatMoney(cents, household.currency, i18n.language)
  const fund = data.vacationFund
  const balance = summary.vacationTotal
  const canManage = me.role === 'creator' || household.usage_mode !== 'friends'
  const memberName = (id) => members.find((m) => m.id === id)?.display_name || '?'

  async function createFund(values) {
    const { error: err } = await supabase
      .from('vacation_funds')
      .insert({ household_id: household.id, ...values })
    return finish(err)
  }

  async function updateFund(values) {
    const { error: err } = await supabase.from('vacation_funds').update(values).eq('id', fund.id)
    return finish(err)
  }

  async function saveMove(memberId, kind, cents) {
    const { error: err } = await supabase.from('vacation_moves').insert({
      household_id: household.id,
      member_id: memberId,
      kind,
      amount_cents: cents,
      moved_on: todayISO(),
    })
    finish(err)
  }

  async function removeMove(move) {
    // Betét törlése csak akkor lehet, ha a keretben marad elég pénz.
    if (move.kind === 'deposit' && balance - move.amount_cents < 0) {
      setError(t('vacation.cantDelete'))
      return
    }
    if (!window.confirm(t('money.confirmDelete'))) return
    const { error: err } = await supabase.from('vacation_moves').delete().eq('id', move.id)
    finish(err)
  }

  function finish(err) {
    if (err) {
      setError(t('errors.generic'))
      return false
    }
    setError('')
    setAction(null)
    reload()
    return true
  }

  if (!fund) {
    return (
      <main className="page">
        <h1>{t('nav.vacation')}</h1>
        <section className="card">
          <h2>{t('vacation.createTitle')}</h2>
          <p className="muted small">{t('vacation.intro')}</p>
          {canManage ? (
            <FundForm onSubmit={createFund} />
          ) : (
            <p className="muted">{t('vacation.onlyCreator')}</p>
          )}
        </section>
      </main>
    )
  }

  const percent = goalPercent(fund, balance)
  const reached = fund.goal_cents && balance >= fund.goal_cents
  const contributors = members
    .map((m) => ({
      member: m,
      net: vacationNet(data.vacationMoves.filter((r) => r.member_id === m.id)),
    }))
    .filter((c) => c.net !== 0)
  const moves = data.vacationMoves.slice(0, 8)
  const anyWritable = members.some((m) => canWriteFor(household, me, m.id))

  return (
    <main className="page">
      <h1>{fund.title || t('nav.vacation')}</h1>

      <section className="card">
        <div className="muted">{t('vacation.balance')}</div>
        <div className="big">{money(balance)}</div>
        {fund.goal_cents && (
          <>
            <div className="bar" aria-hidden="true">
              <div className="bar-fill" style={{ width: `${percent}%` }} />
            </div>
            <div className="line small muted">
              <span>{t('vacation.goalOf', { amount: money(fund.goal_cents) })}</span>
              <span>{t('vacation.percent', { percent })}</span>
            </div>
            <p className={reached ? '' : 'muted small'}>
              {reached
                ? t('vacation.reached')
                : t('vacation.missing', { amount: money(fund.goal_cents - balance) })}
            </p>
          </>
        )}
      </section>

      {anyWritable && (
        <section className="card">
          {action && action !== 'edit' ? (
            <MoveForm
              kind={action}
              household={household}
              members={members}
              me={me}
              summary={summary}
              fundBalance={balance}
              money={money}
              onSave={saveMove}
              onCancel={() => setAction(null)}
            />
          ) : (
            <div className="row">
              <button className="btn sm" type="button" onClick={() => setAction('deposit')}>
                {t('vacation.deposit')}
              </button>
              <button className="btn sm ghost" type="button" onClick={() => setAction('spent')}>
                {t('vacation.spent')}
              </button>
              <button className="btn sm ghost" type="button" onClick={() => setAction('return')}>
                {t('vacation.return')}
              </button>
            </div>
          )}
        </section>
      )}

      {(contributors.length > 0 || fund.starting_cents > 0) && (
        <section className="card">
          <h2>{t('vacation.contributions')}</h2>
          {fund.starting_cents > 0 && (
            <div className="line small">
              <span className="muted">{t('vacation.startingLine')}</span>
              <span className="amount">{money(fund.starting_cents)}</span>
            </div>
          )}
          {contributors.map(({ member, net }) => (
            <div className="line small" key={member.id}>
              <span className="chip-lite">
                <span className="dot sm" style={{ background: member.color }} />
                {member.display_name}
              </span>
              <span className="amount">{money(net)}</span>
            </div>
          ))}
        </section>
      )}

      {moves.length > 0 && (
        <section className="card">
          <h2>{t('piggy.lastMoves')}</h2>
          {moves.map((r) => (
            <div className="line small" key={r.id}>
              <span>
                {t(`vacation.kind_${r.kind}`)} {money(r.amount_cents)}
                <span className="muted">
                  {' '}
                  · {memberName(r.member_id)} · {r.moved_on}
                </span>
              </span>
              {canWriteFor(household, me, r.member_id) && (
                <button
                  className="iconbtn"
                  type="button"
                  aria-label={t('money.delete')}
                  onClick={() => removeMove(r)}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {canManage && (
        <section className="card">
          {action === 'edit' ? (
            <FundForm initial={fund} onSubmit={updateFund} onCancel={() => setAction(null)} />
          ) : (
            <button className="btn sm ghost" type="button" onClick={() => setAction('edit')}>
              {t('vacation.edit')}
            </button>
          )}
        </section>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  )
}
