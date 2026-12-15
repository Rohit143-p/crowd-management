import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { KpiComparison } from '../../../core/models/analytics.models';

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.scss',
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly comparison = input<KpiComparison | null>(null);
  readonly liveBadge = input(false);
  readonly loading = input(false);
}
