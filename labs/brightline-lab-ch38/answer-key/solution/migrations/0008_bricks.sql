-- Lab 38, Task 1: the rule that lived only in Lahore Foods' prompt ("never post an invoice over $1,500")
-- becomes part of a new role contract version. ap-rc-3-lahore stays as it was: approved contracts are never edited.
insert into contracts (id, tenant_id, body) values ('ap-rc-5-lahore', 'lahore-foods', '{"role":"accounts-payable","serves":["lahore-foods"],"tools":["lookup_invoice","match_po","request_approval","post_invoice","start_reconciliation","reconciliation_status","set_reminder"],"processes":["reconcile-month@2"],"limits":{"payment_per_invoice_usd":1500,"payments_per_day_usd":8000,"model_spend_per_month_usd":20},"approval_required":[{"action":"post_invoice","over_usd":500,"approver_role":"ap-manager"}],"data_class":"business"}');

-- Lab 38, Task 7: each handoff the collections worker received, by its id, so a second delivery changes nothing.
create table if not exists handoffs (id text primary key, tenant_id text not null, kind text not null, subject text not null,
  status text not null, received_at timestamp default current_timestamp);

-- Lab 38, Task 6: each approval's nonce, once used, so the same evidence never approves twice.
create table if not exists used_nonces (nonce text primary key, approver text not null, used_at timestamp default current_timestamp);

-- Lab 38, Task 8: the pay switch per company (off unless a person approved turning it on) and every payment, by its idempotency key.
-- An invoice is paid once. day_seq numbers a company's payments in a day, so two at the same moment cannot both take the next number.
create table if not exists pay_switch (tenant_id text primary key, state text not null, set_by text not null, set_at timestamp default current_timestamp);
create table if not exists payments (key text primary key, tenant_id text not null, invoice text not null, payee text not null,
  amount_cents integer not null, day text not null, day_seq integer not null, status text not null, mandate_id text not null,
  unique (tenant_id, invoice), unique (tenant_id, day, day_seq));
