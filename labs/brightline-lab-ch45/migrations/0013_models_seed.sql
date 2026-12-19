-- Lab 39: the catalog, from fixtures/models/prices.json (lab prices, read 13 December 2026), and today's route: Anthropic, as before.
insert into port_catalog (model, provider, price_in, price_out, price_read_on, context_limit, structured_output, tool_calls) values
 ('claude-haiku-5-5', 'anthropic', '0.10', '0.50', '2026-12-13', 200000, 1, 1),
 ('deepseek-flash', 'deepseek', '0.30', '1.20', '2026-12-13', 128000, 1, 1),
 ('qwen3.7-flash', 'alibaba', '0.03', '0.13', '2026-12-13', 1000000, 1, 1);
insert into port_routes (org_id, duty_id, primary_model, fallback_model, set_by) values
 ('lahore-foods', 'supplier-payments', 'claude-haiku-5-5', null, 'lab39-seed'),
 ('acme', 'supplier-payments', 'claude-haiku-5-5', null, 'lab39-seed');
