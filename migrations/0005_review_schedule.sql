CREATE TABLE review_schedule (
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('ア', 'イ', 'ウ', 'エ')),
  streak INTEGER NOT NULL CHECK (streak BETWEEN 0 AND 5),
  next_day TEXT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (user_id, session_id, position),
  FOREIGN KEY (session_id, position) REFERENCES attempts(session_id, position)
);
