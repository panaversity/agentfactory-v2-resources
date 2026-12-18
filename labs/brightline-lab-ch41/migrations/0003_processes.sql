-- Lab 34: delegated processes, the events that change them, web events, and publications.
create table processes (
  process_id    text primary key,         -- 'recon-acme-2026-11'
  client        text not null,
  month         text not null,
  worker_id     text not null,
  definition    text not null,            -- 'reconcile@34.1'
  inputs_hash   text,
  conversation  text,                     -- the conversation that started it
  authorized_by text,
  instance_id   text,
  status        text not null,            -- started, waiting_review, published, rejected, escalated, stopped
  report_hash   text,
  cost_usd      text,
  finished_at   timestamptz
);

create table process_events (
  event_id   text primary key,            -- 'recon-acme-2026-11:started'
  process_id text not null,
  kind       text not null,
  body       jsonb not null,
  at         timestamptz default current_timestamp
);

create table web_events (
  event_id     text primary key,          -- from the accounting system
  status       text not null,             -- seen, routed, held
  conversation text,
  body         jsonb not null,
  attempts     integer not null
);

create table publications (
  key         text primary key,           -- 'recon-acme-2026-11:publish'
  process_id  text not null,
  report_hash text not null,
  at          timestamptz default current_timestamp
);

create table used_review_tokens (
  token_id text primary key
);

-- How many times each step's code really ran (not counting saved results). For the tests and the audit.
create table step_runs (
  key text primary key,                   -- 'recon-acme-2026-11:match by rule'
  n   integer not null
);
