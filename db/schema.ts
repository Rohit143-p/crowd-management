import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const sites = pgTable('sites', {
  siteId: text('site_id').primaryKey(),
  name: text('name').notNull(),
  city: text('city'),
  country: text('country'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  capacity: integer('capacity').notNull().default(850),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const siteZones = pgTable(
  'site_zones',
  {
    zoneId: text('zone_id').primaryKey(),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.siteId, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    floor: text('floor').notNull().default('Level 1'),
    securityLevel: text('security_level').notNull().default('medium'),
    currentOccupancy: integer('current_occupancy').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('site_zones_site_id_idx').on(table.siteId)],
);

export const crowdEntries = pgTable(
  'crowd_entries',
  {
    id: serial('id').primaryKey(),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.siteId, { onDelete: 'cascade' }),
    zoneId: text('zone_id').references(() => siteZones.zoneId, { onDelete: 'set null' }),
    zoneName: text('zone_name').notNull(),
    visitorName: text('visitor_name').notNull(),
    gender: text('gender').notNull(),
    entryTime: timestamp('entry_time', { withTimezone: true }).defaultNow().notNull(),
    exitTime: timestamp('exit_time', { withTimezone: true }),
    dwellSeconds: integer('dwell_seconds'),
    status: text('status').notNull().default('Inside'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('crowd_entries_site_entry_idx').on(table.siteId, table.entryTime),
    index('crowd_entries_status_idx').on(table.siteId, table.status),
  ],
);

export const occupancySnapshots = pgTable(
  'occupancy_snapshots',
  {
    id: serial('id').primaryKey(),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.siteId, { onDelete: 'cascade' }),
    bucketTime: timestamp('bucket_time', { withTimezone: true }).notNull(),
    occupancy: integer('occupancy').notNull().default(0),
    maleCount: integer('male_count').notNull().default(0),
    femaleCount: integer('female_count').notNull().default(0),
    otherCount: integer('other_count').notNull().default(0),
    footfallCount: integer('footfall_count').notNull().default(0),
    avgDwellSeconds: integer('avg_dwell_seconds').notNull().default(0),
  },
  (table) => [index('occupancy_snapshots_site_time_idx').on(table.siteId, table.bucketTime)],
);

export const crowdAlerts = pgTable(
  'crowd_alerts',
  {
    id: serial('id').primaryKey(),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.siteId, { onDelete: 'cascade' }),
    actionType: text('action_type').notNull().default('entry'),
    zone: text('zone').notNull(),
    severity: text('severity').notNull().default('info'),
    visitorName: text('visitor_name'),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('crowd_alerts_site_created_idx').on(table.siteId, table.createdAt)],
);

export const appUsers = pgTable('app_users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('Venue Operations'),
  passwordHash: text('password_hash').notNull(),
  siteId: text('site_id').references(() => sites.siteId, { onDelete: 'set null' }),
  tenantName: text('tenant_name').notNull().default('Kloudspot Demo Venue'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
