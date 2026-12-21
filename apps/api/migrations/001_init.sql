-- ULSAVAM KERALA — initial schema
-- PostgreSQL 14+ with PostGIS. Run inside a transaction by the migration runner.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- Geography
-- ---------------------------------------------------------------------------
CREATE TABLE districts (
  id            SERIAL PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL UNIQUE,
  name_ml       TEXT,
  headquarters  TEXT,
  centroid      geography(Point, 4326) NOT NULL,
  boundary      geometry(MultiPolygon, 4326) NOT NULL,
  area_km2      NUMERIC(10, 2),
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX districts_boundary_gix ON districts USING GIST (boundary);
CREATE INDEX districts_centroid_gix ON districts USING GIST (centroid);

CREATE TABLE taluks (
  id            SERIAL PRIMARY KEY,
  district_id   INT NOT NULL REFERENCES districts(id) ON DELETE CASCADE,
  slug          TEXT NOT NULL,
  name          TEXT NOT NULL,
  name_ml       TEXT,
  centroid      geography(Point, 4326) NOT NULL,
  boundary      geometry(MultiPolygon, 4326) NOT NULL,
  area_km2      NUMERIC(10, 2),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (district_id, slug)
);
CREATE INDEX taluks_district_idx ON taluks (district_id);
CREATE INDEX taluks_boundary_gix ON taluks USING GIST (boundary);
CREATE INDEX taluks_centroid_gix ON taluks USING GIST (centroid);

-- ---------------------------------------------------------------------------
-- Institutions (temples & churches)
-- ---------------------------------------------------------------------------
CREATE TABLE institutions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  name_local    TEXT,
  type          TEXT NOT NULL CHECK (type IN ('temple', 'church')),
  denomination  TEXT,
  district_id   INT NOT NULL REFERENCES districts(id),
  taluk_id      INT REFERENCES taluks(id),
  address       TEXT,
  location      geography(Point, 4326) NOT NULL,
  description   TEXT,
  history       TEXT,
  website       TEXT,
  phone         TEXT,
  osm_id        TEXT,
  wikidata_qid  TEXT UNIQUE,
  source        TEXT NOT NULL DEFAULT 'community',
  source_url    TEXT,
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'archived')),
  verified_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX institutions_location_gix ON institutions USING GIST (location);
CREATE INDEX institutions_district_idx ON institutions (district_id);
CREATE INDEX institutions_taluk_idx ON institutions (taluk_id);
CREATE INDEX institutions_type_idx ON institutions (type);
CREATE INDEX institutions_status_idx ON institutions (status);
CREATE INDEX institutions_name_trgm_idx ON institutions USING GIN (name gin_trgm_ops);
CREATE INDEX institutions_name_local_trgm_idx ON institutions USING GIN (name_local gin_trgm_ops);

CREATE TABLE institution_photos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id  UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  storage_key     TEXT NOT NULL,
  thumb_key       TEXT NOT NULL,
  medium_key      TEXT NOT NULL,
  width           INT,
  height          INT,
  caption         TEXT,
  attribution     TEXT NOT NULL,
  license         TEXT,
  source_url      TEXT,
  is_primary      BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX institution_photos_inst_idx ON institution_photos (institution_id);

-- ---------------------------------------------------------------------------
-- Festivals & per-year editions
-- ---------------------------------------------------------------------------
CREATE TABLE festivals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id    UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  slug              TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  name_local        TEXT,
  category          TEXT NOT NULL CHECK (category IN (
                      'ulsavam', 'pooram', 'perunnal', 'vela', 'thalappoli',
                      'ratholsavam', 'church_feast', 'annual_celebration', 'cultural_festival')),
  description       TEXT,
  main_day_rule     TEXT,
  programmes        JSONB NOT NULL DEFAULT '[]'::jsonb,
  status            TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'archived')),
  last_verified_at  TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX festivals_institution_idx ON festivals (institution_id);
CREATE INDEX festivals_category_idx ON festivals (category);
CREATE INDEX festivals_status_idx ON festivals (status);
CREATE INDEX festivals_name_trgm_idx ON festivals USING GIN (name gin_trgm_ops);

CREATE TABLE festival_editions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  festival_id       UUID NOT NULL REFERENCES festivals(id) ON DELETE CASCADE,
  year              INT NOT NULL CHECK (year BETWEEN 1900 AND 2200),
  start_date        DATE NOT NULL,
  end_date          DATE NOT NULL,
  main_day          DATE,
  programmes        JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes             TEXT,
  source            TEXT,
  source_url        TEXT,
  last_verified_at  TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date),
  CHECK (main_day IS NULL OR (main_day >= start_date AND main_day <= end_date)),
  UNIQUE (festival_id, year)
);
CREATE INDEX festival_editions_festival_idx ON festival_editions (festival_id);
CREATE INDEX festival_editions_dates_idx ON festival_editions (start_date, end_date);
CREATE INDEX festival_editions_year_idx ON festival_editions (year);

