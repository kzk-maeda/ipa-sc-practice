CREATE TABLE mock_exams (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  form_id TEXT NOT NULL,
  corpus_version TEXT NOT NULL,
  started_at BIGINT NOT NULL,
  submitted_at BIGINT,
  revision INTEGER NOT NULL DEFAULT 0,
  sheet TEXT NOT NULL
);
CREATE INDEX mock_exams_history ON mock_exams (user_id, form_id, corpus_version, started_at DESC);
