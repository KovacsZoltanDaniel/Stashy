# Stashy

**Shared money, made simple.**

Stashy is a free, phone-first budgeting app for people who share their finances: couples, friends, siblings or flatmates. Everyone keeps their own salary and their own cash, while the household shares one transparent pot, a shared expense list, piggy banks and a vacation fund. Nobody has to run a spreadsheet, and nobody has to ask "how much do we actually have left?".

It is a Progressive Web App: it installs to the home screen, works like a native app on a phone, and stays in sync live between everyone's devices.

---

## Who it is for

| Mode | Typical use | Who can edit what |
| --- | --- | --- |
| **Solo** | One person tracking their own budget | You |
| **Couple** | Partners with a joint household fund | Any member can enter data for any member |
| **Friends** | Friends, siblings or flatmates (up to 6 people) | Members edit only their own entries; the creator can edit everything |

A household can have **up to 6 members**. Members join with a one-time invite code (valid for 7 days) or an invite link created by the household's creator.

---

## Features

### Shared pot
- The home screen shows the **free shared pot**: everything the household can spend right now.
- A breakdown shows how it is made up: total income, shared expenses, money put into piggy banks and the vacation fund, own spending, and balance corrections.
- **"Who has how much"** shows each member's cash on hand ("most nálam"). If reality and the app drift apart, a balance correction brings them back in line without rewriting history.
- The balance carries over from month to month automatically.

### Salary
- Every member records their monthly salary, and it flows into their cash and the shared pot.
- Entries can be removed if they were typed wrongly.

### Shared expenses
- Add expenses with an amount, category, date and the member who paid. Edit or delete them at any time.
- Month-by-month navigation with totals per category and a detail list for each category.
- Built-in categories (Food, Car, Bills) plus custom categories you create yourself.
- An expense reduces the cash of the member who paid it, and with it the shared pot.

### Piggy banks
- Every member has a personal piggy bank. **Deposit** moves money from your cash into it; **withdraw** moves it back.
- Deposits are validated against what you actually have on hand, withdrawals against what is in the piggy bank.
- A monthly summary shows salary, the amount set aside, cash on hand, and the percentage of salary saved.

### Own spending
- Record purchases paid from your own money rather than the shared pot.
- The amount is taken from your cash first. Only if that is not enough, the remainder comes out of your piggy bank. The form previews the split before you save and refuses the spend if the total is not covered.

### Vacation fund
- A shared fund for a trip, with an optional name, an optional goal amount and an optional starting amount.
- **Deposit** moves a member's cash into the fund. **We spent it** removes money from the fund for good. **Back to the shared pot** returns money to a chosen member's cash.
- A progress bar and a "goal reached" message appear when a goal is set; a contributions list shows who put in how much.

### Everywhere
- **Live sync**: changes made on one phone appear on the others without reloading.
- **Three languages**: Hungarian, Romanian and English, switchable at any time.
- **Light and dark themes.**
- **Currencies**: RON, HUF and EUR, chosen per household.
- **Installable PWA** with a service worker and web manifest.

---

## How the money works

Stashy follows a few strict rules so the numbers can always be trusted:

1. **Integer cents only.** All amounts are stored and calculated as whole numbers of cents. There are no floating-point rounding errors.
2. **Balances are computed, never stored.** A member's cash, a piggy bank, the vacation fund and the shared pot are all derived from the underlying records. Deleting or correcting a record is always reflected consistently.
3. **Cash on hand** for a member is:
   salaries + balance corrections − shared expenses they paid − net piggy deposits − net vacation deposits − the part of own spending taken from cash.
4. **The free shared pot** is the sum of all active members' cash on hand.
5. **Piggy bank** balance is deposits − withdrawals − the part of own spending taken from the piggy bank.
6. **Vacation fund** balance is starting amount + deposits − returns − money spent.
7. **Nothing is double-counted.** Moving money into a piggy bank or the vacation fund lowers the shared pot once; spending from the vacation fund does not change the pot again.

