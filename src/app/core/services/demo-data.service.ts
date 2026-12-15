import { Injectable } from '@angular/core';
import {
  AnalyticsQueryParams,
  CrowdEntryRecord,
  DemographicsAnalytics,
  DemographicsPoint,
  DwellSummary,
  EntryExitQueryParams,
  FootfallSummary,
  OccupancyAnalytics,
  OccupancyPoint,
  PaginatedEntriesResponse,
} from '../models/analytics.models';
import { CrowdAlertEvent, LiveOccupancyEvent } from '../models/socket.models';
import { formatDwellDuration } from '../utils/api-normalizer';

const SAMPLE_NAMES: Array<{ name: string; gender: CrowdEntryRecord['gender'] }> = [
  { name: 'Aarav Sharma', gender: 'Male' },
  { name: 'Priya Nair', gender: 'Female' },
  { name: 'Rohan Mehta', gender: 'Male' },
  { name: 'Ananya Verma', gender: 'Female' },
  { name: 'Vikram Patel', gender: 'Male' },
  { name: 'Sneha Iyer', gender: 'Female' },
  { name: 'Karthik Rao', gender: 'Male' },
  { name: 'Meera Krishnan', gender: 'Female' },
  { name: 'Siddharth Joshi', gender: 'Male' },
  { name: 'Divya Menon', gender: 'Female' },
  { name: 'Arjun Kapoor', gender: 'Male' },
  { name: 'Neha Kulkarni', gender: 'Female' },
  { name: 'Rahul Deshmukh', gender: 'Male' },
  { name: 'Kavya Reddy', gender: 'Female' },
  { name: 'Aditya Bansal', gender: 'Male' },
  { name: 'Pooja Bhatia', gender: 'Female' },
  { name: 'Nikhil Malhotra', gender: 'Male' },
  { name: 'Shruti Chatterjee', gender: 'Female' },
  { name: 'Pranav Sinha', gender: 'Male' },
  { name: 'Riya Sengupta', gender: 'Female' },
  { name: 'Manish Tiwari', gender: 'Male' },
  { name: 'Ishita Saxena', gender: 'Female' },
  { name: 'Varun Khanna', gender: 'Male' },
  { name: 'Tanvi Agarwal', gender: 'Female' },
  { name: 'Devansh Gupta', gender: 'Male' },
  { name: 'Nandini Bose', gender: 'Female' },
  { name: 'Harsh Vardhan', gender: 'Male' },
  { name: 'Aditi Kulkarni', gender: 'Female' },
];

const SAMPLE_ZONES = ['Main Atrium', 'North Gate', 'Food Court', 'Tech Wing', 'East Concourse'];

@Injectable({ providedIn: 'root' })
export class DemoDataService {
  private readonly allEntries: CrowdEntryRecord[] = this.buildDemoEntries();

  createEntry(payload: {
    visitorName: string;
    gender: CrowdEntryRecord['gender'];
    zoneName?: string;
  }): CrowdEntryRecord {
    const record: CrowdEntryRecord = {
      id: `demo-visit-${Date.now()}`,
      visitorName: payload.visitorName,
      gender: payload.gender,
      entryTime: new Date().toISOString(),
      exitTime: null,
      dwellSeconds: null,
      dwellFormatted: 'In Venue',
      zone: payload.zoneName || 'Main Atrium',
      status: 'Inside',
    };
    this.allEntries.unshift(record);
    return record;
  }

  markVisitorExit(entryId: string): CrowdEntryRecord | null {
    const existing = this.allEntries.find((item) => item.id === entryId);
    if (!existing) {
      return null;
    }
    if (existing.status === 'Exited') {
      return existing;
    }
    const now = Date.now();
    const entryMs = Date.parse(existing.entryTime) || now;
    const dwellSeconds = Math.max(1, Math.round((now - entryMs) / 1000));
    existing.exitTime = new Date(now).toISOString();
    existing.dwellSeconds = dwellSeconds;
    existing.dwellFormatted = formatDwellDuration(dwellSeconds);
    existing.status = 'Exited';
    return { ...existing };
  }

  getDwellSummary(params: AnalyticsQueryParams): DwellSummary {
    const baseSeconds = params.preset === '7d' ? 2860 : params.preset === '24h' ? 2490 : 2538;
    return {
      averageDwellSeconds: baseSeconds,
      formattedDwell: formatDwellDuration(baseSeconds),
      comparison: {
        deltaPercent: 6.4,
        direction: 'up',
        label: 'vs yesterday',
      },
    };
  }

  getFootfallSummary(params: AnalyticsQueryParams): FootfallSummary {
    const totalFootfall = params.preset === '7d' ? 18420 : params.preset === '24h' ? 3184 : 2847;
    return {
      totalFootfall,
      comparison: {
        deltaPercent: 12.8,
        direction: 'up',
        label: 'vs yesterday',
      },
    };
  }

  getOccupancyAnalytics(params: AnalyticsQueryParams): OccupancyAnalytics {
    const pointCount = params.preset === '7d' ? 14 : 12;
    const span = Math.max(3600_000, params.toUtc - params.fromUtc);
    const step = span / pointCount;
    const series: OccupancyPoint[] = [];
    const wave = [145, 210, 320, 415, 488, 534, 512, 468, 558, 602, 540, 476, 430, 482];

    for (let i = 0; i < pointCount; i++) {
      const ts = Math.round(params.fromUtc + step * (i + 1));
      const date = new Date(ts);
      const label =
        params.preset === '7d'
          ? date.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit' })
          : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      series.push({
        timestamp: ts,
        label,
        occupancy: wave[i % wave.length],
      });
    }

    return {
      currentOccupancy: series[series.length - 1]?.occupancy ?? 482,
      capacity: 850,
      comparison: {
        deltaPercent: 8.2,
        direction: 'up',
        label: 'vs yesterday',
      },
      series,
    };
  }

