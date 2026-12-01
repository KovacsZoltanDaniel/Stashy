import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import { errorKey } from '../lib/errors.js'

const inviteFromUrl = () => new URLSearchParams(window.location.search).get('join') || ''

export default function Onboarding({ onDone }) {
  const { t } = useTranslation()
  const [mode, setMode] = useState(inviteFromUrl() ? 'join' : 'choose')
  const [displayName, setDisplayName] = useState('')
  const [householdName, setHouseholdName] = useState('')
  const [currency, setCurrency] = useState('RON')
  const [usage, setUsage] = useState('couple')
  const [pot, setPot] = useState('shared')
  const [code, setCode] = useState(inviteFromUrl())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('create_household', {
      p_name: householdName.trim(),
      p_currency: currency,
      p_usage_mode: usage,
      p_pot_mode: pot,
      p_display_name: displayName.trim(),
    })
    setBusy(false)
    if (err) setError(t(errorKey(err)))
    else onDone()
  }

  async function join(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('join_household', {
      p_code: code,
      p_display_name: displayName.trim(),
    })
    setBusy(false)
    if (err) setError(t(errorKey(err)))
    else {
      window.history.replaceState({}, '', window.location.pathname)
      onDone()
    }
  }

  if (mode === 'choose') {
    return (
      <main className="center">
        <h1>{t('onboarding.title')}</h1>
        <button className="btn" type="button" onClick={() => setMode('create')}>
          {t('onboarding.createNew')}
        </button>
        <button className="btn ghost" type="button" onClick={() => setMode('join')}>
          {t('onboarding.joinWithCode')}
        </button>
        <button className="link" type="button" onClick={() => supabase.auth.signOut()}>
          {t('settings.signOut')}
        </button>
      </main>
    )
  }

  const Seg = ({ value, onChange, options }) => (
    <div className="seg">
      {options.map(([val, label]) => (
        <button
          key={val}
          type="button"
          className={value === val ? 'on' : ''}
          onClick={() => onChange(val)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <main className="center">
      <h1>{mode === 'create' ? t('onboarding.createNew') : t('onboarding.joinWithCode')}</h1>
      <form onSubmit={mode === 'create' ? create : join}>
        {mode === 'join' && (
          <>
            <label htmlFor="code">{t('onboarding.code')}</label>
            <input
              id="code"
              required
              maxLength={6}
              autoCapitalize="characters"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </>
        )}
        <label htmlFor="dn">{t('onboarding.yourName')}</label>
        <input
          id="dn"
          required
          maxLength={40}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        {mode === 'create' && (
          <>
            <label htmlFor="hn">{t('onboarding.householdName')}</label>
            <input
              id="hn"
              required
              maxLength={60}
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
            />
            <label>{t('onboarding.currency')}</label>
            <Seg
              value={currency}
              onChange={setCurrency}
              options={[
                ['RON', 'RON'],
                ['HUF', 'HUF'],
                ['EUR', 'EUR'],
              ]}
            />
            <label>{t('onboarding.usage')}</label>
            <Seg
              value={usage}
              onChange={setUsage}
              options={[
                ['solo', t('onboarding.usageSolo')],
                ['couple', t('onboarding.usageCouple')],
                ['friends', t('onboarding.usageFriends')],
              ]}
            />
            <label>{t('onboarding.pot')}</label>
            <Seg
              value={pot}
              onChange={setPot}
              options={[
                ['shared', t('onboarding.potShared')],
                ['tracking', t('onboarding.potTracking')],
              ]}
            />
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {mode === 'create' ? t('onboarding.create') : t('onboarding.join')}
        </button>
      </form>
      <button className="link" type="button" onClick={() => setMode('choose')}>
        {t('onboarding.back')}
      </button>
    </main>
  )
}
