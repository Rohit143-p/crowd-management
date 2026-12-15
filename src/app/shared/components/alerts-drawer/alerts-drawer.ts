import { CommonModule, DatePipe } from '@angular/common';
import { Component, HostListener, input, output } from '@angular/core';
import { CrowdAlertEvent } from '../../../core/models/socket.models';

@Component({
  selector: 'app-alerts-drawer',
  standalone: true,
  imports: [CommonModule, DatePipe],
  templateUrl: './alerts-drawer.html',
  styleUrl: './alerts-drawer.scss',
})
export class AlertsDrawerComponent {
  readonly open = input(false);
  readonly alerts = input<CrowdAlertEvent[]>([]);
  readonly unreadCount = input(0);

  readonly closed = output<void>();
  readonly markAllRead = output<void>();
  readonly clearAll = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  severityClass(severity: CrowdAlertEvent['severity']): string {
    switch (severity) {
      case 'critical':
      case 'high':
        return 'cms-badge-danger';
      case 'medium':
        return 'cms-badge-warning';
      case 'low':
        return 'cms-badge-success';
      default:
        return 'cms-badge-info';
    }
  }
}
