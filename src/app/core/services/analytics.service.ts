import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, map, of, throwError } from 'rxjs';
import { API_ENDPOINTS } from '../config/api-endpoints';
import {
  AnalyticsQueryParams,
  CrowdEntryRecord,
  DemographicsAnalytics,
  DwellSummary,
  EntryExitQueryParams,
  FootfallSummary,
  OccupancyAnalytics,
  PaginatedEntriesResponse,
} from '../models/analytics.models';
import {
  normalizeDemographicsAnalytics,
  normalizeDwellSummary,
  normalizeFootfallSummary,
  normalizeOccupancyAnalytics,
  normalizePaginatedEntries,
} from '../utils/api-normalizer';
import { AuthService } from './auth.service';
import { DemoDataService } from './demo-data.service';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly demoData = inject(DemoDataService);

  getDwellSummary(params: AnalyticsQueryParams): Observable<DwellSummary> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.getDwellSummary(params)).pipe(delay(160));
    }
    return this.http
      .post<unknown>(API_ENDPOINTS.analytics.dwell, this.buildBasePayload(params))
      .pipe(map((raw) => normalizeDwellSummary(raw)));
  }

  getFootfallSummary(params: AnalyticsQueryParams): Observable<FootfallSummary> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.getFootfallSummary(params)).pipe(delay(160));
    }
    return this.http
      .post<unknown>(API_ENDPOINTS.analytics.footfall, this.buildBasePayload(params))
      .pipe(map((raw) => normalizeFootfallSummary(raw)));
  }

  getOccupancyAnalytics(params: AnalyticsQueryParams): Observable<OccupancyAnalytics> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.getOccupancyAnalytics(params)).pipe(delay(200));
    }
    return this.http
      .post<unknown>(API_ENDPOINTS.analytics.occupancy, this.buildBasePayload(params))
      .pipe(map((raw) => normalizeOccupancyAnalytics(raw)));
  }

  getDemographicsAnalytics(params: AnalyticsQueryParams): Observable<DemographicsAnalytics> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.getDemographicsAnalytics(params)).pipe(delay(200));
    }
    return this.http
      .post<unknown>(API_ENDPOINTS.analytics.demographics, this.buildBasePayload(params))
      .pipe(map((raw) => normalizeDemographicsAnalytics(raw)));
  }

  getEntryExitRecords(params: EntryExitQueryParams): Observable<PaginatedEntriesResponse> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.getPaginatedEntries(params)).pipe(delay(160));
    }

    const payload = {
      ...this.buildBasePayload(params),
      pageNumber: params.pageNumber,
      pageSize: params.pageSize,
      page: params.pageNumber,
      limit: params.pageSize,
      ...(params.search ? { search: params.search } : {}),
      ...(params.gender && params.gender !== 'all' ? { gender: params.gender } : {}),
      ...(params.status && params.status !== 'all' ? { status: params.status } : {}),
    };

    return this.http
      .post<unknown>(API_ENDPOINTS.analytics.entryExit, payload)
      .pipe(map((raw) => normalizePaginatedEntries(raw, params.pageNumber, params.pageSize)));
  }

  createEntry(payload: {
    siteId: string;
    zoneId?: string;
    zoneName?: string;
    visitorName: string;
    gender: CrowdEntryRecord['gender'];
  }): Observable<CrowdEntryRecord> {
    if (this.authService.isDemoMode()) {
      return of(this.demoData.createEntry(payload)).pipe(delay(120));
    }
    return this.http.post<CrowdEntryRecord>(API_ENDPOINTS.entries.create, payload);
  }

  markVisitorExit(entryId: string): Observable<CrowdEntryRecord> {
    if (this.authService.isDemoMode()) {
      const updated = this.demoData.markVisitorExit(entryId);
      if (!updated) {
        return throwError(() => new Error('Visitor entry not found.'));
      }
      return of(updated).pipe(delay(120));
    }
    return this.http.patch<CrowdEntryRecord>(API_ENDPOINTS.entries.exit(entryId), {});
  }

  private buildBasePayload(params: AnalyticsQueryParams): Record<string, unknown> {
    return {
      siteId: params.siteId,
      fromUtc: params.fromUtc,
      toUtc: params.toUtc,
    };
  }
}
