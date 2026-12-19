-- The picture a deck shows for each card: card number → a Buddyfight Wiki image link (chosen in the deck builder).
alter table public.decks add column if not exists art jsonb not null default '{}'::jsonb;
alter table public.decks drop constraint if exists decks_art_limits;
alter table public.decks add constraint decks_art_limits check (jsonb_typeof(art) = 'object' and pg_column_size(art) < 32000);
