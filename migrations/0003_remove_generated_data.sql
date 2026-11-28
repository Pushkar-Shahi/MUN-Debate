-- Migration 0003: remove data the old crawler invented

-- Whole events that were generated when a news feed returned nothing.
DELETE FROM events WHERE id LIKE 'ev\_sync\_%' ESCAPE '\';

-- Crawled events: keep the title, link and description; forget every guessed detail.
UPDATE events SET
  organizer = NULL, competition_format = NULL, registration_open_at = NULL,
  registration_deadline = NULL, event_start_at = NULL, event_end_at = NULL, event_timezone = NULL,
  location_name = NULL, region = NULL, eligibility_text = NULL,
  fee_amount = NULL, fee_currency = NULL, fee_status = 'unknown', mode = 'unknown',
  registration_status = 'upcoming_unverified', committees = '[]', topics = '[]', awards = NULL,
  certificates = NULL, beginner_friendly = NULL, participation_type = 'unknown',
  data_confidence = 'low', needs_review = 1, last_verified_at = NULL,
  updated_at = datetime('now')
WHERE id LIKE 'ev\_crawled\_%' ESCAPE '\';

-- Source counters and health included the generated events.
UPDATE sources SET events_discovered = 0, events_updated = 0, health = 'manual_only',
  last_successful_check = NULL, last_attempted_check = NULL;
