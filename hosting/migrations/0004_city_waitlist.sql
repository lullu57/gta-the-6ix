-- launch updates are independent of player accounts and the old early access list.
CREATE TABLE city_waitlist (
  email TEXT NOT NULL CHECK (length(email) BETWEEN 1 AND 254),
  city TEXT NOT NULL CHECK (length(city) BETWEEN 1 AND 80),
  city_key TEXT NOT NULL,
  consented_at INTEGER NOT NULL DEFAULT (unixepoch()),
  consent_version INTEGER NOT NULL,
  PRIMARY KEY (email, city_key)
);
CREATE INDEX city_waitlist_by_city ON city_waitlist(city_key, consented_at);
