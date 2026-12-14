-- Lab 38 ships this file. The tables behind the lab's stand-ins: a supplier portal and a sandbox.
-- They play Metro Flour's website and Cloudflare's Sandbox in tests. Your own tables go in 0009 and later.
create table if not exists standin_portal_account (org_id text primary key, iban text not null);
create table if not exists standin_portal_remittances (id bigserial primary key, org_id text not null, file text not null, uploaded_by text not null, uploaded_at timestamptz default current_timestamp);
create table if not exists standin_sandbox_files (name text not null, path text not null, content text not null, primary key (name, path));
create table if not exists standin_sandbox_saves (name text primary key, files jsonb not null, saved_at timestamptz default current_timestamp);
insert into standin_portal_account (org_id, iban) values ('lahore-foods', 'PK36 MEZN 0001 2345 6789 0100');
