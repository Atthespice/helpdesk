-- Up Migration

CREATE TABLE session (
  sid varchar NOT NULL PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);

CREATE INDEX idx_session_expire ON session (expire);

-- Down Migration

DROP TABLE session;