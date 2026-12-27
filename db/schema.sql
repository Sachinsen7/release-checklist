CREATE TABLE IF NOT EXISTS releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL CHECK (length(trim(name)) > 0),
  date TIMESTAMPTZ NOT NULL,
  additional_info VARCHAR(4000) NOT NULL DEFAULT '',
  completed_mask INTEGER NOT NULL DEFAULT 0 CHECK (completed_mask BETWEEN 0 AND 255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS releases_date_id_idx ON releases (date DESC, id DESC);
