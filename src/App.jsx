import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { configured, supabase } from './supabase.js'
import LangPicker from './components/LangPicker.jsx'
import Auth from './screens/Auth.jsx'
import Onboarding from './screens/Onboarding.jsx'
import Shell from './screens/Shell.jsx'

function Message({ title, body }) {
  return (
    <main className="center">
      <h1>{title}</h1>
      {body && <p className="muted">{body}</p>}
    </main>
  )
}

export default function App() {
  const { t } = useTranslation()
  const [session, setSession] = useState(undefined)
  const [membership, setMembership] = useState(undefined)
  const uid = session?.user?.id

  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const loadMembership = useCallback(async () => {
    if (!uid) {
      setMembership(undefined)
      return
    }
    const { data, error } = await supabase
      .from('members')
      .select('*, household:households(*)')
      .eq('user_id', uid)
      .eq('active', true)
      .order('joined_at')
      .limit(1)
    setMembership(error ? null : data[0] || null)
  }, [uid])

  useEffect(() => {
    loadMembership()
  }, [loadMembership])

  if (!configured) {
    return (
      <main className="center">
        <h1>{t('setup.title')}</h1>
        <p className="muted">{t('setup.body')}</p>
        <LangPicker />
      </main>
    )
  }
  if (session === undefined) return <Message title={t('loading')} />
  if (!session) return <Auth />
  if (membership === undefined) return <Message title={t('loading')} />
  if (membership === null) return <Onboarding onDone={loadMembership} />
  return <Shell membership={membership} onChanged={loadMembership} />
}
