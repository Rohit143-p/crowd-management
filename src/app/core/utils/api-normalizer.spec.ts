import {
  formatDwellDuration,
  normalizeAlertEvent,
  normalizeAuthSession,
  normalizeDemographicsAnalytics,
  normalizeDwellSummary,
  normalizeFootfallSummary,
  normalizeLiveOccupancyEvent,
  normalizeOccupancyAnalytics,
  normalizePaginatedEntries,
  normalizeSites,
} from './api-normalizer';

describe('api-normalizer', () => {
  it('formats dwell durations into readable strings', () => {
    expect(formatDwellDuration(null)).toBe('--');
    expect(formatDwellDuration(45)).toBe('45s');
    expect(formatDwellDuration(135)).toBe('2m 15s');
    expect(formatDwellDuration(3780)).toBe('1h 3m');
  });

  it('normalizes auth login payload with nested token and user', () => {
    const session = normalizeAuthSession(
      {
        data: {
          accessToken: 'jwt-123',
          user: { name: 'Shreyas', email: 'shreyas@kloudspot.com', role: 'Admin' },
        },
      },
      'fallback@kloudspot.com',
    );
    expect(session.token).toBe('jwt-123');
    expect(session.user.name).toBe('Shreyas');
    expect(session.user.email).toBe('shreyas@kloudspot.com');
  });

  it('normalizes dwell, footfall, occupancy, and demographics responses', () => {
    const dwell = normalizeDwellSummary({ avgDwellSeconds: 1860, deltaPercent: 5.5, direction: 'up' });
    expect(dwell.formattedDwell).toBe('31m 0s');
    expect(dwell.comparison.direction).toBe('up');

    const footfall = normalizeFootfallSummary({ footfall: 1420, changePercent: -3.2 });
    expect(footfall.totalFootfall).toBe(1420);
    expect(footfall.comparison.direction).toBe('down');
    expect(footfall.comparison.deltaPercent).toBe(3.2);

    const occupancy = normalizeOccupancyAnalytics({
      currentOccupancy: 310,
      buckets: [
        { utc: 1700000000000, avg: 220 },
        { utc: 1700003600000, avg: 310 },
      ],
    });
    expect(occupancy.currentOccupancy).toBe(310);
    expect(occupancy.series.length).toBe(2);

    const demographics = normalizeDemographicsAnalytics({
      buckets: [
        { utc: 1700000000000, male: 120, female: 95 },
        { utc: 1700003600000, male: 140, female: 110 },
      ],
    });
    expect(demographics.maleTotal).toBe(260);
    expect(demographics.femaleTotal).toBe(205);
  });

  it('normalizes paginated entries and detects still-inside visitors', () => {
    const result = normalizePaginatedEntries(
      {
        totalRecords: 2,
        pageNumber: 1,
        pageSize: 10,
        records: [
          {
            visitorName: 'Aarav',
            gender: 'male',
            entryTime: '2026-12-15T10:00:00.000Z',
            exitTime: null,
          },
          {
            visitorName: 'Priya',
            gender: 'female',
            entryTime: '2026-12-15T09:00:00.000Z',
            exitTime: '2026-12-15T09:45:00.000Z',
          },
        ],
      },
      1,
      10,
    );
    expect(result.totalRecords).toBe(2);
    expect(result.records[0].status).toBe('Inside');
    expect(result.records[0].dwellFormatted).toBe('In Venue');
    expect(result.records[1].status).toBe('Exited');
    expect(result.records[1].dwellFormatted).toBe('45m 0s');
  });

  it('normalizes Socket.IO alert and live_occupancy payloads', () => {
    const alert = normalizeAlertEvent({
      actionType: 'entry',
      zone: 'North Gate',
      site: 'HQ',
      severity: 'high',
    });
    expect(alert.zone).toBe('North Gate');
    expect(alert.severity).toBe('high');
    expect(alert.read).toBe(false);

    const live = normalizeLiveOccupancyEvent({
      zone: 'Atrium',
      occupancy: 142,
      totalOccupancy: 495,
    });
    expect(live.zone).toBe('Atrium');
    expect(live.occupancy).toBe(142);
    expect(live.totalOccupancy).toBe(495);
  });

  it('normalizes Swagger dwellMinutes and site list payloads', () => {
    const entries = normalizePaginatedEntries(
      {
        totalRecords: 1,
        pageNumber: 1,
        pageSize: 10,
        records: [
          {
            personId: 'p-1',
            personName: 'Steve Haley',
            gender: 'male',
            zoneName: 'Dubai Mall MEDIUM Zone',
            entryUtc: 1797340000000,
            exitUtc: 1797340930000,
            dwellMinutes: 15.5,
          },
        ],
      },
      1,
      10,
    );
    expect(entries.records[0].dwellSeconds).toBe(930);
    expect(entries.records[0].dwellFormatted).toBe('15m 30s');
    expect(entries.records[0].zone).toBe('Dubai Mall MEDIUM Zone');

    const sites = normalizeSites([
      {
        siteId: '8bd0d580-fdac-44a4-a6e4-367253099c4e',
        name: 'Dubai Mall',
        city: 'Dubai',
        country: 'UAE',
        zones: [
          {
            zoneId: 'z-1',
            name: 'Dubai Mall HIGH Zone',
            securityLevel: 'high',
          },
        ],
      },
    ]);
    expect(sites.length).toBe(1);
    expect(sites[0].name).toBe('Dubai Mall');
    expect(sites[0].zones[0].zoneId).toBe('z-1');
  });
});
