import {
  CrowdEntryRecord,
  DemographicsAnalytics,
  DemographicsPoint,
  DwellSummary,
  FootfallSummary,
  KpiComparison,
  OccupancyAnalytics,
  OccupancyPoint,
  PaginatedEntriesResponse,
  SiteInfo,
  SiteZone,
} from '../models/analytics.models';
import { AuthSession, AuthUser } from '../models/auth.models';
import { AlertSeverity, CrowdAlertEvent, LiveOccupancyEvent } from '../models/socket.models';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unwrapPayload(raw: unknown): JsonRecord {
  if (!isRecord(raw)) {
    return {};
  }
  const nested = raw['data'];
  if (isRecord(nested)) {
    return nested;
  }
  return raw;
}

function parseOptionalNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function pickNumber(obj: JsonRecord, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const parsed = parseOptionalNumber(obj[key]);
    if (parsed !== null) {
      return parsed;
    }
  }
  return fallback;
}

function pickString(obj: JsonRecord, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim() !== '') {
      return val;
    }
  }
  return fallback;
}

function pickArray(obj: JsonRecord, keys: string[]): unknown[] {
  for (const key of keys) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val;
    }
  }
  return [];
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

export function formatTimeLabel(input: unknown): { timestamp: number; label: string } {
  let ms = Date.now();
  if (typeof input === 'number' && Number.isFinite(input)) {
    ms = input < 1e12 ? input * 1000 : input;
  } else if (typeof input === 'string' && input.trim() !== '') {
    const asNumber = Number(input);
    if (Number.isFinite(asNumber)) {
      ms = asNumber < 1e12 ? asNumber * 1000 : asNumber;
    } else {
      const parsed = Date.parse(input);
      if (Number.isFinite(parsed)) {
        ms = parsed;
      }
    }
  }
  const date = new Date(ms);
  const label = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return { timestamp: ms, label };
}

function normalizeComparison(obj: JsonRecord, defaultLabel = 'vs yesterday'): KpiComparison {
  const compObj = isRecord(obj['comparison']) ? obj['comparison'] : obj;
  const deltaRaw = pickNumber(
    compObj,
    ['deltaPercent', 'percentChange', 'changePercent', 'change', 'diffPercent', 'trend'],
    0,
  );
  const directionStr = pickString(compObj, ['direction', 'trendDirection']).toLowerCase();
  let direction: KpiComparison['direction'] = 'neutral';
  if (directionStr === 'up' || deltaRaw > 0) {
    direction = 'up';
  } else if (directionStr === 'down' || deltaRaw < 0) {
    direction = 'down';
  }
  const label = pickString(compObj, ['label', 'comparisonLabel'], defaultLabel);
  return {
    deltaPercent: Math.abs(Math.round(deltaRaw * 10) / 10),
    direction,
    label,
  };
}

export function normalizeAuthSession(raw: unknown, emailInput: string): AuthSession {
  const root = isRecord(raw) ? raw : {};
  const payload = unwrapPayload(raw);

  const token =
    pickString(payload, ['token', 'accessToken', 'access_token', 'jwt']) ||
    pickString(root, ['token', 'accessToken', 'access_token', 'jwt']);

  if (!token) {
    throw new Error('Authentication response did not include an access token.');
  }

  const userObj = isRecord(payload['user'])
    ? payload['user']
    : isRecord(root['user'])
      ? root['user']
      : payload;

  const user: AuthUser = {
    id: pickString(userObj, ['id', '_id', 'userId']) || undefined,
    name: pickString(userObj, ['name', 'fullName', 'username']) || undefined,
    email: pickString(userObj, ['email', 'loginId'], emailInput),
    role: pickString(userObj, ['role', 'userRole']) || 'Operations Stakeholder',
    siteId: pickString(userObj, ['siteId', 'defaultSiteId']) || undefined,
    tenantName: pickString(userObj, ['tenantName', 'organization', 'tenant']) || undefined,
  };

  return { token, user, isDemo: false };
}

