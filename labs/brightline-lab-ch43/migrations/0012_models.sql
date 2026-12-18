-- Lab 39: the model port's record (39.2, 39.4, 39.5). The port is the only code that reads or writes these tables.
create table if not exists port_catalog (model text primary key, provider text not null, price_in text not null, price_out text not null, price_read_on text not null,
  context_limit integer not null, structured_output integer not null, tool_calls integer not null);
create table if not exists port_qualifications (org_id text not null, duty_id text not null, model text not null, qualified integer not null,
  pass_rate text not null, pass_k text not null, reason text, primary key (org_id, duty_id, model));
create table if not exists port_routes (org_id text not null, duty_id text not null, primary_model text not null, fallback_model text, set_by text not null, primary key (org_id, duty_id));
create table if not exists port_route_changes (id bigserial primary key, org_id text not null, duty_id text not null, primary_model text not null, fallback_model text, set_by text not null, at timestamptz default current_timestamp);
create table if not exists port_policies (org_id text primary key, prohibited jsonb not null, set_by text not null);
-- One row per request, written BEFORE the request leaves. No key, no prompt text: who, what, where, how big, what it cost.
create table if not exists model_requests (id bigserial primary key, org_id text not null, duty_id text, task_id text, provider text not null, model text not null,
  step text not null, bytes integer not null, cost text, outcome text not null, at timestamptz default current_timestamp);
