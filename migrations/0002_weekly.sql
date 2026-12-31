-- Weekly Elections. Who has voted (weekly_voters) and what was voted (weekly_tallies) are kept apart, with
-- nothing linking them; a choice is a keyed hash, so the database alone doesn't say which candidate it is.
create table if not exists weekly_candidates (
  week text not null,
  id text not null,
  party text not null,
  party_name text not null,
  party_short text not null,
  color text not null,
  name text not null,
  pronoun text not null default 'their',
  home text not null,
  bio text not null default '',
  policies text not null default '',
  pic text,
  mate_name text,
  mate_home text,
  mate_pic text,
  symbol text,
  owner text,
  removed boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (week, id)
);
-- one announcement a device a week
create unique index if not exists weekly_candidates_owner on weekly_candidates (week, owner) where owner is not null;
create table if not exists weekly_voters (
  week text not null,
  race text not null,
  device text not null,
  primary key (week, race, device)
);
create table if not exists weekly_ips (
  week text not null,
  race text not null,
  ip text not null,
  n integer not null,
  primary key (week, race, ip)
);
create table if not exists weekly_tallies (
  week text not null,
  race text not null,
  place text not null,
  choice text not null,
  n integer not null,
  primary key (week, race, place, choice)
);
create table if not exists weekly_polls (
  week text not null,
  race text not null,
  slot integer not null,
  body text not null,
  primary key (week, race, slot)
);
create table if not exists weekly_reports (
  week text not null,
  id text not null,
  device text not null,
  primary key (week, id, device)
);
