import type { Config } from '@netlify/functions';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { crowdEntries, db, occupancySnapshots } from '../../db';
import { ensureDbOrError, jsonError, parseJsonBody, requireAuth, resolveTimeRange } from '../lib/http';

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

  const [snapshots, entryGenderCounts] = await Promise.all([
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
      .select({
        gender: crowdEntries.gender,
        count: sql<number>`count(*)`,
      })
      .from(crowdEntries)
      .where(
        and(
          eq(crowdEntries.siteId, siteId),
          gte(crowdEntries.entryTime, fromDate),
          lte(crowdEntries.entryTime, toDate),
        ),
      )
      .groupBy(crowdEntries.gender),
  ]);

  let entryMale = 0;
  let entryFemale = 0;
  let entryOther = 0;
  for (const row of entryGenderCounts) {
    const g = row.gender.toLowerCase();
    const count = Number(row.count ?? 0);
    if (g === 'male') entryMale += count;
    else if (g === 'female') entryFemale += count;
    else entryOther += count;
  }

  const buckets = snapshots.map((row) => ({
    utc: row.bucketTime.getTime(),
    male: row.maleCount,
    female: row.femaleCount,
    other: row.otherCount,
  }));

  if (buckets.length === 0) {
    buckets.push({
      utc: Date.now(),
      male: entryMale,
      female: entryFemale,
      other: entryOther,
    });
  } else {
    const lastIdx = buckets.length - 1;
    buckets[lastIdx] = {
      ...buckets[lastIdx],
      male: buckets[lastIdx].male + entryMale,
      female: buckets[lastIdx].female + entryFemale,
      other: buckets[lastIdx].other + entryOther,
    };
  }

  const maleTotal = buckets.reduce((sum, b) => sum + b.male, 0);
  const femaleTotal = buckets.reduce((sum, b) => sum + b.female, 0);
  const otherTotal = buckets.reduce((sum, b) => sum + b.other, 0);

  return Response.json({
    maleTotal,
    femaleTotal,
    otherTotal,
    buckets,
  });
};

export const config: Config = {
  path: '/api/analytics/demographics',
  method: ['POST'],
};
