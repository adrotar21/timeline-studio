-- D1 database "timeline-studio-usage"
CREATE TABLE IF NOT EXISTS active_days (
  day TEXT NOT NULL,   -- YYYY-MM-DD, America/Detroit
  uid TEXT NOT NULL,   -- random 32-hex ID made in the browser
  site TEXT,           -- which copy: adrotar21.github.io, app.timelinestudio.io or timeline-studio-c9l.pages.dev (previews)
  version TEXT,        -- app version, e.g. 0.49.2 (NULL from v0.49.1 copies)
  hour INTEGER,        -- 0-23, America/Detroit, of the first ping that day (NULL before the update)
  PRIMARY KEY (day, uid)
) WITHOUT ROWID;

-- Migration applied 2026-12-21 to the table created by v0.49.1:
-- ALTER TABLE active_days ADD COLUMN site TEXT;
-- ALTER TABLE active_days ADD COLUMN version TEXT;
-- ALTER TABLE active_days ADD COLUMN hour INTEGER;
