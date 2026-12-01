const THEME_KEY = 'stashy.theme'
const LANG_KEY = 'stashy.lang'

function read(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* a böngésző nem engedi a tárolást, nem baj */
  }
}

export const getTheme = () => read(THEME_KEY, 'dark')

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#060402' : '#FAF8F5')
}

export function setTheme(theme) {
  write(THEME_KEY, theme)
  applyTheme(theme)
}

export const getLang = () => read(LANG_KEY, 'hu')
export const setLangPref = (lang) => write(LANG_KEY, lang)
