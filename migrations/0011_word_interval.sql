-- Shift only the active deadline. Earlier reviews keep the plan recorded at grading.
UPDATE word_cards AS c
SET due_at = r.reviewed_at + 43200000,
    memory = json_set(c.memory, '$.due',
      strftime('%Y-%m-%dT%H:%M:%fZ', (r.reviewed_at + 43200000) / 1000.0, 'unixepoch')),
    revision = c.revision + 1
FROM word_reviews AS r
WHERE c.user_id = r.user_id AND c.id = r.card_id AND c.last_event = r.event_id
  AND c.due_at < r.reviewed_at + 43200000;
