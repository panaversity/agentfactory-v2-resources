insert into workers values ('brightline-ap', 'Brightline AP worker', 'brightline', 'ap-rc-3', '33.1');

insert into releases (id, worker_id, model, prompt_hash, tools)
values ('33.1', 'brightline-ap', 'claude-haiku-5-5', 'sha256:demo',
        '["lookup_invoice","match_po","request_approval","post_invoice"]');
