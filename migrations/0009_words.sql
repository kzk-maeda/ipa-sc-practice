-- A receipt serializes registrations. A repeated POST cannot recreate deleted
-- cards, add a second source, or take ownership of a generation in progress.
CREATE TABLE word_registrations (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE word_cards (
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  concept TEXT NOT NULL,
  term TEXT NOT NULL,
  sense TEXT NOT NULL,
  full_name TEXT NOT NULL,
  category TEXT NOT NULL,
  importance INTEGER NOT NULL CHECK (importance BETWEEN 0 AND 3),
  reason TEXT NOT NULL,
  definition TEXT NOT NULL,
  tip TEXT NOT NULL,
  author TEXT NOT NULL CHECK (author IN ('manual','ai','draft')),
  registration_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  generation_id TEXT,
  generation_until INTEGER,
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1,
  memory TEXT,
  due_at INTEGER,
  last_event TEXT,
  PRIMARY KEY (user_id, id),
  UNIQUE (user_id, concept),
  FOREIGN KEY (user_id, registration_id) REFERENCES word_registrations(user_id, id)
);
CREATE INDEX word_cards_queue ON word_cards(user_id, paused, due_at, importance);
CREATE INDEX word_cards_receipt ON word_cards(user_id, registration_id);

CREATE TABLE word_sources (
  user_id TEXT NOT NULL,
  card_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  corpus_version TEXT NOT NULL,
  session_id TEXT NOT NULL,
  location TEXT NOT NULL,
  PRIMARY KEY (user_id, card_id, item_id, corpus_version, location),
  FOREIGN KEY (user_id, card_id) REFERENCES word_cards(user_id, id) ON DELETE CASCADE
);

CREATE TABLE word_reviews (
  user_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  card_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
  reviewed_at INTEGER NOT NULL,
  previous_memory TEXT,
  memory TEXT NOT NULL,
  next_due INTEGER NOT NULL,
  algorithm TEXT NOT NULL,
  PRIMARY KEY (user_id, event_id),
  UNIQUE (user_id, card_id, revision),
  FOREIGN KEY (user_id, card_id) REFERENCES word_cards(user_id, id) ON DELETE CASCADE
);
CREATE INDEX word_reviews_time ON word_reviews(user_id, reviewed_at DESC);
