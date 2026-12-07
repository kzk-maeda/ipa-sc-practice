CREATE TABLE afternoon_work (
  user_id TEXT NOT NULL,
  paper_id TEXT NOT NULL,
  case_number INTEGER NOT NULL CHECK (case_number > 0),
  answers TEXT NOT NULL,
  assessment TEXT CHECK (assessment IN ('understood', 'revisit')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, paper_id, case_number)
);
