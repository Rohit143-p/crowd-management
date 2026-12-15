export type TimeRangePreset = 'today' | '24h' | '7d';

export interface AnalyticsQueryParams {
  siteId: string;
  fromUtc: number;
  toUtc: number;
  preset?: TimeRangePreset;
}

export interface KpiComparison {
  deltaPercent: number;
  direction: 'up' | 'down' | 'neutral';
  label: string;
}

export interface DwellSummary {
  averageDwellSeconds: number;
  formattedDwell: string;
  comparison: KpiComparison;
}

export interface FootfallSummary {
  totalFootfall: number;
  comparison: KpiComparison;
}

export interface OccupancyPoint {
  timestamp: number;
  label: string;
  occupancy: number;
}

export interface OccupancyAnalytics {
  currentOccupancy: number;
  capacity?: number;
  comparison: KpiComparison;
  series: OccupancyPoint[];
}

export interface DemographicsPoint {
  timestamp: number;
  label: string;
  male: number;
  female: number;
  other?: number;
}

export interface DemographicsAnalytics {
  maleTotal: number;
  femaleTotal: number;
  otherTotal: number;
  series: DemographicsPoint[];
}

export interface EntryExitQueryParams extends AnalyticsQueryParams {
  pageNumber: number;
  pageSize: number;
  search?: string;
  gender?: 'all' | 'male' | 'female' | 'other';
  status?: 'all' | 'inside' | 'exited';
}

export interface CrowdEntryRecord {
  id: string;
  visitorName: string;
  gender: 'Male' | 'Female' | 'Other';
  entryTime: string;
  exitTime: string | null;
  dwellSeconds: number | null;
  dwellFormatted: string;
  zone?: string;
  status: 'Inside' | 'Exited';
}

export interface SiteZone {
  zoneId: string;
  name: string;
  securityLevel?: 'high' | 'medium' | 'low' | string;
}

export interface SiteInfo {
  siteId: string;
  name: string;
  city?: string;
  country?: string;
  timezone?: string;
  zones: SiteZone[];
}

export interface PaginatedEntriesResponse {
  records: CrowdEntryRecord[];
  totalRecords: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}
