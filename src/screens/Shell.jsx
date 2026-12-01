import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../supabase.js'
import useHouseholdData from '../lib/useHouseholdData.js'
import Home from './Home.jsx'
import Expenses from './Expenses.jsx'
import Piggy from './Piggy.jsx'
import Settings from './Settings.jsx'

const ICONS = {
  home: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  expenses: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  vacation: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
    </>
  ),
  piggy: <path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M17 14h.01" />,
  settings: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </>
  ),
}

const TABS = ['home', 'expenses', 'vacation', 'piggy', 'settings']

function Icon({ name }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}

function Placeholder({ title }) {
  const { t } = useTranslation()
  return (
    <main className="page">
      <h1>{title}</h1>
      <p className="muted">{t('home.comingSoon')}</p>
    </main>
  )
}

export default function Shell({ membership, onChanged }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState('home')
  const [members, setMembers] = useState([])
  const household = membership.household
  const { data, loading, reload } = useHouseholdData(household.id)

  const loadMembers = useCallback(async () => {
    const { data: rows } = await supabase
      .from('members')
      .select('*')
      .eq('household_id', household.id)
      .eq('active', true)
      .order('joined_at')
    setMembers(rows || [])
  }, [household.id])

  useEffect(() => {
    loadMembers()
  }, [loadMembers])

  function refresh() {
    loadMembers()
    onChanged()
  }

  const ready = !loading && members.length > 0

  return (
    <>
      {tab === 'home' && ready && (
        <Home household={household} members={members} me={membership} data={data} reload={reload} />
      )}
      {tab === 'expenses' && ready && (
        <Expenses household={household} members={members} me={membership} data={data} reload={reload} />
      )}
      {tab === 'piggy' && ready && (
        <Piggy household={household} members={members} me={membership} data={data} reload={reload} />
      )}
      {tab === 'settings' && (
        <Settings household={household} members={members} me={membership} onChanged={refresh} />
      )}
      {tab === 'vacation' && <Placeholder title={t('nav.vacation')} />}
      {!ready && (tab === 'home' || tab === 'expenses' || tab === 'piggy') && (
        <main className="page">
          <p className="muted">{t('loading')}</p>
        </main>
      )}
      <nav className="nav">
        <div className="nav-inner">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              className={tab === name ? 'on' : ''}
              onClick={() => setTab(name)}
              aria-current={tab === name ? 'page' : undefined}
            >
              <span className="ico">
                <Icon name={name} />
              </span>
              {t(`nav.${name}`)}
            </button>
          ))}
        </div>
      </nav>
    </>
  )
}
