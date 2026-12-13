-- The webhook receiver's record (Task 17, 23.15): every event id already handled, so a repeat is skipped.
CREATE TABLE webhook_events (
  event_id    TEXT NOT NULL PRIMARY KEY,
  type        TEXT NOT NULL,
  received_at TEXT NOT NULL
);
-- Staging only: the most recent delivery's raw body and headers, for Task 17's replay. It holds no secret,
-- and the task empties it at its end.
CREATE TABLE webhook_debug (
  id          INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
  body        TEXT NOT NULL,
  headers     TEXT NOT NULL,
  received_at TEXT NOT NULL
);
