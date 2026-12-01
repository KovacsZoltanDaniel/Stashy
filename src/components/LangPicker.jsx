import { useTranslation } from 'react-i18next'
import { changeLanguage } from '../i18n.js'

const LANGS = [
  { code: 'hu', label: 'Magyar' },
  { code: 'ro', label: 'Română' },
  { code: 'en', label: 'English' },
]

export default function LangPicker() {
  const { i18n } = useTranslation()
  return (
    <div className="seg" role="group">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          className={i18n.language === l.code ? 'on' : ''}
          onClick={() => changeLanguage(l.code)}
        >
          {l.label}
        </button>
      ))}
    </div>
  )
}
