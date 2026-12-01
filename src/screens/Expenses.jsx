import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import {
  amountInput,
  canWriteFor,
  formatMoney,
  inMonth,
  monthStart,
  shiftMonth,
  todayISO,
  toCents,
} from '../lib/calc.js'

function ExpenseForm({ expense, categories, members, me, household, defaultCategory, categoryName, onDone, onCancel }) {
  const { t } = useTranslation()
  const writable = members.filter((m) => canWriteFor(household, me, m.id))
  const [title, setTitle] = useState(expense?.title || '')
  const [categoryId, setCategoryId] = useState(expense?.category_id || defaultCategory || categories[0]?.id || '')
  const [paidBy, setPaidBy] = useState(expense?.paid_by || writable.find((m) => m.id === me.id)?.id || writable[0]?.id || '')
  const [amount, setAmount] = useState(expense ? amountInput(expense.amount_cents) : '')
  const [date, setDate] = useState(expense?.spent_on || todayISO())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const cents = toCents(amount)
    if (Number.isNaN(cents) || cents <= 0) {
      setError(t('money.invalidAmount'))
      return
    }
    setBusy(true)
    setError('')
    const payload = {
      category_id: categoryId,
      title: title.trim(),
      amount_cents: cents,
      paid_by: paidBy,
      spent_on: date,
    }
    const { error: err } = expense
      ? await supabase.from('expenses').update(payload).eq('id', expense.id)
      : await supabase.from('expenses').insert({ ...payload, household_id: household.id })
    setBusy(false)
    if (err) setError(t('errors.generic'))
    else onDone(categoryId)
  }

  async function remove() {
    if (!window.confirm(t('money.confirmDelete'))) return
    const { error: err } = await supabase.from('expenses').delete().eq('id', expense.id)
    if (err) setError(t('errors.generic'))
    else onDone(null)
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>{expense ? t('expenses.edit') : t('expenses.newExpense')}</h2>
      <label htmlFor="title">{t('expenses.name')}</label>
      <input id="title" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="cat">{t('expenses.category')}</label>
      <select id="cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {categoryName(c)}
          </option>
        ))}
      </select>
      <label htmlFor="payer">{t('expenses.paidBy')}</label>
      <select id="payer" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
        {writable.map((m) => (
          <option key={m.id} value={m.id}>
            {m.display_name}
          </option>
        ))}
      </select>
      <label htmlFor="amt">{t('expenses.amount')}</label>
      <input id="amt" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      <label htmlFor="date">{t('expenses.date')}</label>
      <input id="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn sm" type="submit" disabled={busy}>
          {t('money.save')}
        </button>
        <button className="btn sm ghost" type="button" onClick={onCancel}>
          {t('money.cancel')}
        </button>
        {expense && (
          <button className="btn sm ghost" type="button" onClick={remove}>
            {t('money.delete')}
          </button>
        )}
      </div>
    </form>
  )
}

export default function Expenses({ household, members, me, data, reload }) {
  const { t, i18n } = useTranslation()
  const [month, setMonth] = useState(monthStart())
  const [openCategory, setOpenCategory] = useState(null)
  const [form, setForm] = useState(null) // null | { expense?: ... }
  const [newCategory, setNewCategory] = useState(null)
  const [error, setError] = useState('')
  const modules = household.modules || {}
  const money = (cents) => formatMoney(cents, household.currency, i18n.language)

  const categories = data.categories.filter(
    (c) => !c.archived && (c.preset_key ? modules[c.preset_key] !== false : true),
  )
  const categoryName = (c) => (c.preset_key ? t(`categories.${c.preset_key}`) : c.name)
  const monthExpenses = data.expenses.filter((e) => inMonth(e.spent_on, month))
  const totalOf = (categoryId) =>
    monthExpenses.filter((e) => e.category_id === categoryId).reduce((sum, e) => sum + e.amount_cents, 0)
  const memberName = (id) => members.find((m) => m.id === id)?.display_name || '?'
  const monthLabel = new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(
    new Date(month.slice(0, 4), Number(month.slice(5, 7)) - 1, 1),
  )

  const current = categories.find((c) => c.id === openCategory)
  const listed = current ? monthExpenses.filter((e) => e.category_id === current.id) : []

  async function addCategory(e) {
    e.preventDefault()
    const { error: err } = await supabase
      .from('categories')
      .insert({ household_id: household.id, name: newCategory.trim() })
    if (err) {
      setError(t('errors.generic'))
      return
    }
    setError('')
    setNewCategory(null)
    reload()
  }

  function done(categoryId) {
    setForm(null)
    if (categoryId && openCategory) setOpenCategory(categoryId)
    reload()
  }

  return (
    <main className="page">
      <h1>{current ? categoryName(current) : t('nav.expenses')}</h1>

      <div className="monthnav">
        <button className="iconbtn" type="button" aria-label="‹" onClick={() => setMonth(shiftMonth(month, -1))}>
          ‹
        </button>
        <strong>{monthLabel}</strong>
        <button className="iconbtn" type="button" aria-label="›" onClick={() => setMonth(shiftMonth(month, 1))}>
          ›
        </button>
      </div>

      {form && (
        <ExpenseForm
          expense={form.expense}
          categories={categories}
          members={members}
          me={me}
          household={household}
          defaultCategory={current?.id}
          categoryName={categoryName}
          onDone={done}
          onCancel={() => setForm(null)}
        />
      )}

      {!current && (
        <section className="card">
          {categories.map((c) => (
            <button key={c.id} className="item" type="button" onClick={() => setOpenCategory(c.id)}>
              <span>{categoryName(c)}</span>
              <span className="amount">{money(totalOf(c.id))}</span>
            </button>
          ))}
          {newCategory === null ? (
            <button className="btn sm ghost" type="button" onClick={() => setNewCategory('')}>
              {t('expenses.newCategory')}
            </button>
          ) : (
            <form onSubmit={addCategory}>
              <label htmlFor="catname">{t('expenses.categoryName')}</label>
              <input
                id="catname"
                required
                maxLength={40}
                autoFocus
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <div className="row">
                <button className="btn sm" type="submit">
                  {t('money.save')}
                </button>
                <button className="btn sm ghost" type="button" onClick={() => setNewCategory(null)}>
                  {t('money.cancel')}
                </button>
              </div>
            </form>
          )}
          {error && <p className="error">{error}</p>}
        </section>
      )}

      {current && (
        <section className="card">
          <button className="link" type="button" onClick={() => setOpenCategory(null)}>
            {t('expenses.back')}
          </button>
          {listed.length === 0 && <p className="muted">{t('expenses.empty')}</p>}
          {listed.map((e) => (
            <button
              key={e.id}
              className="item"
              type="button"
              onClick={() => canWriteFor(household, me, e.paid_by) && setForm({ expense: e })}
            >
              <span>
                {e.title}
                <span className="muted small">
                  {' '}
                  · {memberName(e.paid_by)} · {e.spent_on}
                </span>
              </span>
              <span className="amount">{money(e.amount_cents)}</span>
            </button>
          ))}
        </section>
      )}

      {!form && categories.length > 0 && (
        <button className="btn fab" type="button" onClick={() => setForm({})}>
          + {t('expenses.newExpense')}
        </button>
      )}
    </main>
  )
}
