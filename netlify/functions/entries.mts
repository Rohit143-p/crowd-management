import type { Config, Context } from '@netlify/functions';
import { eq, sql } from 'drizzle-orm';
import { crowdAlerts, crowdEntries, db, siteZones } from '../../db';
import {
  ensureDbOrError,
  formatDwellDuration,
  jsonError,
  parseJsonBody,
  requireAuth,
} from '../lib/http';

interface CreateEntryBody {
  siteId?: string;
  zoneId?: string;
  zoneName?: string;
  visitorName?: string;
  gender?: string;
}

function normalizeGenderInput(raw?: string): 'Male' | 'Female' | 'Other' {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'male' || lower === 'm') return 'Male';
  if (lower === 'female' || lower === 'f') return 'Female';
  return 'Other';
}

export default async (req: Request, context: Context) => {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  if (req.method === 'POST') {
    const body = await parseJsonBody<CreateEntryBody>(req);
    const siteId = body?.siteId?.trim();
    const visitorName = body?.visitorName?.trim();
    if (!siteId || !visitorName) {
      return jsonError('siteId and visitorName are required.', 400);
    }

    let resolvedZoneId = body?.zoneId?.trim() || null;
    let resolvedZoneName = body?.zoneName?.trim() || 'Main Atrium';

    if (resolvedZoneId) {
      const [zone] = await db
        .select()
        .from(siteZones)
        .where(eq(siteZones.zoneId, resolvedZoneId))
        .limit(1);
      if (zone) {
        resolvedZoneName = zone.name;
      } else {
        resolvedZoneId = null;
      }
    }

    const gender = normalizeGenderInput(body?.gender);
    const [inserted] = await db
      .insert(crowdEntries)
      .values({
        siteId,
        zoneId: resolvedZoneId,
        zoneName: resolvedZoneName,
        visitorName,
        gender,
        status: 'Inside',
      })
      .returning();

    if (resolvedZoneId) {
      await db
        .update(siteZones)
        .set({
          currentOccupancy: sql`${siteZones.currentOccupancy} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(siteZones.zoneId, resolvedZoneId));
    }

    await db.insert(crowdAlerts).values({
      siteId,
      actionType: 'entry',
      zone: resolvedZoneName,
      severity: 'info',
      visitorName,
      message: `Visitor entry logged at ${resolvedZoneName}`,
      isRead: false,
    });

    return Response.json(
      {
        id: String(inserted.id),
        visitorName: inserted.visitorName,
        gender: inserted.gender,
        entryTime: inserted.entryTime.toISOString(),
        exitTime: null,
        dwellSeconds: null,
        dwellFormatted: 'In Venue',
        zone: inserted.zoneName,
        status: 'Inside',
      },
      { status: 201 },
    );
  }

  if (req.method === 'PATCH') {
    const idParam = Number(context.params['id']);
    if (!Number.isInteger(idParam) || idParam <= 0) {
      return jsonError('Valid entry id is required.', 400);
    }

    const [existing] = await db
      .select()
      .from(crowdEntries)
      .where(eq(crowdEntries.id, idParam))
      .limit(1);

    if (!existing) {
      return jsonError('Visitor entry record not found.', 404);
    }

    if (existing.status === 'Exited' && existing.exitTime) {
      return Response.json({
        id: String(existing.id),
        visitorName: existing.visitorName,
        gender: existing.gender,
        entryTime: existing.entryTime.toISOString(),
        exitTime: existing.exitTime.toISOString(),
        dwellSeconds: existing.dwellSeconds,
        dwellFormatted: formatDwellDuration(existing.dwellSeconds),
        zone: existing.zoneName,
        status: 'Exited',
      });
    }

    const exitTime = new Date();
    const dwellSeconds = Math.max(
      1,
      Math.round((exitTime.getTime() - existing.entryTime.getTime()) / 1000),
    );

    const [updated] = await db
      .update(crowdEntries)
      .set({
        exitTime,
        dwellSeconds,
        status: 'Exited',
      })
      .where(eq(crowdEntries.id, idParam))
      .returning();

    if (existing.zoneId) {
      await db
        .update(siteZones)
        .set({
          currentOccupancy: sql`GREATEST(0, ${siteZones.currentOccupancy} - 1)`,
          updatedAt: new Date(),
        })
        .where(eq(siteZones.zoneId, existing.zoneId));
    }

    await db.insert(crowdAlerts).values({
      siteId: existing.siteId,
      actionType: 'exit',
      zone: existing.zoneName,
      severity: 'low',
      visitorName: existing.visitorName,
      message: `Visitor exit completed at ${existing.zoneName}`,
      isRead: false,
    });

    return Response.json({
      id: String(updated.id),
      visitorName: updated.visitorName,
      gender: updated.gender,
      entryTime: updated.entryTime.toISOString(),
      exitTime: updated.exitTime ? updated.exitTime.toISOString() : null,
      dwellSeconds: updated.dwellSeconds,
      dwellFormatted: formatDwellDuration(updated.dwellSeconds),
      zone: updated.zoneName,
      status: 'Exited',
    });
  }

  return jsonError('Method not allowed.', 405);
};

export const config: Config = {
  path: ['/api/entries', '/api/entries/:id/exit'],
  method: ['POST', 'PATCH'],
};
