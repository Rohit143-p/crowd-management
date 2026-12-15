import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import {
  AnalyticsQueryParams,
  DemographicsAnalytics,
  DwellSummary,
  FootfallSummary,
  OccupancyAnalytics,
  TimeRangePreset,
} from '../../core/models/analytics.models';
import { AlertStateService } from '../../core/services/alert-state.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { SiteService } from '../../core/services/site.service';
import { DemographicsChartComponent } from '../../shared/components/demographics-chart/demographics-chart';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { OccupancyChartComponent } from '../../shared/components/occupancy-chart/occupancy-chart';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    DecimalPipe,
    DatePipe,
    RouterLink,
    KpiCardComponent,
    OccupancyChartComponent,
    DemographicsChartComponent,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class DashboardComponent {
  private readonly analyticsService = inject(AnalyticsService);
  private readonly siteService = inject(SiteService);
  readonly alertState = inject(AlertStateService);

  readonly preset = signal<TimeRangePreset>('today');
  readonly loading = signal(true);
  readonly errorBanner = signal<string | null>(null);

  readonly dwellSummary = signal<DwellSummary | null>(null);
  readonly footfallSummary = signal<FootfallSummary | null>(null);
  readonly occupancyData = signal<OccupancyAnalytics | null>(null);
  readonly demographicsData = signal<DemographicsAnalytics | null>(null);

  readonly liveOccupancyValue = computed(() => {
    const liveEvent = this.alertState.latestOccupancy();
    if (liveEvent) {
      return liveEvent.totalOccupancy ?? liveEvent.occupancy;
    }
    return this.occupancyData()?.currentOccupancy ?? 0;
  });

  readonly liveOccupancySubtitle = computed(() => {
    const liveEvent = this.alertState.latestOccupancy();
    const capacity = liveEvent?.capacity ?? this.occupancyData()?.capacity;
    if (capacity && capacity > 0) {
      const pct = Math.min(100, Math.round((this.liveOccupancyValue() / capacity) * 100));
      return `${pct}% of ${capacity} capacity`;
    }
    if (liveEvent?.zone) {
      return `Latest update: ${liveEvent.zone}`;
    }
    return null;
  });

  readonly hasSocketStream = computed(() => {
    const status = this.alertState.connectionStatus();
    return status === 'connected' || status === 'demo';
  });

  constructor() {
    effect(() => {
      const liveEvent = this.alertState.latestOccupancy();
      if (!liveEvent) return;

      const nextValue = liveEvent.totalOccupancy ?? liveEvent.occupancy;
      const timeLabel = new Date(liveEvent.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      this.occupancyData.update((current) => {
        if (!current) return current;
        const series = [...current.series];
        const ts = Date.parse(liveEvent.timestamp) || Date.now();
        const last = series[series.length - 1];
        if (last && last.label === timeLabel) {
          series[series.length - 1] = { ...last, occupancy: nextValue };
        } else {
          series.push({ timestamp: ts, label: timeLabel, occupancy: nextValue });
          if (series.length > 24) {
            series.shift();
          }
        }
        return {
          ...current,
          currentOccupancy: nextValue,
          series,
        };
      });
    });

    effect(() => {
      this.siteService.selectedSiteId();
      untracked(() => this.loadDashboardData());
    });
  }

  selectPreset(nextPreset: TimeRangePreset): void {
    if (this.preset() === nextPreset) return;
    this.preset.set(nextPreset);
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.loading.set(true);
    this.errorBanner.set(null);

    const params = this.buildQueryParams();
    let failedCount = 0;

    forkJoin({
      dwell: this.analyticsService.getDwellSummary(params).pipe(
        catchError(() => {
          failedCount += 1;
          return of(null);
        }),
      ),
      footfall: this.analyticsService.getFootfallSummary(params).pipe(
        catchError(() => {
          failedCount += 1;
          return of(null);
        }),
      ),
      occupancy: this.analyticsService.getOccupancyAnalytics(params).pipe(
        catchError(() => {
          failedCount += 1;
          return of(null);
        }),
      ),
      demographics: this.analyticsService.getDemographicsAnalytics(params).pipe(
        catchError(() => {
          failedCount += 1;
          return of(null);
        }),
      ),
    }).subscribe({
      next: ({ dwell, footfall, occupancy, demographics }) => {
        this.dwellSummary.set(dwell);
        this.footfallSummary.set(footfall);
        this.occupancyData.set(occupancy);
        this.demographicsData.set(demographics);
        if (failedCount === 4) {
          this.errorBanner.set(
            'Unable to load dashboard analytics from the backend API. Check connectivity or retry.',
          );
        } else if (failedCount > 0) {
          this.errorBanner.set(
            `${failedCount} analytics endpoint(s) could not be reached. Showing available metrics.`,
          );
        }
        this.loading.set(false);
      },
      error: () => {
        this.errorBanner.set('Unexpected error loading dashboard metrics.');
        this.loading.set(false);
      },
    });
  }

  private buildQueryParams(): AnalyticsQueryParams {
    const now = Date.now();
    let fromUtc: number;
    if (this.preset() === 'today') {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      fromUtc = startOfDay.getTime();
    } else if (this.preset() === '24h') {
      fromUtc = now - 24 * 3600_000;
    } else {
      fromUtc = now - 7 * 24 * 3600_000;
    }

    return {
      siteId: this.siteService.selectedSiteId(),
      fromUtc,
      toUtc: now,
      preset: this.preset(),
    };
  }
}
