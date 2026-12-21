-- D1 database "timeline-studio-usage"
CREATE TABLE IF NOT EXISTS active_days (
  day TEXT NOT NULL,   -- YYYY-MM-DD, America/Detroit
  uid TEXT NOT NULL,   -- random 32-hex ID made in the browser
  PRIMARY KEY (day, uid)
) WITHOUT ROWID;
