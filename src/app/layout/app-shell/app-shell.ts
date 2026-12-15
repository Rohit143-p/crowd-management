import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AlertStateService } from '../../core/services/alert-state.service';
import { AuthService } from '../../core/services/auth.service';
import { SiteService } from '../../core/services/site.service';
import { SocketService } from '../../core/services/socket.service';
import { AlertsDrawerComponent } from '../../shared/components/alerts-drawer/alerts-drawer';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AlertsDrawerComponent,
  ],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
})
export class AppShellComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly alertState = inject(AlertStateService);
  readonly siteService = inject(SiteService);
  private readonly socketService = inject(SocketService);

  readonly mobileNavOpen = signal(false);
  readonly alertsDrawerOpen = signal(false);

  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const toast = this.alertState.toastAlert();
      if (this.toastTimeoutId !== null) {
        clearTimeout(this.toastTimeoutId);
        this.toastTimeoutId = null;
      }
      if (toast) {
        this.toastTimeoutId = setTimeout(() => {
          this.alertState.dismissToast();
        }, 5000);
      }
    });

    effect(() => {
      this.siteService.selectedSiteId();
      untracked(() => {
        if (!this.authService.isDemoMode() && !environment.socketUrl) {
          this.socketService.refreshFromDatabase();
        }
      });
    });
  }

  ngOnInit(): void {
    this.siteService.loadSites();
    this.socketService.connect();
  }

  ngOnDestroy(): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
    }
    this.socketService.disconnect(false);
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  openAlertsDrawer(): void {
    this.alertsDrawerOpen.set(true);
    this.socketService.markAllRead();
  }

  closeAlertsDrawer(): void {
    this.alertsDrawerOpen.set(false);
  }

  markAllAlertsRead(): void {
    this.socketService.markAllRead();
  }

  clearAllAlerts(): void {
    this.socketService.clearAlerts();
  }

  logout(): void {
    this.socketService.disconnect(true);
    this.siteService.reset();
    this.authService.logout(true);
  }

  connectionLabel(): string {
    switch (this.alertState.connectionStatus()) {
      case 'connected':
        return environment.socketUrl ? 'Live Socket' : 'Netlify DB Live';
      case 'demo':
        return 'Demo Stream';
      case 'connecting':
        return 'Connecting...';
      case 'error':
        return environment.socketUrl ? 'Socket Reconnecting' : 'DB Sync Retrying';
      default:
        return environment.socketUrl ? 'Socket Offline' : 'DB Sync Offline';
    }
  }
}
