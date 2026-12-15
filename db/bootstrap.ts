import type { Pool } from 'pg';

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS "sites" (
  "site_id" text PRIMARY KEY,
  "name" text NOT NULL,
  "city" text,
  "country" text,
  "timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
  "capacity" integer DEFAULT 850 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "site_zones" (
  "zone_id" text PRIMARY KEY,
  "site_id" text NOT NULL REFERENCES "sites"("site_id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "floor" text DEFAULT 'Level 1' NOT NULL,
  "security_level" text DEFAULT 'medium' NOT NULL,
  "current_occupancy" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "app_users" (
  "id" serial PRIMARY KEY,
  "email" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "role" text DEFAULT 'Venue Operations' NOT NULL,
  "password_hash" text NOT NULL,
  "site_id" text REFERENCES "sites"("site_id") ON DELETE SET NULL,
  "tenant_name" text DEFAULT 'Kloudspot Demo Venue' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "crowd_entries" (
  "id" serial PRIMARY KEY,
  "site_id" text NOT NULL REFERENCES "sites"("site_id") ON DELETE CASCADE,
  "zone_id" text REFERENCES "site_zones"("zone_id") ON DELETE SET NULL,
  "zone_name" text NOT NULL,
  "visitor_name" text NOT NULL,
  "gender" text NOT NULL,
  "entry_time" timestamp with time zone DEFAULT now() NOT NULL,
  "exit_time" timestamp with time zone,
  "dwell_seconds" integer,
  "status" text DEFAULT 'Inside' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "occupancy_snapshots" (
  "id" serial PRIMARY KEY,
  "site_id" text NOT NULL REFERENCES "sites"("site_id") ON DELETE CASCADE,
  "bucket_time" timestamp with time zone NOT NULL,
  "occupancy" integer DEFAULT 0 NOT NULL,
  "male_count" integer DEFAULT 0 NOT NULL,
  "female_count" integer DEFAULT 0 NOT NULL,
  "other_count" integer DEFAULT 0 NOT NULL,
  "footfall_count" integer DEFAULT 0 NOT NULL,
  "avg_dwell_seconds" integer DEFAULT 0 NOT NULL
);

CREATE TABLE IF NOT EXISTS "crowd_alerts" (
  "id" serial PRIMARY KEY,
  "site_id" text NOT NULL REFERENCES "sites"("site_id") ON DELETE CASCADE,
  "action_type" text DEFAULT 'entry' NOT NULL,
  "zone" text NOT NULL,
  "severity" text DEFAULT 'info' NOT NULL,
  "visitor_name" text,
  "message" text NOT NULL,
  "is_read" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "crowd_alerts_site_created_idx" ON "crowd_alerts" ("site_id","created_at");
CREATE INDEX IF NOT EXISTS "crowd_entries_site_entry_idx" ON "crowd_entries" ("site_id","entry_time");
CREATE INDEX IF NOT EXISTS "crowd_entries_status_idx" ON "crowd_entries" ("site_id","status");
CREATE INDEX IF NOT EXISTS "occupancy_snapshots_site_time_idx" ON "occupancy_snapshots" ("site_id","bucket_time");
CREATE INDEX IF NOT EXISTS "site_zones_site_id_idx" ON "site_zones" ("site_id");

INSERT INTO "sites" ("site_id", "name", "city", "country", "timezone", "capacity")
VALUES
  ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'Kloudspot Flagship Venue', 'Bengaluru', 'India', 'Asia/Kolkata', 850),
  ('b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'Dubai Mall Atrium', 'Dubai', 'UAE', 'Asia/Dubai', 1200)
ON CONFLICT ("site_id") DO NOTHING;

INSERT INTO "site_zones" ("zone_id", "site_id", "name", "floor", "security_level", "current_occupancy")
VALUES
  ('zone-main-atrium', '8bd0d580-fdac-44a4-a6e4-367253099c4e', 'Main Atrium', 'Level 1', 'medium', 164),
  ('zone-north-gate', '8bd0d580-fdac-44a4-a6e4-367253099c4e', 'North Gate', 'Level 1', 'high', 98),
  ('zone-food-court', '8bd0d580-fdac-44a4-a6e4-367253099c4e', 'Food Court', 'Level 2', 'low', 122),
  ('zone-tech-wing', '8bd0d580-fdac-44a4-a6e4-367253099c4e', 'Tech Wing', 'Level 2', 'medium', 76),
  ('zone-east-concourse', '8bd0d580-fdac-44a4-a6e4-367253099c4e', 'East Concourse', 'Level 3', 'low', 54),
  ('zone-grand-atrium', 'b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'Grand Atrium', 'Ground', 'high', 245),
  ('zone-fashion-ave', 'b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'Fashion Avenue', 'Level 1', 'medium', 182),
  ('zone-sky-bridge', 'b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'Sky Bridge', 'Level 2', 'low', 94)
ON CONFLICT ("zone_id") DO NOTHING;

INSERT INTO "app_users" ("email", "name", "role", "password_hash", "site_id", "tenant_name")
VALUES
  (
    'operator@kloudspot.com',
    'Operations Lead',
    'Venue Operations',
    'scrypt:kloudspot_seed_v1:0edd3c43d6c63f2ad9cebb9ed83654656b306dddf016e98ded85adf11e4fb52cf08a74d5eb414d36bdff1d88634b9ff4350b1dd8916c0937144dd65b56e3f429',
    '8bd0d580-fdac-44a4-a6e4-367253099c4e',
    'Kloudspot Flagship Venue'
  )
ON CONFLICT ("email") DO NOTHING;

INSERT INTO "crowd_entries" ("site_id", "zone_id", "zone_name", "visitor_name", "gender", "entry_time", "exit_time", "dwell_seconds", "status")
SELECT
  v.site_id, v.zone_id, v.zone_name, v.visitor_name, v.gender,
  v.entry_time, v.exit_time, v.dwell_seconds, v.status
FROM (
  VALUES
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-main-atrium', 'Main Atrium', 'Aarav Sharma', 'Male', NOW() - INTERVAL '25 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-north-gate', 'North Gate', 'Priya Nair', 'Female', NOW() - INTERVAL '42 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-food-court', 'Food Court', 'Rohan Mehta', 'Male', NOW() - INTERVAL '58 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-tech-wing', 'Tech Wing', 'Ananya Verma', 'Female', NOW() - INTERVAL '70 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-east-concourse', 'East Concourse', 'Vikram Patel', 'Male', NOW() - INTERVAL '85 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-main-atrium', 'Main Atrium', 'Sneha Iyer', 'Female', NOW() - INTERVAL '95 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-north-gate', 'North Gate', 'Karthik Rao', 'Male', NOW() - INTERVAL '110 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-food-court', 'Food Court', 'Meera Krishnan', 'Female', NOW() - INTERVAL '125 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-tech-wing', 'Tech Wing', 'Siddharth Joshi', 'Male', NOW() - INTERVAL '180 minutes', NOW() - INTERVAL '132 minutes', 2880, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-main-atrium', 'Main Atrium', 'Divya Menon', 'Female', NOW() - INTERVAL '210 minutes', NOW() - INTERVAL '165 minutes', 2700, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-east-concourse', 'East Concourse', 'Arjun Kapoor', 'Male', NOW() - INTERVAL '240 minutes', NOW() - INTERVAL '201 minutes', 2340, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-north-gate', 'North Gate', 'Neha Kulkarni', 'Female', NOW() - INTERVAL '275 minutes', NOW() - INTERVAL '235 minutes', 2400, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-food-court', 'Food Court', 'Rahul Deshmukh', 'Male', NOW() - INTERVAL '310 minutes', NOW() - INTERVAL '258 minutes', 3120, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-tech-wing', 'Tech Wing', 'Kavya Reddy', 'Female', NOW() - INTERVAL '350 minutes', NOW() - INTERVAL '312 minutes', 2280, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-main-atrium', 'Main Atrium', 'Aditya Bansal', 'Male', NOW() - INTERVAL '390 minutes', NOW() - INTERVAL '345 minutes', 2700, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-food-court', 'Food Court', 'Pooja Bhatia', 'Female', NOW() - INTERVAL '420 minutes', NOW() - INTERVAL '382 minutes', 2280, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-east-concourse', 'East Concourse', 'Nikhil Malhotra', 'Male', NOW() - INTERVAL '1 day 2 hours', NOW() - INTERVAL '1 day 1 hour 15 minutes', 2700, 'Exited'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'zone-main-atrium', 'Main Atrium', 'Shruti Chatterjee', 'Female', NOW() - INTERVAL '2 days 4 hours', NOW() - INTERVAL '2 days 3 hours 10 minutes', 3000, 'Exited'),
    ('b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'zone-grand-atrium', 'Grand Atrium', 'Tariq Al Mansoor', 'Male', NOW() - INTERVAL '35 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'zone-fashion-ave', 'Fashion Avenue', 'Layla Hassan', 'Female', NOW() - INTERVAL '65 minutes', NULL::timestamptz, NULL::integer, 'Inside'),
    ('b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'zone-sky-bridge', 'Sky Bridge', 'Omar Farooq', 'Male', NOW() - INTERVAL '150 minutes', NOW() - INTERVAL '110 minutes', 2400, 'Exited')
) AS v(site_id, zone_id, zone_name, visitor_name, gender, entry_time, exit_time, dwell_seconds, status)
WHERE NOT EXISTS (SELECT 1 FROM "crowd_entries" LIMIT 1);

INSERT INTO "occupancy_snapshots" ("site_id", "bucket_time", "occupancy", "male_count", "female_count", "other_count", "footfall_count", "avg_dwell_seconds")
SELECT
  s.site_id,
  gs AS bucket_time,
  (CASE WHEN s.site_id = '8bd0d580-fdac-44a4-a6e4-367253099c4e' THEN 280 ELSE 410 END)
    + ((EXTRACT(HOUR FROM gs)::int * 29 + EXTRACT(DAY FROM gs)::int * 17) % 240) AS occupancy,
  (CASE WHEN s.site_id = '8bd0d580-fdac-44a4-a6e4-367253099c4e' THEN 155 ELSE 225 END)
    + ((EXTRACT(HOUR FROM gs)::int * 16 + EXTRACT(DAY FROM gs)::int * 9) % 130) AS male_count,
  (CASE WHEN s.site_id = '8bd0d580-fdac-44a4-a6e4-367253099c4e' THEN 120 ELSE 175 END)
    + ((EXTRACT(HOUR FROM gs)::int * 13 + EXTRACT(DAY FROM gs)::int * 8) % 105) AS female_count,
  8 + (EXTRACT(HOUR FROM gs)::int % 7) AS other_count,
  110 + ((EXTRACT(HOUR FROM gs)::int * 11) % 95) AS footfall_count,
  2160 + ((EXTRACT(HOUR FROM gs)::int * 75) % 900) AS avg_dwell_seconds
FROM "sites" s
CROSS JOIN generate_series(
  date_trunc('hour', NOW()) - INTERVAL '7 days',
  date_trunc('hour', NOW()),
  INTERVAL '2 hours'
) AS gs
WHERE NOT EXISTS (SELECT 1 FROM "occupancy_snapshots" LIMIT 1);

INSERT INTO "crowd_alerts" ("site_id", "action_type", "zone", "severity", "visitor_name", "message", "is_read", "created_at")
SELECT
  a.site_id, a.action_type, a.zone, a.severity, a.visitor_name, a.message, a.is_read, a.created_at
FROM (
  VALUES
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'alert', 'North Gate', 'high', 'Priya Nair', 'High density threshold alert on entry at North Gate', false, NOW() - INTERVAL '12 minutes'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'entry', 'Main Atrium', 'info', 'Aarav Sharma', 'Visitor entry logged at Main Atrium', false, NOW() - INTERVAL '25 minutes'),
    ('8bd0d580-fdac-44a4-a6e4-367253099c4e', 'exit', 'Tech Wing', 'low', 'Siddharth Joshi', 'Visitor exit completed at Tech Wing', true, NOW() - INTERVAL '132 minutes'),
    ('b4c8e210-12a4-4c91-9e3a-77f1d2201a01', 'alert', 'Grand Atrium', 'medium', 'Tariq Al Mansoor', 'Elevated footfall velocity detected at Grand Atrium', false, NOW() - INTERVAL '35 minutes')
) AS a(site_id, action_type, zone, severity, visitor_name, message, is_read, created_at)
WHERE NOT EXISTS (SELECT 1 FROM "crowd_alerts" LIMIT 1);
`;

export async function runBootstrapIfNeeded(pool: Pool): Promise<void> {
  const check = await pool.query<{ tbl: string | null }>(
    `SELECT to_regclass('public.sites') AS tbl`,
  );
  if (check.rows[0]?.tbl) {
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(BOOTSTRAP_SQL);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