export function normalizeDwellSummary(raw: unknown): DwellSummary {
  const payload = unwrapPayload(raw);
  let seconds = pickNumber(payload, [
    'avgDwell',
    'averageDwell',
    'averageDwellTime',
    'avgDwellSeconds',
    'dwellTime',
    'dwell',
    'value',
  ]);
  // If backend returns minutes in a field explicitly named *Minutes
  if (seconds === 0) {
    const minutes = pickNumber(payload, ['avgDwellMinutes', 'averageDwellMinutes', 'dwellMinutes']);
    if (minutes > 0) {
      seconds = minutes * 60;
    }
  }
  return {
    averageDwellSeconds: seconds,
    formattedDwell: formatDwellDuration(seconds),
    comparison: normalizeComparison(payload),
  };
}

export function normalizeFootfallSummary(raw: unknown): FootfallSummary {
  const payload = unwrapPayload(raw);
  const totalFootfall = pickNumber(payload, [
    'footfall',
    'totalFootfall',
    'todayFootfall',
    'count',
    'total',
    'value',
  ]);
  return {
    totalFootfall,
    comparison: normalizeComparison(payload),
  };
}

export function normalizeOccupancyAnalytics(raw: unknown): OccupancyAnalytics {
  const payload = unwrapPayload(raw);
  const rawSeries = Array.isArray(raw)
    ? raw
    : pickArray(payload, ['buckets', 'series', 'timeline', 'history', 'occupancy', 'records', 'items']);

  const series: OccupancyPoint[] = rawSeries
    .filter(isRecord)
    .map((item) => {
      const timeVal = item['utc'] ?? item['timestamp'] ?? item['time'] ?? item['date'] ?? item['bucket'];
      const { timestamp, label } = formatTimeLabel(timeVal);
      const occupancy = pickNumber(item, ['avg', 'occupancy', 'count', 'value', 'total']);
      return {
        timestamp,
        label: pickString(item, ['label'], label),
        occupancy: Math.round(occupancy),
      };
    });

  const lastPoint = series.length > 0 ? series[series.length - 1].occupancy : 0;
  const currentOccupancy = pickNumber(
    payload,
    ['currentOccupancy', 'liveOccupancy', 'current', 'latestOccupancy', 'occupancy'],
    lastPoint,
  );
  const capacityVal = pickNumber(payload, ['capacity', 'maxCapacity'], 0);

  return {
    currentOccupancy: Math.round(currentOccupancy),
    capacity: capacityVal > 0 ? capacityVal : undefined,
    comparison: normalizeComparison(payload),
    series,
  };
}

export function normalizeDemographicsAnalytics(raw: unknown): DemographicsAnalytics {
  const payload = unwrapPayload(raw);
  const rawSeries = Array.isArray(raw)
    ? raw
    : pickArray(payload, ['buckets', 'series', 'timeline', 'demographics', 'history', 'records']);

  const series: DemographicsPoint[] = rawSeries
    .filter(isRecord)
    .map((item) => {
      const timeVal = item['utc'] ?? item['timestamp'] ?? item['time'] ?? item['date'] ?? item['bucket'];
      const { timestamp, label } = formatTimeLabel(timeVal);
      const male = Math.round(pickNumber(item, ['male', 'maleCount', 'M']));
      const female = Math.round(pickNumber(item, ['female', 'femaleCount', 'F']));
      const other = Math.round(pickNumber(item, ['other', 'otherCount']));
      return {
        timestamp,
        label: pickString(item, ['label'], label),
        male,
        female,
        other: other > 0 ? other : undefined,
      };
    });

  const seriesMaleSum = series.reduce((sum, pt) => sum + pt.male, 0);
  const seriesFemaleSum = series.reduce((sum, pt) => sum + pt.female, 0);
  const seriesOtherSum = series.reduce((sum, pt) => sum + (pt.other ?? 0), 0);

  const summaryObj = isRecord(payload['summary']) ? payload['summary'] : payload;
  const maleTotal = Math.round(
    pickNumber(summaryObj, ['male', 'maleTotal', 'maleCount'], seriesMaleSum),
  );
  const femaleTotal = Math.round(
    pickNumber(summaryObj, ['female', 'femaleTotal', 'femaleCount'], seriesFemaleSum),
  );
  const otherTotal = Math.round(
    pickNumber(summaryObj, ['other', 'otherTotal', 'otherCount'], seriesOtherSum),
  );

  return {
    maleTotal,
    femaleTotal,
    otherTotal,
    series,
  };
}