The calculation logic lives in a single, dependency-free module and is covered by automated tests.

---

## Tech stack

- **Frontend:** React 18, Vite 5, JavaScript (JSX)
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security, Realtime). There is no custom application server.
- **PWA:** `vite-plugin-pwa` (manifest and service worker)
- **Internationalisation:** i18next and react-i18next
- **Tests:** Vitest

```
Phone / browser (React PWA)
        │  HTTPS, publishable key
        ▼
Supabase ── Auth ── PostgreSQL + Row Level Security ── Realtime
```

The browser talks to Supabase directly. Authorisation is enforced in the database itself through Row Level Security, so the client never has to be trusted.

---

## Data model

| Table | Purpose |
| --- | --- |
| `households` | Name, currency, usage mode, pot mode, enabled modules |
| `members` | A user's membership in a household: display name, colour, role (creator or member), active flag |
| `invites` | Single-use invite codes with a 7-day expiry |
| `categories` | Expense categories (built-in presets and custom) |
| `expenses` | Shared expenses: amount, category, payer, date |
| `incomes` | Monthly salaries per member |
| `corrections` | Balance corrections per member |
| `piggy_moves` | Piggy bank deposits and withdrawals |
| `own_spendings` | Own spending with its split between cash and piggy bank |
| `vacation_funds` | One vacation fund per household: name, goal, starting amount |
| `vacation_moves` | Vacation fund deposits, returns and spending |

The schema is versioned as SQL migrations in [`supabase/migrations`](supabase/migrations):

1. `0001_init.sql`: households, members, invites, roles, and the create/invite/join functions
2. `0002_money.sql`: categories, expenses, incomes, corrections, write-permission rules
3. `0003_piggy.sql`: piggy banks and own spending
4. `0004_vacation.sql`: vacation fund

---

## Security and privacy

- **Row Level Security on every table.** Users can only read data from households they belong to, and can only write what their role and the household's usage mode allow. The same permission rule exists in SQL and, for showing or hiding buttons, in the client.
- **Privileged operations run as database functions** (`create_household`, `create_invite`, `join_household`) with explicit checks: invite validity and expiry, the 6-member limit, and creator-only invite creation.
- **Column-level grants** restrict which fields clients may insert or update.
- **Only the publishable key is used in the browser.** The secret/service-role key is never shipped to the client.
- Environment configuration is kept out of version control.
- The only personal data stored is what a user enters (display name, email for sign-in, and their household's financial entries).

---

## Project structure

```
src/
  App.jsx               Session handling and routing between auth, onboarding and the app
  i18n.js               Hungarian, Romanian and English translations
  supabase.js           Supabase client
  theme.css             Light and dark themes
  lib/
    calc.js             All money calculations and permission helpers
    useHouseholdData.js Data loading and live synchronisation
    prefs.js, errors.js Preferences and error mapping
    *.test.js           Unit tests for the calculation logic
  screens/
    Auth.jsx            Sign up and sign in
    Onboarding.jsx      Create or join a household
    Shell.jsx           Navigation and tab layout
    Home.jsx            Shared pot, balances, salaries
    Expenses.jsx        Shared expenses and categories
    Piggy.jsx           Piggy banks and own spending
    Vacation.jsx        Vacation fund
    Settings.jsx        Profile, language, theme, members, invitations
supabase/migrations/    Versioned database schema
```

---

## Status

Stashy is under active development.

**Working today:** accounts, households and invitations, roles and usage modes, salaries, shared expenses with categories, balance corrections, piggy banks, own spending, the vacation fund, live sync, three languages, light and dark themes, and an installable PWA.

**Planned:**
- Yearly overview chart on the home screen (monthly spending, with drill-down per month)
- Push notifications (payday reminder, vacation goal reached)
- Data export (CSV)
- Visual design pass
- Public hosting
- Privacy notice and account deletion
- Native-speaker review of the Romanian translation

---

## License

All rights reserved. This project is currently private.
