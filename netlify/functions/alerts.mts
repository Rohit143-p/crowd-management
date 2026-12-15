import type { Config } from '@netlify/functions';
import { asc, desc, eq } from 'drizzle-orm';
import { crowdAlerts, db, sites, siteZones } from '../../db';
import { ensureDbOrError, jsonError, parseJsonBody, requireAuth } from '../lib/http';

interface AlertsPatchBody {
  siteId?: string;
}

export default async (req: Request) => {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  const url = new URL(req.url);
  let siteId = url.searchParams.get('siteId')?.trim() ?? '';

  if (req.method === 'GET') {
    if (!siteId) {
      return jsonError('siteId query parameter is required.', 400);
    }

    const [[siteRow], alertRows, zoneRows] = await Promise.all([
      db.select().from(sites).where(eq(sites.siteId, siteId)).limit(1),
      db
        .select()
        .from(crowdAlerts)
        .where(eq(crowdAlerts.siteId, siteId))
        .orderBy(desc(crowdAlerts.createdAt))
        .limit(60),
      db
        .select()
        .from(siteZones)
        .where(eq(siteZones.siteId, siteId))
        .orderBy(asc(siteZones.name)),
    ]);

    const totalOccupancy = zoneRows.reduce((sum, z) => sum + z.currentOccupancy, 0);

    return Response.json({
      alerts: alertRows.map((a) => ({
        id: String(a.id),
        actionType: a.actionType,
        zone: a.zone,
        site: siteRow?.name ?? siteId,
        severity: a.severity,
        visitorName: a.visitorName ?? undefined,
        message: a.message,
        timestamp: a.createdAt.toISOString(),
        read: a.isRead,
      })),
      zones: zoneRows.map((z) => ({
        siteId: z.siteId,
        site: siteRow?.name ?? siteId,
        zone: z.name,
        floor: z.floor,
        occupancy: z.currentOccupancy,
        totalOccupancy,
        capacity: siteRow?.capacity ?? 850,
        timestamp: z.updatedAt.toISOString(),
      })),
    });
  }

  if (req.method === 'PATCH') {
    const body = await parseJsonBody<AlertsPatchBody>(req);
    siteId = siteId || body?.siteId?.trim() || '';
    if (!siteId) {
      return jsonError('siteId is required.', 400);
    }

    await db
      .update(crowdAlerts)
      .set({ isRead: true })
      .where(eq(crowdAlerts.siteId, siteId));

    return Response.json({ ok: true });
  }

  if (req.method === 'DELETE') {
    if (!siteId) {
      return jsonError('siteId query parameter is required.', 400);
    }
    await db.delete(crowdAlerts).where(eq(crowdAlerts.siteId, siteId));
    return Response.json({ ok: true });
  }

  return jsonError('Method not allowed.', 405);
};

export const config: Config = {
  path: '/api/alerts',
  method: ['GET', 'PATCH', 'DELETE'],
};
