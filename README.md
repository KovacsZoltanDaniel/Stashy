# Stashy

Közös pénzbeosztás telefonra. React (JavaScript) + Supabase, ingyenesen hosztolható PWA.

Ez az 1. fázis alapja: bejelentkezés, háztartás létrehozása, csatlakozás meghívó kóddal, profil, téma és nyelv (magyar, román, angol). A fizetések, kiadások, persely és nyaralás a következő lépésekben jönnek.

## Egyszeri beállítás

### 1. Node.js
Telepítsd a Node.js LTS verzióját: https://nodejs.org (a telepítő mindent beállít). Ellenőrzés a parancssorban: `node -v`.

### 2. Supabase projekt
1. Lépj be a https://supabase.com oldalon, és hozz létre egy új projektet (a neve lehet `stashy`, a régiót válaszd Európában).
2. A projekt irányítópultján: **SQL Editor** → **New query** → másold be a `supabase/migrations/0001_init.sql` teljes tartalmát → **Run**. Utána ugyanígy a `0002_money.sql`, a `0003_piggy.sql`, majd a `0004_vacation.sql` tartalmát is, ebben a sorrendben. Nem szabad hibát jelezni.
3. Fejlesztés közben kapcsold ki az e-mail megerősítést: **Authentication** → **Sign In / Providers** → **Email** → kapcsold ki a "Confirm email" opciót. Éles indítás előtt érdemes visszakapcsolni.
4. A **Project Settings** → **API** (vagy **Data API**) oldalon másold ki a **Project URL**-t és a **publikus (anon / publishable) kulcsot**. A titkos (service_role) kulcsot soha ne használd az appban.

### 3. Kulcsok beírása
Másold a `.env.example` fájlt `.env` néven, és írd bele a két értéket:

```
VITE_SUPABASE_URL=https://...supabase.co
VITE_SUPABASE_ANON_KEY=...
```

A `.env` fájlt ne oszd meg és ne töltsd fel sehova.

## Futtatás a saját gépeden

```
npm install
npm run dev
```

Nyisd meg a kiírt címet (általában http://localhost:5173). Telefonon is kipróbálhatod, ha a telefon ugyanazon a wifin van, és a gép IP-címével nyitod meg a 5173-as portot (`npm run dev -- --host`).

A számolási szabályok automatikus tesztjei: `npm test`.

## Mi van benne

- `supabase/migrations/0001_init.sql`: táblák (háztartás, tag, meghívó), hozzáférési szabályok (RLS) és a háztartás létrehozását, meghívást, csatlakozást végző függvények. A szabályok az adatbázisban vannak, így mindenki csak a saját háztartását látja.
- `src/`: az app képernyői, szövegek (`i18n.js`), téma (`theme.css`).

## Következő lépések

Fizetés beírása és Főoldal, Kiadások, Persely, Nyaralás, értesítések. Éles feltöltés előtt a hostingot (Cloudflare Pages, Vercel vagy Netlify) is beállítjuk.
