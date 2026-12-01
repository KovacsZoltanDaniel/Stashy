const KNOWN = ['invalid_code', 'household_full', 'already_member']

// A Supabase függvényeink hibakódot dobnak az üzenetben; ezt fordítjuk le a felhasználó nyelvére.
export function errorKey(error) {
  const message = error?.message || ''
  const hit = KNOWN.find((code) => message.includes(code))
  return hit ? `errors.${hit}` : 'errors.generic'
}

// A bejelentkezési hibák szövegéből választ fordítási kulcsot.
export function authErrorKey(error) {
  const message = (error?.message || '').toLowerCase()
  if (message.includes('invalid login')) return 'auth.invalidLogin'
  if (message.includes('already registered')) return 'auth.alreadyRegistered'
  if (message.includes('password') && (message.includes('at least') || message.includes('weak'))) {
    return 'auth.weakPassword'
  }
  if (message.includes('rate limit')) return 'auth.rateLimit'
  return 'auth.failed'
}
