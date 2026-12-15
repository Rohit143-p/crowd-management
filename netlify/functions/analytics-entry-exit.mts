import type { Config } from '@netlify/functions';
import { and, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { crowdEntries, db } from '../../db';
import {
  ensureDbOrError,
  formatDwellDuration,
  jsonError,
  parseJsonBody,
  requireAuth,
  resolveTimeRange,
} from '../lib/http';

interface EntryExitBody {
  siteId?: string;
  fromUtc?: number;
  toUtc?: number;
  pageNumber?: number;
  pageSize?: number;
  search?: string;
  gender?: string;
  status?: string;
}

export default async (req: Request) => {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  const body = await parseJsonBody<EntryExitBody>(req);
  const siteId = body?.siteId?.trim();
  if (!siteId) {
    return jsonError('siteId is required.', 400);
  }

  const { fromDate, toDate } = resolveTimeRange(body?.fromUtc, body?.toUtc);
  const pageSize = Math.min(100, Math.max(1, Number(body?.pageSize) || 10));
  const requestedPage = Math.max(1, Number(body?.pageNumber) || 1);

  const conditions: SQL[] = [
    eq(crowdEntries.siteId, siteId),
    gte(crowdEntries.entryTime, fromDate),
    lte(crowdEntries.entryTime, toDate),
  ];

  const search = body?.search?.trim();
  if (search) {
    const pattern = `%${search}%`;
    const searchCond = or(
      ilike(crowdEntries.visitorName, pattern),
      ilike(crowdEntries.zoneName, pattern),
    );
    if (searchCond) {
      conditions.push(searchCond);
    }
  }

  const gender = body?.gender?.trim().toLowerCase();
  if (gender && gender !== 'all') {
    const canonicalGender =
      gender === 'male' ? 'Male' : gender === 'female' ? 'Female' : 'Other';
    conditions.push(eq(crowdEntries.gender, canonicalGender));
  }

  const status = body?.status?.trim().toLowerCase();
  if (status && status !== 'all') {
    const canonicalStatus = status === 'inside' ? 'Inside' : 'Exited';
    conditions.push(eq(crowdEntries.status, canonicalStatus));
  }

  const whereClause = and(...conditions);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)` })
    .from(crowdEntries)
    .where(whereClause);

  const totalRecords = Number(countRow?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const pageNumber = Math.min(requestedPage, totalPages);
  const offset = (pageNumber - 1) * pageSize;

  const rows = await db
    .select()
    .from(crowdEntries)
    .where(whereClause)
    .orderBy(desc(crowdEntries.entryTime))
    .limit(pageSize)
    .offset(offset);

  const records = rows.map((row) => ({
    id: String(row.id),
    visitorName: row.visitorName,
    gender: row.gender as 'Male' | 'Female' | 'Other',
    entryTime: row.entryTime.toISOString(),
    exitTime: row.exitTime ? row.exitTime.toISOString() : null,
    dwellSeconds: row.dwellSeconds,
    dwellFormatted:
      row.status === 'Inside' && row.dwellSeconds === null
        ? 'In Venue'
        : formatDwellDuration(row.dwellSeconds),
    zone: row.zoneName,
    status: row.status as 'Inside' | 'Exited',
  }));

  return Response.json({
    records,
    totalRecords,
    pageNumber,
    pageSize,
    totalPages,
  });
};

export const config: Config = {
  path: '/api/analytics/entry-exit',
  method: ['POST'],
};
