CREATE TABLE "app_users" (
	"id" serial PRIMARY KEY,
	"email" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"role" text DEFAULT 'Venue Operations' NOT NULL,
	"password_hash" text NOT NULL,
	"site_id" text,
	"tenant_name" text DEFAULT 'Kloudspot Demo Venue' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crowd_alerts" (
	"id" serial PRIMARY KEY,
	"site_id" text NOT NULL,
	"action_type" text DEFAULT 'entry' NOT NULL,
	"zone" text NOT NULL,
	"severity" text DEFAULT 'info' NOT NULL,
	"visitor_name" text,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crowd_entries" (
	"id" serial PRIMARY KEY,
	"site_id" text NOT NULL,
	"zone_id" text,
	"zone_name" text NOT NULL,
	"visitor_name" text NOT NULL,
	"gender" text NOT NULL,
	"entry_time" timestamp with time zone DEFAULT now() NOT NULL,
	"exit_time" timestamp with time zone,
	"dwell_seconds" integer,
	"status" text DEFAULT 'Inside' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "occupancy_snapshots" (
	"id" serial PRIMARY KEY,
	"site_id" text NOT NULL,
	"bucket_time" timestamp with time zone NOT NULL,
	"occupancy" integer DEFAULT 0 NOT NULL,
	"male_count" integer DEFAULT 0 NOT NULL,
	"female_count" integer DEFAULT 0 NOT NULL,
	"other_count" integer DEFAULT 0 NOT NULL,
	"footfall_count" integer DEFAULT 0 NOT NULL,
	"avg_dwell_seconds" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_zones" (
	"zone_id" text PRIMARY KEY,
	"site_id" text NOT NULL,
	"name" text NOT NULL,
	"floor" text DEFAULT 'Level 1' NOT NULL,
	"security_level" text DEFAULT 'medium' NOT NULL,
	"current_occupancy" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sites" (
	"site_id" text PRIMARY KEY,
	"name" text NOT NULL,
	"city" text,
	"country" text,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"capacity" integer DEFAULT 850 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "crowd_alerts_site_created_idx" ON "crowd_alerts" ("site_id","created_at");--> statement-breakpoint
CREATE INDEX "crowd_entries_site_entry_idx" ON "crowd_entries" ("site_id","entry_time");--> statement-breakpoint
CREATE INDEX "crowd_entries_status_idx" ON "crowd_entries" ("site_id","status");--> statement-breakpoint
CREATE INDEX "occupancy_snapshots_site_time_idx" ON "occupancy_snapshots" ("site_id","bucket_time");--> statement-breakpoint
CREATE INDEX "site_zones_site_id_idx" ON "site_zones" ("site_id");--> statement-breakpoint
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_site_id_sites_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("site_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "crowd_alerts" ADD CONSTRAINT "crowd_alerts_site_id_sites_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("site_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "crowd_entries" ADD CONSTRAINT "crowd_entries_site_id_sites_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("site_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "crowd_entries" ADD CONSTRAINT "crowd_entries_zone_id_site_zones_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "site_zones"("zone_id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "occupancy_snapshots" ADD CONSTRAINT "occupancy_snapshots_site_id_sites_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("site_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "site_zones" ADD CONSTRAINT "site_zones_site_id_sites_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("site_id") ON DELETE CASCADE;