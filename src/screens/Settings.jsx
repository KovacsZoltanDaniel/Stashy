import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import { errorKey } from '../lib/errors.js'
import { getTheme, setTheme } from '../lib/prefs.js'
import LangPicker from '../components/LangPicker.jsx'

const COLORS = ['#B0DFF3', '#F2A9A0', '#F5D98B', '#B8E0B0', '#D3B8F0', '#F4B6D2']

export default function Settings({ household, members, me, onChanged }) {
  const { t } = useTranslation()
  const [name, setName] = useState(me.display_name)
  const [color, setColor] = useState(me.color)
  const [theme, setThemeState] = useState(getTheme())
  const [saved, setSaved] = useState(false)
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const isCreator = me.role === 'creator'

  async function saveProfile(e) {
    e.preventDefault()
    setError('')
    const { error: err } = await supabase
      .from('members')
      .update({ display_name: name.trim(), color })
      .eq('id', me.id)
    if (err) {
      setError(t('errors.generic'))
      return
    }
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    onChanged()
  }

  function chooseTheme(next) {
    setTheme(next)
    setThemeState(next)
  }

  async function newInvite() {
    setError('')
    setCopied(false)
    const { data, error: err } = await supabase.rpc('create_invite', { p_household: household.id })
    if (err) setError(t(errorKey(err)))
    else setCode(data)
  }

  async function copyLink() {
    const link = `${window.location.origin}/?join=${code}`
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError(t('errors.generic'))
    }
  }

  return (
    <main className="page">
      <h1>{t('nav.settings')}</h1>

      <section className="card">
        <h2>{t('settings.profile')}</h2>
        <form onSubmit={saveProfile}>
          <label htmlFor="name">{t('settings.name')}</label>
          <input id="name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <label>{t('settings.color')}</label>
          <div className="row">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch ${color === c ? 'on' : ''}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
          <button className="btn" type="submit">
            {saved ? t('settings.saved') : t('settings.save')}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>{t('language')}</h2>
        <LangPicker />
        <label>{t('settings.theme')}</label>
        <div className="seg">
          <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => chooseTheme('light')}>
            {t('settings.light')}
          </button>
          <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => chooseTheme('dark')}>
            {t('settings.dark')}
          </button>
        </div>
      </section>

      <section className="card">
        <h2>{t('settings.members')}</h2>
        <div className="row">
          {members.map((m) => (
            <span className="chip" key={m.id}>
              <span className="dot" style={{ background: m.color }} />
              {m.display_name}
            </span>
          ))}
        </div>
        {isCreator && (
          <>
            <button className="btn ghost" type="button" onClick={newInvite}>
              {t('settings.newCode')}
            </button>
            {code && (
              <>
                <p className="code">{code}</p>
                <button className="btn ghost" type="button" onClick={copyLink}>
                  {copied ? t('settings.copied') : t('settings.copyLink')}
                </button>
              </>
            )}
          </>
        )}
        {error && <p className="error">{error}</p>}
      </section>

      <button className="btn ghost" type="button" onClick={() => supabase.auth.signOut()}>
        {t('settings.signOut')}
      </button>
    </main>
  )
}
