-- Uploaded pictures (candidates, symbols, the broadcast) keyed so a share link can fetch them.
create table if not exists picture_packs (
  id text primary key,
  body text not null,
  created_at timestamptz not null default now()
);