function normalizeGender(val: string): CrowdEntryRecord['gender'] {
  const lower = val.trim().toLowerCase();
  if (lower === 'male' || lower === 'm') return 'Male';
  if (lower === 'female' || lower === 'f') return 'Female';
  return 'Other';
}

function formatIsoOrTimestamp(val: unknown): string | null {
  if (val === null || val === undefined || val === '') {
    return null;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const ms = val < 1e12 ? val * 1000 : val;
    return new Date(ms).toISOString();
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      const ms = num < 1e12 ? num * 1000 : num;
      return new Date(ms).toISOString();
    }
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : trimmed;
  }
  return null;
}

export function normalizePaginatedEntries(
  raw: unknown,
  fallbackPage: number,
  fallbackSize: number,
): PaginatedEntriesResponse {
  const payload = unwrapPayload(raw);
  const rawList = Array.isArray(raw)
    ? raw
    : pickArray(payload, ['records', 'entries', 'items', 'data', 'rows', 'results']);

  const records: CrowdEntryRecord[] = rawList.filter(isRecord).map((item, idx) => {
    const entryIso =
      formatIsoOrTimestamp(item['entryTime'] ?? item['entryUtc'] ?? item['entry'] ?? item['checkIn']) ??
      new Date().toISOString();
    const exitIso = formatIsoOrTimestamp(
      item['exitTime'] ?? item['exitUtc'] ?? item['exit'] ?? item['checkOut'],
    );
    const dwellMinutesRaw = parseOptionalNumber(item['dwellMinutes']);
    const dwellRaw = parseOptionalNumber(
      item['dwell'] ?? item['dwellTime'] ?? item['dwellSeconds'],
    );
    const dwellSeconds =
      dwellRaw !== null
        ? Math.round(dwellRaw)
        : dwellMinutesRaw !== null
          ? Math.round(dwellMinutesRaw * 60)
          : exitIso
            ? Math.max(0, Math.round((Date.parse(exitIso) - Date.parse(entryIso)) / 1000))
            : null;

    const statusStr = pickString(item, ['status']).toLowerCase();
    const isInside = statusStr === 'inside' || exitIso === null;

    return {
      id: pickString(item, ['id', '_id', 'visitId', 'personId'], `entry-${fallbackPage}-${idx}`),
      visitorName: pickString(
        item,
        ['visitorName', 'personName', 'name', 'visitor'],
        `Visitor #${(fallbackPage - 1) * fallbackSize + idx + 1}`,
      ),
      gender: normalizeGender(pickString(item, ['gender', 'sex'], 'other')),
      entryTime: entryIso,
      exitTime: exitIso,
      dwellSeconds,
      dwellFormatted: isInside && dwellSeconds === null ? 'In Venue' : formatDwellDuration(dwellSeconds),
      zone: pickString(item, ['zone', 'zoneName', 'area']) || undefined,
      status: isInside ? 'Inside' : 'Exited',
    };
  });

  const totalRecords = pickNumber(
    payload,
    ['totalRecords', 'totalCount', 'total', 'count'],
    records.length,
  );
  const pageNumber = pickNumber(payload, ['pageNumber', 'page', 'currentPage'], fallbackPage);
  const pageSize = pickNumber(payload, ['pageSize', 'limit', 'size'], fallbackSize);
  const totalPages = pickNumber(
    payload,
    ['totalPages', 'pages'],
    Math.max(1, Math.ceil(totalRecords / Math.max(1, pageSize))),
  );

  return {
    records,
    totalRecords,
    pageNumber,
    pageSize,
    totalPages,
  };
}

