-- Lab 36, Task 7: one OpenAI model, for the reflect activity only. Use the exact model name and price from OpenAI's price list.
-- On probation: the router never chooses it by itself. Dreaming uses it only when a run names it.
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status)
values ('openai-small', 'OpenAI', 'openai-us', 'us', '0.05', '0.40', 400000, '{"extract":0,"judge":0,"exception":0,"reflect":0.9}', '["public","business"]', 'probation');
