import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { Chart } from 'chart.js';
import { OccupancyPoint } from '../../../core/models/analytics.models';
import { ensureChartsRegistered } from '../../charts/chart-setup';

@Component({
  selector: 'app-occupancy-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './occupancy-chart.html',
  styleUrl: './occupancy-chart.scss',
})
export class OccupancyChartComponent implements AfterViewInit, OnDestroy {
  readonly series = input<OccupancyPoint[]>([]);
  readonly loading = input(false);

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('chartCanvas');
  private chart: Chart<'line'> | null = null;
  private viewReady = false;

  constructor() {
    effect(() => {
      const points = this.series();
      const isLoading = this.loading();
      if (!this.viewReady || isLoading) {
        return;
      }
      queueMicrotask(() => this.renderOrUpdateChart(points));
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (!this.loading()) {
      this.renderOrUpdateChart(this.series());
    }
  }

  ngOnDestroy(): void {
    this.destroyChart();
  }

  private renderOrUpdateChart(points: OccupancyPoint[]): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) {
      return;
    }

    ensureChartsRegistered();
    const labels = points.map((p) => p.label);
    const values = points.map((p) => p.occupancy);

    if (this.chart) {
      this.chart.data.labels = labels;
      this.chart.data.datasets[0].data = values;
      this.chart.update('none');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, 'rgba(13, 148, 136, 0.28)');
    gradient.addColorStop(1, 'rgba(13, 148, 136, 0.01)');

    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Occupancy',
            data: values,
            borderColor: '#0d9488',
            backgroundColor: gradient,
            borderWidth: 2.5,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: '#0d9488',
            tension: 0.35,
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748b', maxRotation: 0, autoSkipPadding: 14 },
          },
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { color: '#64748b', precision: 0 },
          },
        },
      },
    });
  }

  private destroyChart(): void {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
  }
}
