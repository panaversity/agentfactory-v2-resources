-- Lab 35: the control plane. Every table that holds client data has a tenant_id.
create table tenants (
  id      text primary key,               -- 'acme'
  name    text not null,
  regions jsonb not null                  -- where its business data may be processed: ["us"]
);

create table users (
  id        text primary key,             -- 'sam@acme.example'
  tenant_id text not null references tenants(id),
  role      text not null                 -- 'ap-clerk', 'ap-manager', 'admin'
);

create table contracts (
  id        text primary key,             -- 'ap-rc-3-acme'
  tenant_id text not null references tenants(id),
  body      jsonb not null                -- the role contract, as data
);

create table platform_workers (
  id              text primary key,       -- 'ap-acme'
  tenant_id       text not null references tenants(id),
  role            text not null,          -- 'accounts-payable'
  status          text not null,          -- active, suspended, retired
  current_version integer not null
);

create table worker_versions (
  worker_id   text not null references platform_workers(id),
  version     integer not null,
  contract_id text not null references contracts(id),
  release     text not null,
  created_by  text not null,
  primary key (worker_id, version)
);

create table assignments (
  id             text primary key,        -- 'asg-…'
  tenant_id      text not null references tenants(id),
  worker_id      text not null references platform_workers(id),
  worker_version integer not null,
  idem_key       text not null,           -- the caller's key: the same assignment twice is one
  kind           text not null,           -- 'invoice'
  subject        text not null,           -- 'INV-A2001'
  correlation_id text not null,
  conversation   text not null,
  status         text not null,
  created_at     timestamptz default current_timestamp,
  unique (tenant_id, idem_key)
);

create table usage (
  id             text primary key,
  tenant_id      text not null,
  worker_id      text not null,
  assignment_id  text,
  correlation_id text,
  activity       text not null,           -- 'conversation', 'extract', 'judge', ...
  model          text not null,
  input_tokens   integer not null,
  output_tokens  integer not null,
  cost_usd       text not null,
  at             timestamptz default current_timestamp
);

create table decisions (
  id             text primary key,
  tenant_id      text,
  worker_id      text,
  assignment_id  text,
  correlation_id text,
  action         text not null,           -- 'tool:post_invoice', 'route:control-plane', ...
  result         text not null,           -- 'deny', 'needs_approval'
  reason         text not null,
  at             timestamptz default current_timestamp
);

create table model_registry (
  id            text primary key,         -- the exact model
  provider      text not null,
  route         text not null,            -- the AI Gateway route
  region        text not null,
  price_in      text not null,            -- dollars per million tokens
  price_out     text not null,
  context_limit integer not null,
  scores        jsonb not null,           -- per activity, from the golden set
  data_classes  jsonb not null,
  status        text not null             -- active, probation, withdrawn
);
