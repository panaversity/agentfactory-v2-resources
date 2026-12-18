-- Lab 38: the ambient worker's record. Every commitment lives here, never only in a conversation (38.5).
create table if not exists duties (org_id text not null, id text not null, owner text not null, status text not null, body jsonb not null, primary key (org_id, id));
create table if not exists duty_changes (id bigserial primary key, org_id text not null, duty_id text not null, status text not null, changed_by text not null, at timestamptz default current_timestamp);
-- Where an event comes from decides the company: a mail address, a bank account, a schedule. Never the event's text.
create table if not exists addresses (address text primary key, org_id text not null, duty_id text not null);
-- An event key is 'processing' until its effects are saved, then 'done'. A key left 'processing' by a crash is resumed by a later delivery.
create table if not exists event_keys (key text primary key, org_id text not null, event_id text not null, status text not null default 'processing', claimed_at text not null, at timestamptz default current_timestamp);
create table if not exists bank_lines (id text not null, org_id text not null, at text not null, kind text not null, amount integer not null, primary key (org_id, id));
create table if not exists tasks (id text primary key, org_id text not null, duty_id text not null, invoice text not null, revision integer not null, status text not null, fingerprint text not null, opened_at text not null);
create table if not exists revisions (task_id text not null, revision integer not null, facts jsonb not null, options jsonb not null, draft jsonb not null, cost integer not null, primary key (task_id, revision));
create table if not exists actions (key text primary key, org_id text not null, draft jsonb not null);
create table if not exists inbox (id bigserial primary key, org_id text not null, task_id text not null, title text not null, body text, action_key text);
create table if not exists duty_notifications (key text primary key, org_id text not null, task_id text not null, revision integer not null, kind text not null, at text not null, event_id text not null);
create table if not exists principals (org_id text primary key, id text not null, role text not null, answerable_to text not null, email text not null);
-- Limits and spend are in cents of model and service spend.
create table if not exists limits (org_id text primary key, per_task integer not null, per_duty_day integer not null, per_company_month integer not null);
create table if not exists spend (id bigserial primary key, org_id text not null, duty_id text not null, task_id text not null, day text not null, cents integer not null);
create table if not exists activity (id bigserial primary key, org_id text not null, worker text not null, duty_id text, task_id text, revision integer, kind text not null, detail jsonb, approval text, cost integer not null default 0, at timestamptz default current_timestamp);
create table if not exists revision_approvals (task_id text not null, revision integer not null, hash text not null, approved_by text not null, primary key (task_id, revision));
create table if not exists outbox (key text primary key, org_id text not null, task_id text not null, revision integer not null, to_addr text not null, from_addr text not null, body text not null);
create table if not exists browser_settings (org_id text primary key, allowed_domains jsonb not null);
-- Task 10: proactive discovery. A follow-up is found once; a proposed duty waits for its owner.
create table if not exists discovered (key text primary key, org_id text not null, at timestamptz default current_timestamp);
create table if not exists duty_proposals (org_id text not null, duty_id text not null, kind_key text not null, plain_words text not null, evidence jsonb not null, status text not null, suppress_until text, primary key (org_id, duty_id));
