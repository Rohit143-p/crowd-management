import { Injectable, computed, signal } from '@angular/core';
import {
  CrowdAlertEvent,
  LiveOccupancyEvent,
  SocketConnectionState,
} from '../models/socket.models';

const MAX_ALERT_HISTORY = 60;

@Injectable({ providedIn: 'root' })
export class AlertStateService {
  private readonly alertsState = signal<CrowdAlertEvent[]>([]);
  private readonly toastAlertState = signal<CrowdAlertEvent | null>(null);
  private readonly latestOccupancyState = signal<LiveOccupancyEvent | null>(null);
  private readonly zoneOccupancyState = signal<Record<string, LiveOccupancyEvent>>({});
  private readonly connectionState = signal<SocketConnectionState>('disconnected');

  readonly alerts = this.alertsState.asReadonly();
  readonly toastAlert = this.toastAlertState.asReadonly();
  readonly latestOccupancy = this.latestOccupancyState.asReadonly();
  readonly connectionStatus = this.connectionState.asReadonly();

  readonly unreadCount = computed(
    () => this.alertsState().filter((alert) => !alert.read).length,
  );

  readonly zoneOccupancyList = computed(() =>
    Object.values(this.zoneOccupancyState()).sort((a, b) => b.occupancy - a.occupancy),
  );

  setConnectionStatus(status: SocketConnectionState): void {
    this.connectionState.set(status);
  }

  pushAlert(alert: CrowdAlertEvent): void {
    this.alertsState.update((existing) => [alert, ...existing].slice(0, MAX_ALERT_HISTORY));
    this.toastAlertState.set(alert);
  }

  setAlerts(alerts: CrowdAlertEvent[]): void {
    this.alertsState.set(alerts.slice(0, MAX_ALERT_HISTORY));
  }

  dismissToast(): void {
    this.toastAlertState.set(null);
  }

  markAllRead(): void {
    this.alertsState.update((items) => items.map((item) => ({ ...item, read: true })));
  }

  clearAlerts(): void {
    this.alertsState.set([]);
    this.toastAlertState.set(null);
  }

  pushLiveOccupancy(event: LiveOccupancyEvent): void {
    this.latestOccupancyState.set(event);
    const key = event.floor ? `${event.zone} · ${event.floor}` : event.zone;
    this.zoneOccupancyState.update((map) => ({
      ...map,
      [key]: event,
    }));
  }

  setZoneOccupancy(events: LiveOccupancyEvent[]): void {
    const nextMap: Record<string, LiveOccupancyEvent> = {};
    let total = 0;
    for (const event of events) {
      const key = event.floor ? `${event.zone} · ${event.floor}` : event.zone;
      nextMap[key] = event;
      total += event.occupancy;
    }
    this.zoneOccupancyState.set(nextMap);
    if (events.length > 0) {
      const first = events[0];
      this.latestOccupancyState.set({
        ...first,
        totalOccupancy: first.totalOccupancy ?? total,
      });
    } else {
      this.latestOccupancyState.set(null);
    }
  }

  reset(): void {
    this.alertsState.set([]);
    this.toastAlertState.set(null);
    this.latestOccupancyState.set(null);
    this.zoneOccupancyState.set({});
    this.connectionState.set('disconnected');
  }
}