export function normalizeSites(raw: unknown): SiteInfo[] {
  const payload = unwrapPayload(raw);
  const rawList = Array.isArray(raw)
    ? raw
    : pickArray(payload, ['sites', 'records', 'items', 'data']);

  return rawList
    .filter(isRecord)
    .map((item): SiteInfo | null => {
      const siteId = pickString(item, ['siteId', 'id', '_id']);
      if (!siteId) return null;
      const rawZones = pickArray(item, ['zones']);
      const zones: SiteZone[] = rawZones
        .filter(isRecord)
        .map((z): SiteZone | null => {
          const zoneId = pickString(z, ['zoneId', 'id', '_id']);
          const name = pickString(z, ['name', 'zoneName'], zoneId);
          if (!zoneId) return null;
          return {
            zoneId,
            name,
            securityLevel: pickString(z, ['securityLevel', 'severity']) || undefined,
          };
        })
        .filter((z): z is SiteZone => z !== null);

      return {
        siteId,
        name: pickString(item, ['name', 'siteName'], siteId),
        city: pickString(item, ['city']) || undefined,
        country: pickString(item, ['country']) || undefined,
        timezone: pickString(item, ['timezone']) || undefined,
        zones,
      };
    })
    .filter((site): site is SiteInfo => site !== null);
}

function normalizeSeverity(val: string): AlertSeverity {
  const lower = val.trim().toLowerCase();
  if (lower === 'critical' || lower === 'high' || lower === 'medium' || lower === 'low') {
    return lower;
  }
  if (lower === 'warning' || lower === 'warn') return 'medium';
  if (lower === 'error' || lower === 'danger') return 'high';
  return 'info';
}

export function normalizeAlertEvent(raw: unknown): CrowdAlertEvent {
  const payload = isRecord(raw) ? raw : {};
  const actionType = pickString(payload, ['actionType', 'action', 'type', 'eventType'], 'entry');
  const zone = pickString(payload, ['zone', 'zoneName', 'floor', 'area'], 'Main Zone');
  const site = pickString(payload, ['site', 'siteName', 'siteId'], 'Primary Venue');
  const severity = normalizeSeverity(pickString(payload, ['severity', 'level'], 'info'));
  const visitorName = pickString(payload, ['visitorName', 'personName', 'name']) || undefined;
  const message =
    pickString(payload, ['message', 'description', 'title']) ||
    `${actionType.toUpperCase()} detected in ${zone} (${site})`;
  const timestamp =
    formatIsoOrTimestamp(payload['timestamp'] ?? payload['utc'] ?? payload['createdAt']) ??
    new Date().toISOString();

  return {
    id: pickString(payload, ['id', 'alertId'], `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    actionType,
    zone,
    site,
    severity,
    message,
    visitorName,
    timestamp,
    read: false,
  };
}

export function normalizeLiveOccupancyEvent(raw: unknown): LiveOccupancyEvent {
  const payload = isRecord(raw) ? raw : {};
  const occupancy = Math.round(
    pickNumber(payload, ['occupancy', 'liveOccupancy', 'count', 'siteOccupancy', 'value']),
  );
  const totalRaw = pickNumber(payload, ['totalOccupancy', 'siteOccupancy', 'venueOccupancy'], -1);
  const capacityRaw = pickNumber(payload, ['capacity', 'maxCapacity'], -1);

  return {
    siteId: pickString(payload, ['siteId']) || undefined,
    site: pickString(payload, ['site', 'siteName']) || undefined,
    zone: pickString(payload, ['zone', 'zoneName', 'floor', 'area'], 'Main Floor'),
    floor: pickString(payload, ['floor', 'floorName']) || undefined,
    occupancy,
    totalOccupancy: totalRaw >= 0 ? Math.round(totalRaw) : undefined,
    capacity: capacityRaw > 0 ? Math.round(capacityRaw) : undefined,
    timestamp:
      formatIsoOrTimestamp(payload['timestamp'] ?? payload['utc']) ?? new Date().toISOString(),
  };
}
