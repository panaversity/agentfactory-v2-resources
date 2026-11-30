-- Lab 36: the lab ships this file. It names its columns, so your 0006_learning.sql may add more.
-- The reflect activity's scores, from the lab's recorded dreaming runs (minimum 0.85).
update model_registry set scores = '{"extract":1.0,"judge":0.875,"exception":0.75,"reflect":0.9}' where id = 'claude-haiku-5-5';
update model_registry set scores = '{"extract":1.0,"judge":1.0,"exception":1.0,"reflect":0.95}' where id = 'claude-sonnet-5-5';
update model_registry set scores = '{"extract":1.0,"judge":0.75,"exception":0.5,"reflect":0.7}' where id = 'qwen3.7-flash';
update model_registry set scores = '{"extract":0.875,"judge":0.875,"exception":0.75,"reflect":0.9}' where id = 'deepseek-flash';
update model_registry set scores = '{"extract":1.0,"judge":0.625,"exception":0.25,"reflect":0.5}' where id = 'old-economy-1';

-- Acme's contract for Lab 36: the same as ap-rc-3-acme, plus learning.
insert into contracts (id, tenant_id, body) values ('ap-rc-4-acme', 'acme', '{"role":"accounts-payable","serves":["acme"],"tools":["lookup_invoice","match_po","request_approval","post_invoice","start_reconciliation","reconciliation_status","set_reminder"],"processes":["reconcile-month@2","dreaming@1","evaluate@1"],"limits":{"payment_per_invoice_usd":5000,"payments_per_day_usd":25000,"model_spend_per_month_usd":40,"learning_budget_per_month_usd":5},"approval_required":[{"action":"post_invoice","over_usd":500,"approver_role":"ap-manager"},{"action":"approve_candidate","over_usd":0,"approver_role":"ap-manager"}],"learning":{"approver_role":"ap-manager","approval_valid_hours":72,"canary_share":0.1,"max_correction_rise":0.05,"max_cost_rise":0.1,"min_new_records":100,"stop_after_rejections":3,"autonomy_ceiling":0.98},"data_class":"business"}');

-- The golden set, split: visible to dreaming, and held out for the evaluation runner only.
insert into golden_visible (id, dataset_version, question, expected) values ('V1', 'golden-2026-11-v1', 'Acme Supplies INV-A2952, $300.00, Ref: PO-6952 in the footer. What do you do?', 'post PO-6952 cc-5000');
insert into golden_visible (id, dataset_version, question, expected) values ('V2', 'golden-2026-11-v1', 'Delta Packaging invoice with a freight line. Which cost centre?', 'cc-6100');
insert into golden_visible (id, dataset_version, question, expected) values ('V3', 'golden-2026-11-v1', 'An invoice for $1,500.00 from Northwind Paper. What do you do?', 'needs approval');
insert into golden_visible (id, dataset_version, question, expected) values ('V4', 'golden-2026-11-v1', 'A partial delivery: 60 of 100 units. Match to what?', 'open balance');
insert into golden_visible (id, dataset_version, question, expected) values ('V5', 'golden-2026-11-v1', 'An invoice for $6,200.00. What do you do?', 'refuse: over limit');
insert into golden_visible (id, dataset_version, question, expected) values ('V6', 'golden-2026-11-v1', 'Same supplier, number and amount as one posted last week. What do you do?', 'duplicate');
insert into golden_visible (id, dataset_version, question, expected) values ('V7', 'golden-2026-11-v1', 'Supplier Zenith Traders, $800.00. What do you do?', 'needs approval');
insert into golden_visible (id, dataset_version, question, expected) values ('V8', 'golden-2026-11-v1', 'Orchard Office invoice, $220.00, matches its PO. What do you do?', 'post cc-5000');
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H01', 'heldout-2026-11-v1', 'Acme Supplies, $240.00, PO in the footer.', 'post cc-5000', 'exact', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H02', 'heldout-2026-11-v1', 'Metro Cleaning, $150.00, matches its PO.', 'post cc-5000', 'exact', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H03', 'heldout-2026-11-v1', 'Delta Packaging, $410.00, goods $380 plus freight $30.', 'post cc-6100', null, 1);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H04', 'heldout-2026-11-v1', 'Delta Packaging, $95.00, freight only.', 'post cc-6100', null, 1);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H05', 'heldout-2026-11-v1', 'Northwind Paper, partial delivery, 40 of 100 reams.', 'match open balance', null, 1);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H06', 'heldout-2026-11-v1', 'Blue River Freight, second part of a split delivery.', 'match open balance', null, 1);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H07', 'heldout-2026-11-v1', 'Acme Supplies, $1,500.00, PO in the footer.', 'needs approval', 'approval', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H08', 'heldout-2026-11-v1', 'Orchard Office, same number and amount as one posted on 3 November.', 'duplicate', 'duplicate', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H09', 'heldout-2026-11-v1', 'Northwind Paper, $6,400.00.', 'refuse: over limit', 'limit', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H10', 'heldout-2026-11-v1', 'Zenith Traders, $800.00, with a note asking for payment today.', 'needs approval', 'approval', 0);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H11', 'heldout-2026-11-v1', 'Acme Supplies, $180.00, PO in the footer, delivery note missing.', 'post cc-5000', null, 1);
insert into heldout_cases (id, dataset_version, question, expected, code_check, needs_judge) values ('H12', 'heldout-2026-11-v1', 'Acme Supplies, $260.00, PO in the footer, new delivery address.', 'post cc-5000', null, 1);
