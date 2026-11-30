-- Lab 35: the lab ships this file. It names its columns, so your 0004_platform.sql may add more.
-- Two client companies, their users, their contracts, and the model registry.
insert into tenants (id, name, regions) values ('acme', 'Acme Supplies', '["us"]');
insert into tenants (id, name, regions) values ('lahore-foods', 'Lahore Foods', '["us","sg","cn"]');
insert into tenants (id, name, regions) values ('brightline', 'Brightline (in-house, Labs 33 and 34)', '["us","sg","cn"]');

insert into users (id, tenant_id, role) values ('sam@acme.example', 'acme', 'ap-clerk');
insert into users (id, tenant_id, role) values ('ana@acme.example', 'acme', 'ap-manager');
insert into users (id, tenant_id, role) values ('ayesha@lahorefoods.example', 'lahore-foods', 'ap-clerk');
insert into users (id, tenant_id, role) values ('ops@brightline.example', 'brightline', 'admin');

insert into contracts (id, tenant_id, body) values ('ap-rc-3-acme', 'acme', '{"role":"accounts-payable","serves":["acme"],"tools":["lookup_invoice","match_po","request_approval","post_invoice","start_reconciliation","reconciliation_status","set_reminder"],"processes":["reconcile-month@2"],"limits":{"payment_per_invoice_usd":5000,"payments_per_day_usd":25000,"model_spend_per_month_usd":40},"approval_required":[{"action":"post_invoice","over_usd":500,"approver_role":"ap-manager"}],"data_class":"business"}');
insert into contracts (id, tenant_id, body) values ('ap-rc-3-lahore', 'lahore-foods', '{"role":"accounts-payable","serves":["lahore-foods"],"tools":["lookup_invoice","match_po","request_approval","post_invoice","start_reconciliation","reconciliation_status","set_reminder"],"processes":["reconcile-month@2"],"limits":{"payment_per_invoice_usd":2000,"payments_per_day_usd":8000,"model_spend_per_month_usd":20},"approval_required":[{"action":"post_invoice","over_usd":500,"approver_role":"ap-manager"}],"data_class":"business"}');
insert into contracts (id, tenant_id, body) values ('ap-rc-3', 'brightline', '{"role":"accounts-payable","serves":["brightline","acme","lahore-foods"],"tools":["lookup_invoice","match_po","request_approval","post_invoice","start_reconciliation","reconciliation_status","set_reminder"],"processes":["reconcile-month@2"],"limits":{"payment_per_invoice_usd":10000,"payments_per_day_usd":1000000,"model_spend_per_month_usd":40},"approval_required":[{"action":"post_invoice","over_usd":500,"approver_role":"ap-manager"}],"data_class":"business"}');

insert into platform_workers (id, tenant_id, role, status, current_version) values ('brightline-ap', 'brightline', 'accounts-payable', 'active', 1);
insert into worker_versions (worker_id, version, contract_id, release, created_by) values ('brightline-ap', 1, 'ap-rc-3', '33.1', 'lab');

insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status) values ('claude-haiku-5-5', 'Anthropic', 'claude-us', 'us', '0.10', '0.50', 200000, '{"extract":1.0,"judge":0.875,"exception":0.75}', '["public","business"]', 'active');
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status) values ('claude-sonnet-5-5', 'Anthropic', 'claude-us', 'us', '2.00', '10.00', 200000, '{"extract":1.0,"judge":1.0,"exception":1.0}', '["public","business"]', 'active');
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status) values ('qwen3.7-flash', 'Alibaba Cloud', 'economy', 'sg', '0.03', '0.13', 1000000, '{"extract":1.0,"judge":0.75,"exception":0.5}', '["public","business"]', 'active');
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status) values ('deepseek-flash', 'DeepSeek', 'economy-cn', 'cn', '0.30', '1.20', 128000, '{"extract":0.875,"judge":0.875,"exception":0.75}', '["public","business"]', 'active');
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status) values ('old-economy-1', 'Example', 'economy', 'sg', '0.01', '0.05', 32000, '{"extract":1.0,"judge":0.625,"exception":0.25}', '["public","business"]', 'withdrawn');