  getDemographicsAnalytics(params: AnalyticsQueryParams): DemographicsAnalytics {
    const pointCount = params.preset === '7d' ? 14 : 12;
    const span = Math.max(3600_000, params.toUtc - params.fromUtc);
    const step = span / pointCount;
    const series: DemographicsPoint[] = [];
    const maleWave = [82, 118, 178, 232, 268, 294, 280, 255, 304, 328, 295, 260, 235, 262];
    const femaleWave = [63, 92, 142, 183, 220, 240, 232, 213, 254, 274, 245, 216, 195, 220];

    for (let i = 0; i < pointCount; i++) {
      const ts = Math.round(params.fromUtc + step * (i + 1));
      const date = new Date(ts);
      const label =
        params.preset === '7d'
          ? date.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit' })
          : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      series.push({
        timestamp: ts,
        label,
        male: maleWave[i % maleWave.length],
        female: femaleWave[i % femaleWave.length],
      });
    }

    const maleTotal = series.reduce((sum, p) => sum + p.male, 0);
    const femaleTotal = series.reduce((sum, p) => sum + p.female, 0);

    return {
      maleTotal,
      femaleTotal,
      otherTotal: Math.round((maleTotal + femaleTotal) * 0.02),
      series,
    };
  }

  getPaginatedEntries(params: EntryExitQueryParams): PaginatedEntriesResponse {
    const search = (params.search ?? '').trim().toLowerCase();
    const filtered = this.allEntries.filter((entry) => {
      if (search && !entry.visitorName.toLowerCase().includes(search) && !(entry.zone ?? '').toLowerCase().includes(search)) {
        return false;
      }
      if (params.gender && params.gender !== 'all' && entry.gender.toLowerCase() !== params.gender) {
        return false;
      }
      if (params.status && params.status !== 'all') {
        if (params.status === 'inside' && entry.status !== 'Inside') return false;
        if (params.status === 'exited' && entry.status !== 'Exited') return false;
      }
      return true;
    });

    const totalRecords = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / params.pageSize));
    const safePage = Math.min(Math.max(1, params.pageNumber), totalPages);
    const start = (safePage - 1) * params.pageSize;

    return {
      records: filtered.slice(start, start + params.pageSize),
      totalRecords,
      pageNumber: safePage,
      pageSize: params.pageSize,
      totalPages,
    };
  }

  createSimulatedAlert(tick: number): CrowdAlertEvent {
    const zones = ['North Gate', 'Main Atrium', 'Food Court', 'East Concourse', 'VIP Lounge'];
    const severities: CrowdAlertEvent['severity'][] = ['medium', 'high', 'info', 'critical', 'low'];
    const actions: Array<'entry' | 'exit'> = ['entry', 'exit'];
    const zone = zones[tick % zones.length];
    const severity = severities[tick % severities.length];
    const actionType = actions[tick % actions.length];
    const visitor = SAMPLE_NAMES[tick % SAMPLE_NAMES.length].name;

    return {
      id: `demo-alert-${Date.now()}-${tick}`,
      actionType,
      zone,
      site: 'Kloudspot Demo Venue',
      severity,
      visitorName: visitor,
      message:
        severity === 'critical' || severity === 'high'
          ? `High density threshold alert on ${actionType} at ${zone}`
          : `Visitor ${actionType} logged at ${zone}`,
      timestamp: new Date().toISOString(),
      read: false,
    };
  }

  createSimulatedOccupancy(tick: number): LiveOccupancyEvent {
    const zones = ['Main Atrium', 'North Gate', 'Food Court', 'Tech Wing'];
    const zone = zones[tick % zones.length];
    const delta = (tick % 3 === 0 ? 1 : -1) * ((tick % 5) + 2);
    const zoneOccupancy = Math.max(40, 125 + delta * 3);
    const totalOccupancy = Math.max(380, 482 + delta * 4);

    return {
      siteId: 'site-main',
      site: 'Kloudspot Demo Venue',
      zone,
      floor: `Level ${(tick % 3) + 1}`,
      occupancy: zoneOccupancy,
      totalOccupancy,
      capacity: 850,
      timestamp: new Date().toISOString(),
    };
  }

  private buildDemoEntries(): CrowdEntryRecord[] {
    const now = Date.now();
    return SAMPLE_NAMES.map((person, index) => {
      const entryOffsetMin = 20 + index * 17;
      const entryMs = now - entryOffsetMin * 60_000;
      const isInside = index < 8 || index % 5 === 0;
      const dwellSeconds = isInside ? null : 900 + ((index * 420) % 4500);
      const exitMs = dwellSeconds !== null ? entryMs + dwellSeconds * 1000 : null;

      return {
        id: `demo-visit-${index + 1}`,
        visitorName: person.name,
        gender: person.gender,
        entryTime: new Date(entryMs).toISOString(),
        exitTime: exitMs ? new Date(exitMs).toISOString() : null,
        dwellSeconds,
        dwellFormatted: isInside ? 'In Venue' : formatDwellDuration(dwellSeconds),
        zone: SAMPLE_ZONES[index % SAMPLE_ZONES.length],
        status: isInside ? 'Inside' : 'Exited',
      };
    });
  }
}
