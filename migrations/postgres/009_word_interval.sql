-- Shift only the active deadline. Earlier reviews keep the plan recorded at grading.
UPDATE word_cards AS c
SET due_at = r.reviewed_at + 43200000,
    memory = jsonb_set(c.memory::jsonb, '{due}', to_jsonb(to_char(
      to_timestamp((r.reviewed_at + 43200000) / 1000.0) AT TIME ZONE 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))::text,
    revision = c.revision + 1
FROM word_reviews AS r
WHERE c.user_id = r.user_id AND c.id = r.card_id AND c.last_event = r.event_id
  AND c.due_at < r.reviewed_at + 43200000;
