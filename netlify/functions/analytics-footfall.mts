import type { Config } from '@netlify/functions';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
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

async function computeFootfall(siteId: string, fromDate: Date, toDate: Date): Promise<number> {
  const [entryAgg] = await db
    .select({ count: sql<number>`count(*)` })
    .from(crowdEntries)
    .where(
      and(
        eq(crowdEntries.siteId, siteId),
        gte(crowdEntries.entryTime, fromDate),
        lte(crowdEntries.entryTime, toDate),
      ),
    );

  const [snapshotAgg] = await db
    .select({ total: sql<number>`coalesce(sum(${occupancySnapshots.footfallCount}), 0)` })
    .from(occupancySnapshots)
    .where(
      and(
        eq(occupancySnapshots.siteId, siteId),
        gte(occupancySnapshots.bucketTime, fromDate),
        lte(occupancySnapshots.bucketTime, toDate),
      ),
    );

  return Number(snapshotAgg?.total ?? 0) + Number(entryAgg?.count ?? 0);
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

  const [currentFootfall, previousFootfall] = await Promise.all([
    computeFootfall(siteId, fromDate, toDate),
    computeFootfall(siteId, prevFrom, fromDate),
  ]);

  return Response.json({
    totalFootfall: currentFootfall,
    comparison: buildComparison(currentFootfall, previousFootfall, 'vs previous period'),
  });
};

export const config: Config = {
  path: '/api/analytics/footfall',
  method: ['POST'],
};
