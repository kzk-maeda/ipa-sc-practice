ALTER TABLE ai_requests DROP CONSTRAINT ai_requests_purpose_check;
ALTER TABLE ai_requests ADD CONSTRAINT ai_requests_purpose_check
  CHECK (purpose IN ('explanation', 'feedback', 'review', 'word'));
