import type { Config } from '@netlify/functions';
import { and, gte, isNotNull, lte, eq, sql } from 'drizzle-orm';
import { crowdEntries, db, occupancySnapshots } from '../../db';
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

async function computeAverageDwell(siteId: string, fromDate: Date, toDate: Date): Promise<number> {
  const [entryAgg] = await db
    .select({
      avgDwell: sql<number>`coalesce(avg(${crowdEntries.dwellSeconds}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(crowdEntries)
    .where(
      and(
        eq(crowdEntries.siteId, siteId),
        isNotNull(crowdEntries.dwellSeconds),
        gte(crowdEntries.entryTime, fromDate),
        lte(crowdEntries.entryTime, toDate),
      ),
    );

  const [snapshotAgg] = await db
    .select({
      avgDwell: sql<number>`coalesce(avg(${occupancySnapshots.avgDwellSeconds}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(occupancySnapshots)
    .where(
      and(
        eq(occupancySnapshots.siteId, siteId),
        gte(occupancySnapshots.bucketTime, fromDate),
        lte(occupancySnapshots.bucketTime, toDate),
      ),
    );

  const entryCount = Number(entryAgg?.count ?? 0);
  const entryAvg = Number(entryAgg?.avgDwell ?? 0);
  const snapshotCount = Number(snapshotAgg?.count ?? 0);
  const snapshotAvg = Number(snapshotAgg?.avgDwell ?? 0);

  if (entryCount > 0 && snapshotCount > 0) {
    return Math.round((entryAvg * 0.4 + snapshotAvg * 0.6));
  }
  if (entryCount > 0) {
    return Math.round(entryAvg);
  }
  return Math.round(snapshotAvg);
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

  const [currentAvg, previousAvg] = await Promise.all([
    computeAverageDwell(siteId, fromDate, toDate),
    computeAverageDwell(siteId, prevFrom, fromDate),
  ]);

  return Response.json({
    avgDwellSeconds: currentAvg,
    comparison: buildComparison(currentAvg, previousAvg, 'vs previous period'),
  });
};

export const config: Config = {
  path: '/api/analytics/dwell',
  method: ['POST'],
};
