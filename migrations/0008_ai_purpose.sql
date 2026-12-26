ALTER TABLE ai_requests ADD COLUMN purpose TEXT NOT NULL DEFAULT 'explanation'
  CHECK (purpose IN ('explanation', 'feedback', 'review'));
ALTER TABLE ai_requests ADD COLUMN usage_steps TEXT;
ALTER TABLE ai_requests ADD COLUMN review_plan TEXT;
UPDATE ai_requests SET purpose = 'feedback' WHERE session_id LIKE 'afternoon:%';
