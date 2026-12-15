import type { Config } from '@netlify/functions';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { crowdEntries, db, occupancySnapshots, sites, siteZones } from '../../db';
import {
  buildComparison,
  ensureDbOrError,
  jsonError,
  parseJsonBody,
  requireAuth,
  resolveTimeRange,
} from '../lib/http';

interface AnalyticsBody {
  siteId?: string;
  fromUtc?: number;
  toUtc?: number;
}

export default async (req: Request) => {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  const body = await parseJsonBody<AnalyticsBody>(req);
  const siteId = body?.siteId?.trim();
  if (!siteId) {
    return jsonError('siteId is required.', 400);
  }

  const { fromDate, toDate } = resolveTimeRange(body?.fromUtc, body?.toUtc);
  const spanMs = Math.max(3600_000, toDate.getTime() - fromDate.getTime());
  const prevFrom = new Date(fromDate.getTime() - spanMs);

  const [[siteRow], zoneOccAgg, insideAgg, snapshots, prevSnapshots] = await Promise.all([
    db.select().from(sites).where(eq(sites.siteId, siteId)).limit(1),
    db
      .select({ total: sql<number>`coalesce(sum(${siteZones.currentOccupancy}), 0)` })
      .from(siteZones)
      .where(eq(siteZones.siteId, siteId)),
    db
      .select({ count: sql<number>`count(*)` })
      .from(crowdEntries)
      .where(and(eq(crowdEntries.siteId, siteId), eq(crowdEntries.status, 'Inside'))),
    db
      .select()
      .from(occupancySnapshots)
      .where(
        and(
          eq(occupancySnapshots.siteId, siteId),
          gte(occupancySnapshots.bucketTime, fromDate),
          lte(occupancySnapshots.bucketTime, toDate),
        ),
      )
      .orderBy(asc(occupancySnapshots.bucketTime)),
    db
      .select({ avgOcc: sql<number>`coalesce(avg(${occupancySnapshots.occupancy}), 0)` })
      .from(occupancySnapshots)
      .where(
        and(
          eq(occupancySnapshots.siteId, siteId),
          gte(occupancySnapshots.bucketTime, prevFrom),
          lte(occupancySnapshots.bucketTime, fromDate),
        ),
      ),
  ]);

  const zoneOccupancy = Number(zoneOccAgg[0]?.total ?? 0);
  const insideEntries = Number(insideAgg[0]?.count ?? 0);
  const liveOccupancy = zoneOccupancy > 0 ? zoneOccupancy : insideEntries;

  const buckets = snapshots.map((row) => ({
    utc: row.bucketTime.getTime(),
    occupancy: row.occupancy,
  }));

  if (buckets.length === 0) {
    buckets.push({
      utc: Date.now(),
      occupancy: liveOccupancy,
    });
  } else {
    const lastIdx = buckets.length - 1;
    buckets[lastIdx] = {
      ...buckets[lastIdx],
      occupancy: liveOccupancy > 0 ? liveOccupancy : buckets[lastIdx].occupancy,
    };
  }

  const currentOccupancy = liveOccupancy > 0 ? liveOccupancy : buckets[buckets.length - 1].occupancy;
  const currentAvg =
    buckets.reduce((sum, pt) => sum + pt.occupancy, 0) / Math.max(1, buckets.length);
  const prevAvg = Number(prevSnapshots[0]?.avgOcc ?? 0);

  return Response.json({
    currentOccupancy,
    capacity: siteRow?.capacity ?? 850,
    comparison: buildComparison(currentAvg, prevAvg || currentAvg, 'vs previous period'),
    buckets,
  });
};

export const config: Config = {
  path: '/api/analytics/occupancy',
  method: ['POST'],
};
