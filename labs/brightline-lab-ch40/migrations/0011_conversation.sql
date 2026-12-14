-- Lab 39's starting folder: the task remembers the provider's conversation, so a re-plan sends only what changed.
alter table tasks add column conversation text;
