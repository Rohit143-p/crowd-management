import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../config/api-endpoints';
import { SiteInfo } from '../models/analytics.models';
import { normalizeSites } from '../utils/api-normalizer';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class SiteService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  private readonly sitesState = signal<SiteInfo[]>([]);
  private readonly selectedSiteIdState = signal<string>(
    this.authService.currentUser()?.siteId || environment.defaultSiteId,
  );
  private readonly loadingState = signal(false);

  readonly sites = this.sitesState.asReadonly();
  readonly selectedSiteId = this.selectedSiteIdState.asReadonly();
  readonly loading = this.loadingState.asReadonly();

  readonly selectedSite = computed(
    () => this.sitesState().find((site) => site.siteId === this.selectedSiteIdState()) ?? null,
  );

  loadSites(): void {
    if (this.authService.isDemoMode()) {
      const demoSite: SiteInfo = {
        siteId: environment.defaultSiteId,
        name: this.authService.currentUser()?.tenantName || 'Kloudspot Demo Venue',
        city: 'Bengaluru',
        country: 'India',
        zones: [],
      };
      this.sitesState.set([demoSite]);
      this.selectedSiteIdState.set(demoSite.siteId);
      return;
    }

    if (this.loadingState() || this.sitesState().length > 0) {
      return;
    }

    this.loadingState.set(true);
    this.http
      .get<unknown>(API_ENDPOINTS.sites.list)
      .pipe(
        map((raw) => normalizeSites(raw)),
        catchError(() => of([] as SiteInfo[])),
      )
      .subscribe((sites) => {
        this.loadingState.set(false);
        if (sites.length === 0) {
          return;
        }
        this.sitesState.set(sites);
        const currentId = this.selectedSiteIdState();
        if (!sites.some((s) => s.siteId === currentId)) {
          this.selectedSiteIdState.set(sites[0].siteId);
        }
      });
  }

  selectSite(siteId: string): void {
    if (siteId && siteId !== this.selectedSiteIdState()) {
      this.selectedSiteIdState.set(siteId);
    }
  }

  reset(): void {
    this.sitesState.set([]);
    this.selectedSiteIdState.set(environment.defaultSiteId);
  }
}
