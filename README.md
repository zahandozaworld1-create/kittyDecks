# KittyDecks

A free, unofficial fan site for Future Card Buddyfight: open packs at real pull rates, collect cards, build decks and play online.
Live at https://kittydecks.vercel.app. Not affiliated with or endorsed by Bushiroad.

## Run it

```bash
npm install
npm run dev
```

Without the settings below the site still runs, with collections and decks saved in the browser only.

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (safe in the browser) |
| `SUPABASE_SECRET_KEY` | Supabase secret key, server only: used by `/api/open` and `/api/starter` |

`vercel env pull .env.local` fetches the first two for a linked project.

## Layout

- `scripts/build-cards.mjs`, `scripts/build-starters.mjs`: fetch card facts (no text or images) from the Buddyfight Wiki into `src/data/`.
- `src/lib/packs.ts`: the pull-rate engine, one profile per kind of set.
- `src/lib/deck.ts`, `src/lib/game.ts`: deck rules and the online table's state.
- `src/app/api/`: server routes that open boxes and grant starters for signed-in players.
- `supabase/*.sql`: the database schema and row-level security, applied in order.

## Checks

```bash
npm test
```

```bash
npx eslint src scripts tests
```

```bash
npm run build
```

Pushing to `main` deploys to Vercel.
