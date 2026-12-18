-- Lab 40, Task 9: a run on the second runtime that waits for approval. The runtime's own saved state lives here, in our
-- record, so the wait survives a restart and costs nothing while it waits. approved_by is written once the evidence passes,
-- approved_hash is the one action that approval covers (saved with the nonce, in one transaction), and memo holds the post key, so a resume after a crash posts once and never needs the evidence again.
create table if not exists runtime_runs (id text primary key, tenant_id text not null, worker_id text not null, runtime text not null,
  invoice text, state text not null, status text not null, approved_by text, approved_hash text, memo text not null default '{}',
  updated_at timestamp default current_timestamp);
