import { CommonModule, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CrowdEntryRecord,
  EntryExitQueryParams,
  TimeRangePreset,
} from '../../core/models/analytics.models';
import { AnalyticsService } from '../../core/services/analytics.service';
import { SiteService } from '../../core/services/site.service';
import { SocketService } from '../../core/services/socket.service';

const FALLBACK_ZONES = ['Main Atrium', 'North Gate', 'Food Court', 'Tech Wing', 'East Concourse'];

@Component({
  selector: 'app-entries',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe],
  templateUrl: './entries.html',
  styleUrl: './entries.scss',
})
export class EntriesComponent {
  private readonly analyticsService = inject(AnalyticsService);
  private readonly siteService = inject(SiteService);
  private readonly socketService = inject(SocketService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly savingEntry = signal(false);
  readonly exitingId = signal<string | null>(null);
  readonly showCheckInForm = signal(false);

  readonly newVisitorName = signal('');
  readonly newVisitorGender = signal<CrowdEntryRecord['gender']>('Male');
  readonly newVisitorZone = signal('');

  readonly records = signal<CrowdEntryRecord[]>([]);
  readonly totalRecords = signal(0);
  readonly totalPages = signal(1);
  readonly pageNumber = signal(1);
  readonly pageSize = signal(10);

  readonly preset = signal<TimeRangePreset>('today');
  readonly searchQuery = signal('');
  readonly genderFilter = signal<'all' | 'male' | 'female' | 'other'>('all');
  readonly statusFilter = signal<'all' | 'inside' | 'exited'>('all');

  readonly availableZones = computed(() => {
    const zones = this.siteService.selectedSite()?.zones ?? [];
    if (zones.length > 0) {
      return zones.map((z) => ({ zoneId: z.zoneId, name: z.name }));
    }
    return FALLBACK_ZONES.map((name) => ({ zoneId: '', name }));
  });

  readonly rangeSummary = computed(() => {
    const total = this.totalRecords();
    if (total === 0) return '0 records';
    const start = (this.pageNumber() - 1) * this.pageSize() + 1;
    const end = Math.min(total, this.pageNumber() * this.pageSize());
    return `Showing ${start}–${end} of ${total} records`;
  });

  readonly visiblePages = computed(() => {
    const total = this.totalPages();
    const current = this.pageNumber();
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    for (let p = start; p <= end; p++) {
      pages.push(p);
    }
    return pages;
  });

  constructor() {
    effect(() => {
      this.siteService.selectedSiteId();
      untracked(() => {
        this.newVisitorZone.set(this.availableZones()[0]?.name ?? 'Main Atrium');
        this.pageNumber.set(1);
        this.fetchEntries();
      });
    });
  }

  toggleCheckInForm(): void {
    this.showCheckInForm.update((open) => !open);
    if (!this.newVisitorZone()) {
      this.newVisitorZone.set(this.availableZones()[0]?.name ?? 'Main Atrium');
    }
  }

  submitCheckIn(): void {
    const visitorName = this.newVisitorName().trim();
    if (!visitorName || this.savingEntry()) {
      return;
    }

    const chosenZoneName = this.newVisitorZone() || this.availableZones()[0]?.name || 'Main Atrium';
    const matchedZone = this.availableZones().find((z) => z.name === chosenZoneName);

    this.savingEntry.set(true);
    this.errorMessage.set(null);

    this.analyticsService
      .createEntry({
        siteId: this.siteService.selectedSiteId(),
        zoneId: matchedZone?.zoneId || undefined,
        zoneName: chosenZoneName,
        visitorName,
        gender: this.newVisitorGender(),
      })
      .subscribe({
        next: () => {
          this.newVisitorName.set('');
          this.savingEntry.set(false);
          this.showCheckInForm.set(false);
          this.pageNumber.set(1);
          this.fetchEntries();
          this.socketService.refreshFromDatabase();
        },
        error: () => {
          this.errorMessage.set('Unable to store visitor check-in in Netlify Database.');
          this.savingEntry.set(false);
        },
      });
  }

  markVisitorExit(record: CrowdEntryRecord): void {
    if (record.status === 'Exited' || this.exitingId() === record.id) {
      return;
    }

    this.exitingId.set(record.id);
    this.errorMessage.set(null);

    this.analyticsService.markVisitorExit(record.id).subscribe({
      next: () => {
        this.exitingId.set(null);
        this.fetchEntries();
        this.socketService.refreshFromDatabase();
      },
      error: () => {
        this.errorMessage.set('Unable to record visitor exit in Netlify Database.');
        this.exitingId.set(null);
      },
    });
  }

  applyFilters(): void {
    this.pageNumber.set(1);
    this.fetchEntries();
  }

  onPageSizeChange(size: number | string): void {
    this.pageSize.set(Number(size) || 10);
    this.pageNumber.set(1);
    this.fetchEntries();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.pageNumber()) {
      return;
    }
    this.pageNumber.set(page);
    this.fetchEntries();
  }

  fetchEntries(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    const params = this.buildParams();
    this.analyticsService.getEntryExitRecords(params).subscribe({
      next: (res) => {
        this.records.set(res.records);
        this.totalRecords.set(res.totalRecords);
        this.totalPages.set(res.totalPages);
        this.pageNumber.set(res.pageNumber);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          'Unable to load visitor entry/exit records from the backend API.',
        );
        this.loading.set(false);
      },
    });
  }

  initialsFor(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || 'V';
  }

  private buildParams(): EntryExitQueryParams {
    const now = Date.now();
    let fromUtc: number;
    if (this.preset() === 'today') {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      fromUtc = start.getTime();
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
      pageNumber: this.pageNumber(),
      pageSize: this.pageSize(),
      search: this.searchQuery().trim() || undefined,
      gender: this.genderFilter(),
      status: this.statusFilter(),
    };
  }
}
