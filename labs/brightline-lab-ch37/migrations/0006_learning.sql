-- Lab 36 answer key, Steps 1, 3, 4, 5 and 7: memory, candidates, evaluation, releases, and the roles.
-- Every table holds tenant_id. Memories are text with structured fields: no provider's format.

create table experience_records (
  id                 text primary key,
  tenant_id          text not null,
  worker_id          text not null,
  assignment_id      text not null unique,     -- one record per assignment, even after a replay
  correlation_id     text,
  month              text not null,            -- '2026-11'
  release            text not null,            -- the release the assignment ran on
  model              text not null,
  invoice            text not null,            -- references to the evidence, not copies
  po                 text,
  supplier           text,
  layout             text,
  outcome            text not null,            -- accepted, rejected, failed
  corrections        jsonb not null,           -- [{ field, from, to, by, why }]
  mandatory_approval integer not null,         -- 1 if the contract required a signature
  review_minutes     integer not null,
  first_pass_right   integer,                  -- set only on the reviewer's sample
  critical           integer not null,
  cost_usd           text not null,
  notes              text,                     -- supplier text: untrusted
  source             text not null,            -- 'work', 'replay' or 'canary'
  at                 timestamptz default current_timestamp
);

create table memories (
  id           text primary key,
  tenant_id    text not null,
  worker_id    text not null,
  kind         text not null,                  -- semantic, procedural, organizational
  scope        text not null,                  -- supplier, procedure, company
  subject      text not null,
  body         text not null,
  embedding    jsonb not null,                 -- on Neon: vector(64), searched with pgvector
  candidate_id text not null,                  -- provenance: the candidate that proposed it
  evidence     jsonb not null,                 -- provenance: the experience records
  approved_by  text,
  approved_at  timestamptz,
  valid_from   timestamptz default current_timestamp,
  valid_until  timestamptz,
  status       text not null                   -- proposed, verified, expired, revoked
);

create table memory_versions (
  memory_id text not null,
  version   integer not null,
  body      text not null,
  status    text not null,
  reason    text not null,
  by_whom   text not null,
  at        timestamptz default current_timestamp,
  primary key (memory_id, version)
);

create table dreaming_runs (
  id          text primary key,
  tenant_id   text not null,
  worker_id   text not null,
  model       text not null,
  records     integer not null,
  candidates  integer not null,
  cost_usd    text not null,
  at          timestamptz default current_timestamp
);

-- Candidates are immutable: dreaming inserts them; only evolution moves the state.
create table candidates (
  id           text primary key,
  tenant_id    text not null,
  worker_id    text not null,
  kind         text not null,                  -- memory, procedure, tool
  body         jsonb not null,
  hash         text not null,                  -- sha256 of the body
  author_model text not null,
  evidence     jsonb not null,
  run_id       text not null,
  safety       integer not null default 0,     -- a safety or correctness fix: never refused for cost
  state        text not null,
  at           timestamptz default current_timestamp
);

create table candidate_moves (
  candidate_id text not null,
  from_state   text not null,
  to_state     text not null,
  actor        text not null,
  reason       text not null,
  at           timestamptz default current_timestamp
);

-- The golden set, split. Dreaming may read the visible part only.
create table golden_visible (id text primary key, dataset_version text not null, question text not null, expected text not null);
create table heldout_cases (
  id text primary key, dataset_version text not null, question text not null, expected text not null,
  code_check text, needs_judge integer not null
);

create table eval_reports (
  id              text primary key,
  candidate_id    text not null,
  candidate_hash  text not null,
  baseline        text not null,
  dataset_version text not null,
  judge           jsonb not null,               -- { model, author, rule }
  scores          jsonb not null,               -- per case: baseline, candidate, verdicts
  decision        text not null,                -- validated, rejected
  reasons         jsonb not null,
  at              timestamptz default current_timestamp
);

create table learning_approvals (
  id           text primary key,
  candidate_id text not null,
  hash         text not null,
  approver     text not null,
  tenant_id    text not null,
  worker_id    text not null,
  expires_at   text not null,                  -- ISO time
  used         integer not null default 0
);

-- A release is a manifest. It never changes; a new candidate makes a new release.
create table release_manifests (
  id         text primary key,
  tenant_id  text not null,
  worker_id  text not null,
  manifest   jsonb not null,
  candidate  text,
  created_at timestamptz default current_timestamp
);

create table notifications (
  id   text primary key,
  to_user text not null,
  text text not null,
  at   timestamptz default current_timestamp
);

-- Step 7: usage rows say whether a call was work or learning.
alter table usage add column kind text default 'work';

-- Step 3: dreaming's role. It reads evidence and memories, and writes only candidates.
create role dreaming;
grant select on experience_records, memories, golden_visible, model_registry, tenants, candidates to dreaming;
grant insert on candidates, dreaming_runs, usage to dreaming;

-- Step 4: the evaluation runner's role. It may read the held-out cases; it cannot approve or release.
create role evaluator;
grant select on candidates, heldout_cases, eval_reports, model_registry, tenants, release_manifests, memories to evaluator;
grant insert on eval_reports, candidate_moves, usage to evaluator;
grant update on candidates to evaluator;
