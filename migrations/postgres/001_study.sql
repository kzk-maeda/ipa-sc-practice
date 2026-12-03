CREATE TABLE study_sessions (
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  form_id TEXT NOT NULL,
  corpus_version TEXT NOT NULL,
  started_at TEXT NOT NULL
);

CREATE INDEX study_sessions_user_started ON study_sessions(user_id, started_at DESC);

CREATE TABLE attempts (
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  session_id TEXT NOT NULL REFERENCES study_sessions(id),
  position INTEGER NOT NULL CHECK (position > 0),
  item_id TEXT NOT NULL,
  item_group TEXT NOT NULL,
  category TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('ア', 'イ', 'ウ', 'エ')),
  confidence TEXT CHECK (confidence IN ('sure', 'unsure')),
  correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
  client_attempt_id TEXT NOT NULL,
  answered_at TEXT NOT NULL,
  PRIMARY KEY (session_id, position),
  UNIQUE (session_id, client_attempt_id)
);

CREATE INDEX attempts_answered ON attempts(answered_at DESC, session_id);

CREATE TABLE review_marks (
  user_id TEXT NOT NULL,
  item_group TEXT NOT NULL,
  PRIMARY KEY (user_id, item_group)
);

ALTER TABLE study_sessions ADD COLUMN initial_attempt_id TEXT;

CREATE TABLE ai_requests (
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  payload_hash TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'complete', 'failed')),
  started_at BIGINT NOT NULL,
  lease_until BIGINT NOT NULL,
  day TEXT NOT NULL,
  month TEXT NOT NULL,
  reserved_micros BIGINT NOT NULL CHECK (reserved_micros >= 0),
  charged_micros BIGINT CHECK (charged_micros >= 0),
  input_tokens INTEGER CHECK (input_tokens >= 0),
  output_tokens INTEGER CHECK (output_tokens >= 0),
  finished_at BIGINT,
  question TEXT,
  answer TEXT,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX ai_requests_by_user_day ON ai_requests(user_id, day);
CREATE INDEX ai_requests_by_user_state ON ai_requests(user_id, state, lease_until);
CREATE INDEX ai_requests_by_month ON ai_requests(month);
CREATE INDEX ai_requests_by_thread ON ai_requests(user_id, session_id, position, finished_at DESC)
  WHERE question IS NOT NULL;
