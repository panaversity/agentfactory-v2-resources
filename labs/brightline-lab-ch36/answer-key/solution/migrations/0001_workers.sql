create table workers (
  id              text primary key,       -- 'brightline-ap'
  display_name    text not null,          -- 'Brightline AP worker'
  client_id       text not null,
  role_contract   text not null,          -- version of the written rules, e.g. 'ap-rc-3'
  current_release text not null
);

create table releases (
  id          text primary key,           -- '33.1'
  worker_id   text references workers(id),
  model       text not null,              -- 'claude-haiku-5-5'
  prompt_hash text not null,
  tools       jsonb not null,             -- ["lookup_invoice", ...]
  created_at  timestamptz default current_timestamp
);
