-- Lab 35, Task 7: one OpenAI model. Use the exact model name and price from OpenAI's price list.
insert into model_registry (id, provider, route, region, price_in, price_out, context_limit, scores, data_classes, status)
values ('openai-small', 'OpenAI', 'openai-us', 'us', '0.05', '0.40', 400000, '{"extract":1.0,"judge":0.875,"exception":0.5}', '["public","business"]', 'active');
