-- Lab 38: Lahore Foods' supplier-payment duty, as Farah Malik, its finance lead, gave it, and the worker's own identity.
insert into duties (org_id, id, owner, status, body) values ('lahore-foods', 'supplier-payments', 'farah@lahorefoods.example', 'active',
 '{"id":"supplier-payments","orgId":"lahore-foods","owner":"farah@lahorefoods.example","scope":["supplier bills","the approved payment run","the bank balance","payroll"],"sources":["ap_mail","bank_feed","payment_run","calendar"],"schedule":"30 7 * * 1-5","events":["supplier_email","bank_transaction"],"quietHours":{"from":"20:00","to":"07:00"},"needsApproval":["pay","change_run","send"],"targetLevel":3,"status":"active"}');
insert into addresses (address, org_id, duty_id) values
 ('ap-worker@lahore-foods.brightline.example', 'lahore-foods', 'supplier-payments'),
 ('LF-OPERATING-0042', 'lahore-foods', 'supplier-payments'),
 ('lahore-foods/supplier-payments', 'lahore-foods', 'supplier-payments'),
 ('ap-worker@acme.brightline.example', 'acme', 'supplier-payments');
insert into principals (org_id, id, role, answerable_to, email) values
 ('lahore-foods', 'worker:lahore-foods:ap', 'ap-worker', 'farah@lahorefoods.example', 'ap-worker@lahore-foods.brightline.example'),
 ('acme', 'worker:acme:ap', 'ap-worker', 'ana@acme.example', 'ap-worker@acme.brightline.example');
insert into limits (org_id, per_task, per_duty_day, per_company_month) values ('lahore-foods', 50, 200, 4000), ('acme', 50, 200, 4000);
insert into browser_settings (org_id, allowed_domains) values ('lahore-foods', '["portal.metroflour.example"]');
insert into users (id, tenant_id, role) values ('farah@lahorefoods.example', 'lahore-foods', 'finance-lead');
