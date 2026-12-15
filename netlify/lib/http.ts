import { ensureDatabaseReady } from '../../db';
import { verifySessionToken, type SessionTokenPayload } from './auth';

export async function ensureDbOrError(): Promise<Response | null> {
  try {
    await ensureDatabaseReady();
    return null;
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : 'Database connection is not configured.';
    return Response.json(
      {
        error: msg,
        message:
          'Database connection is not configured. Set DATABASE_URL in Netlify Environment Variables (e.g. a free Neon or Supabase Postgres URL), or use Interactive Demo Mode.',
      },
      { status: 503 },
    );
  }
}

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message, message }, { status });
}

export function requireAuth(req: Request): SessionTokenPayload | Response {
  const session = verifySessionToken(req);
  if (!session) {
    return jsonError('Unauthorized. Please sign in again.', 401);
  }
  return session;
}

export async function parseJsonBody<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function formatDwellDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return '--';
  }
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  }
  return `${secs}s`;
}

export function buildComparison(current: number, previous: number, label = 'vs previous period') {
  if (previous <= 0 && current <= 0) {
    return { deltaPercent: 0, direction: 'neutral' as const, label };
  }
  if (previous <= 0) {
    return { deltaPercent: 100, direction: 'up' as const, label };
  }
  const rawDelta = ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(rawDelta) * 10) / 10;
  const direction = rawDelta > 0.5 ? 'up' : rawDelta < -0.5 ? 'down' : 'neutral';
  return { deltaPercent: rounded, direction, label };
}

export function resolveTimeRange(fromUtc?: number, toUtc?: number): { fromDate: Date; toDate: Date } {
  const nowMs = Date.now();
  const toMs = typeof toUtc === 'number' && Number.isFinite(toUtc) ? toUtc : nowMs;
  const fromMs =
    typeof fromUtc === 'number' && Number.isFinite(fromUtc)
      ? fromUtc
      : toMs - 24 * 60 * 60 * 1000;
  return {
    fromDate: new Date(fromMs),
    toDate: new Date(toMs),
  };
}