CREATE TABLE festival_photos (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  festival_id   UUID NOT NULL REFERENCES festivals(id) ON DELETE CASCADE,
  edition_id    UUID REFERENCES festival_editions(id) ON DELETE SET NULL,
  storage_key   TEXT NOT NULL,
  thumb_key     TEXT NOT NULL,
  medium_key    TEXT NOT NULL,
  width         INT,
  height        INT,
  caption       TEXT,
  attribution   TEXT NOT NULL,
  license       TEXT,
  source_url    TEXT,
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX festival_photos_festival_idx ON festival_photos (festival_id);

-- ---------------------------------------------------------------------------
-- Community submissions (staged separately from published data)
-- ---------------------------------------------------------------------------
CREATE TABLE community_submissions (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code            TEXT NOT NULL UNIQUE,
  kind                      TEXT NOT NULL CHECK (kind IN ('institution', 'festival', 'festival_update', 'correction')),
  status                    TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_info')),
  payload                   JSONB NOT NULL,
  submitter_name            TEXT,
  submitter_contact         TEXT,
  source_note               TEXT,
  -- submission metadata for abuse handling & auditing
  ip_hash                   TEXT,
  user_agent                TEXT,
  duplicate_score           NUMERIC(4, 2),
  duplicate_of_institution  UUID REFERENCES institutions(id) ON DELETE SET NULL,
  duplicate_of_festival     UUID REFERENCES festivals(id) ON DELETE SET NULL,
  review_note               TEXT,
  reviewed_at               TIMESTAMPTZ,
  reviewed_by               UUID,
  result_institution_id     UUID REFERENCES institutions(id) ON DELETE SET NULL,
  result_festival_id        UUID REFERENCES festivals(id) ON DELETE SET NULL,
  result_edition_id         UUID REFERENCES festival_editions(id) ON DELETE SET NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX community_submissions_status_idx ON community_submissions (status, created_at DESC);
CREATE INDEX community_submissions_kind_idx ON community_submissions (kind);
CREATE INDEX community_submissions_ip_idx ON community_submissions (ip_hash, created_at DESC);

CREATE TABLE submission_photos (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id  UUID NOT NULL REFERENCES community_submissions(id) ON DELETE CASCADE,
  staging_key    TEXT NOT NULL,
  thumb_key      TEXT NOT NULL,
  medium_key     TEXT NOT NULL,
  original_name  TEXT,
  mime           TEXT,
  size_bytes     INT,
  width          INT,
  height         INT,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX submission_photos_submission_idx ON submission_photos (submission_id);

-- ---------------------------------------------------------------------------
-- Admin (single owner), sessions, passkeys, audit
-- ---------------------------------------------------------------------------
CREATE TABLE admin_users (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username               TEXT NOT NULL UNIQUE,
  display_name           TEXT,
  password_hash          TEXT NOT NULL,
  totp_secret            TEXT,
  totp_enabled           BOOLEAN NOT NULL DEFAULT false,
  totp_last_used_step    BIGINT,
  failed_login_attempts  INT NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  last_login_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- There can only ever be ONE owner account.
CREATE UNIQUE INDEX admin_users_single_owner_idx ON admin_users ((true));

CREATE TABLE admin_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id      UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  csrf_token    TEXT NOT NULL,
  ip_hash       TEXT,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX admin_sessions_token_idx ON admin_sessions (token_hash);

CREATE TABLE admin_auth_challenges (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash    TEXT NOT NULL UNIQUE,
  admin_id      UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('totp', 'webauthn')),
  payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_webauthn_credentials (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id       UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  credential_id  TEXT NOT NULL UNIQUE,
  public_key     BYTEA NOT NULL,
  counter        BIGINT NOT NULL DEFAULT 0,
  transports     TEXT[] NOT NULL DEFAULT '{}',
  label          TEXT,
  device_type    TEXT,
  backed_up      BOOLEAN NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at   TIMESTAMPTZ
);
CREATE INDEX admin_webauthn_cred_admin_idx ON admin_webauthn_credentials (admin_id);

CREATE TABLE audit_logs (
  id            BIGSERIAL PRIMARY KEY,
  admin_id      UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  action        TEXT NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  details       JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash       TEXT,
  user_agent    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_action_idx ON audit_logs (action);

-- ---------------------------------------------------------------------------
-- Ephemeral bot-protection challenges & admin login throttling
-- ---------------------------------------------------------------------------
CREATE TABLE captcha_challenges (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_hash   TEXT NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX captcha_challenges_expires_idx ON captcha_challenges (expires_at);

CREATE TABLE admin_login_attempts (
  id            BIGSERIAL PRIMARY KEY,
  ip_hash       TEXT NOT NULL,
  success       BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_login_attempts_ip_idx ON admin_login_attempts (ip_hash, created_at DESC);
