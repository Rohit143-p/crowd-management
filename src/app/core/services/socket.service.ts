import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, inject } from '@angular/core';
import { Socket, io } from 'socket.io-client';
import { catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../config/api-endpoints';
import { CrowdAlertEvent, LiveOccupancyEvent } from '../models/socket.models';
import { normalizeAlertEvent, normalizeLiveOccupancyEvent } from '../utils/api-normalizer';
import { AlertStateService } from './alert-state.service';
import { AuthService } from './auth.service';
import { DemoDataService } from './demo-data.service';
import { SiteService } from './site.service';

interface AlertsSyncResponse {
  alerts: CrowdAlertEvent[];
  zones: LiveOccupancyEvent[];
}

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly alertState = inject(AlertStateService);
  private readonly authService = inject(AuthService);
  private readonly demoData = inject(DemoDataService);
  private readonly siteService = inject(SiteService);

  private socket: Socket | null = null;
  private demoTimerId: ReturnType<typeof setInterval> | null = null;
  private dbSyncTimerId: ReturnType<typeof setInterval> | null = null;
  private demoTick = 0;

  connect(): void {
    if (this.authService.isDemoMode()) {
      this.startDemoSimulation();
      return;
    }

    if (!environment.socketUrl) {
      this.startDatabaseSync();
      return;
    }

    if (this.socket?.connected) {
      return;
    }

    this.disconnect(false);
    this.alertState.setConnectionStatus('connecting');

    const token = this.authService.getAccessToken();
    this.socket = io(environment.socketUrl, {
      transports: ['websocket', 'polling'],
      ...(token ? { auth: { token } } : {}),
    });

    this.socket.on('connect', () => {
      this.alertState.setConnectionStatus('connected');
    });

    this.socket.on('disconnect', () => {
      this.alertState.setConnectionStatus('disconnected');
    });

    this.socket.on('connect_error', () => {
      this.alertState.setConnectionStatus('error');
    });

    this.socket.on('alert', (data: unknown) => {
      this.alertState.pushAlert(normalizeAlertEvent(data));
    });

    this.socket.on('live_occupancy', (data: unknown) => {
      this.alertState.pushLiveOccupancy(normalizeLiveOccupancyEvent(data));
    });
  }

  refreshFromDatabase(): void {
    if (this.authService.isDemoMode()) {
      return;
    }
    const siteId = this.siteService.selectedSiteId();
    if (!siteId) {
      return;
    }

    this.http
      .get<AlertsSyncResponse>(`${API_ENDPOINTS.alerts.base}?siteId=${encodeURIComponent(siteId)}`)
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (!res) {
          this.alertState.setConnectionStatus('error');
          return;
        }
        this.alertState.setConnectionStatus('connected');
        this.alertState.setAlerts(res.alerts ?? []);
        this.alertState.setZoneOccupancy(res.zones ?? []);
      });
  }

  markAllRead(): void {
    this.alertState.markAllRead();
    if (this.authService.isDemoMode()) {
      return;
    }
    const siteId = this.siteService.selectedSiteId();
    this.http
      .patch(API_ENDPOINTS.alerts.base, { siteId })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  clearAlerts(): void {
    this.alertState.clearAlerts();
    if (this.authService.isDemoMode()) {
      return;
    }
    const siteId = this.siteService.selectedSiteId();
    this.http
      .delete(`${API_ENDPOINTS.alerts.base}?siteId=${encodeURIComponent(siteId)}`)
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  disconnect(resetState = true): void {
    if (this.demoTimerId !== null) {
      clearInterval(this.demoTimerId);
      this.demoTimerId = null;
    }

    if (this.dbSyncTimerId !== null) {
      clearInterval(this.dbSyncTimerId);
      this.dbSyncTimerId = null;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }

    if (resetState) {
      this.alertState.reset();
    } else {
      this.alertState.setConnectionStatus('disconnected');
    }
  }

  ngOnDestroy(): void {
    this.disconnect(false);
  }

  private startDatabaseSync(): void {
    if (this.dbSyncTimerId !== null) {
      this.refreshFromDatabase();
      return;
    }

    this.alertState.setConnectionStatus('connecting');
    this.refreshFromDatabase();
    this.dbSyncTimerId = setInterval(() => {
      this.refreshFromDatabase();
    }, 15_000);
  }

  private startDemoSimulation(): void {
    if (this.demoTimerId !== null) {
      return;
    }

    this.alertState.setConnectionStatus('demo');
    // Seed initial zone occupancy and first alert so the UI immediately reflects live streams
    this.alertState.pushLiveOccupancy(this.demoData.createSimulatedOccupancy(1));
    this.alertState.pushLiveOccupancy(this.demoData.createSimulatedOccupancy(2));
    this.alertState.pushAlert(this.demoData.createSimulatedAlert(1));

    this.demoTimerId = setInterval(() => {
      this.demoTick += 1;
      this.alertState.pushLiveOccupancy(this.demoData.createSimulatedOccupancy(this.demoTick));
      if (this.demoTick % 2 === 0) {
        this.alertState.pushAlert(this.demoData.createSimulatedAlert(this.demoTick));
      }
    }, 6500);
  }
}
