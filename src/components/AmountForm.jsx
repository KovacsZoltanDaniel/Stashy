import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toCents } from '../lib/calc.js'

// Egy összeg beírására szolgáló kis űrlap (fizetés, egyenleg-javítás).
export default function AmountForm({
  label,
  initial = '',
  allowZeroOrNegative = false,
  validate,
  onSubmit,
  onCancel,
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const cents = toCents(value)
    if (Number.isNaN(cents) || (!allowZeroOrNegative && cents <= 0)) {
      setError(t('money.invalidAmount'))
      return
    }
    const problem = validate ? validate(cents) : ''
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setBusy(true)
    await onSubmit(cents)
    setBusy(false)
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="amount">{label}</label>
      <input
        id="amount"
        inputMode="decimal"
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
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
