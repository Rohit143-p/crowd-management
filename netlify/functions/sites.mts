import type { Config } from '@netlify/functions';
import { asc } from 'drizzle-orm';
import { db, sites, siteZones } from '../../db';
import { ensureDbOrError, jsonError, requireAuth } from '../lib/http';

export default async (req: Request) => {
  const authResult = requireAuth(req);
  if (authResult instanceof Response) {
    return authResult;
  }

  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  try {
    const [siteRows, zoneRows] = await Promise.all([
      db.select().from(sites).orderBy(asc(sites.createdAt)),
      db.select().from(siteZones).orderBy(asc(siteZones.name)),
    ]);

    const zonesBySite = new Map<string, typeof zoneRows>();
    for (const zone of zoneRows) {
      const list = zonesBySite.get(zone.siteId) ?? [];
      list.push(zone);
      zonesBySite.set(zone.siteId, list);
    }

    const payload = siteRows.map((site) => ({
      siteId: site.siteId,
      name: site.name,
      city: site.city ?? undefined,
      country: site.country ?? undefined,
      timezone: site.timezone,
      capacity: site.capacity,
      zones: (zonesBySite.get(site.siteId) ?? []).map((z) => ({
        zoneId: z.zoneId,
        name: z.name,
        floor: z.floor,
        securityLevel: z.securityLevel,
        currentOccupancy: z.currentOccupancy,
      })),
    }));

    return Response.json(payload);
  } catch (error) {
    console.error('Failed to query sites:', error);
    return jsonError('Failed to load sites from database.', 500);
  }
};

export const config: Config = {
  path: '/api/sites',
  method: ['GET'],
};
