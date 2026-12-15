import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { Chart } from 'chart.js';
import { DemographicsAnalytics } from '../../../core/models/analytics.models';
import { ensureChartsRegistered } from '../../charts/chart-setup';

@Component({
  selector: 'app-demographics-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './demographics-chart.html',
  styleUrl: './demographics-chart.scss',
})
export class DemographicsChartComponent implements AfterViewInit, OnDestroy {
  readonly data = input<DemographicsAnalytics | null>(null);
  readonly loading = input(false);

  private readonly timelineCanvas = viewChild<ElementRef<HTMLCanvasElement>>('timelineCanvas');
  private readonly donutCanvas = viewChild<ElementRef<HTMLCanvasElement>>('donutCanvas');

  private lineChart: Chart<'line'> | null = null;
  private donutChart: Chart<'doughnut'> | null = null;
  private viewReady = false;

  readonly malePercent = computed(() => {
    const d = this.data();
    if (!d) return 0;
    const total = d.maleTotal + d.femaleTotal + d.otherTotal;
    return total > 0 ? Math.round((d.maleTotal / total) * 100) : 0;
  });

  readonly femalePercent = computed(() => {
    const d = this.data();
    if (!d) return 0;
    const total = d.maleTotal + d.femaleTotal + d.otherTotal;
    return total > 0 ? Math.round((d.femaleTotal / total) * 100) : 0;
  });

  constructor() {
    effect(() => {
      const current = this.data();
      const isLoading = this.loading();
      if (!this.viewReady || isLoading || !current) {
        return;
      }
      queueMicrotask(() => this.renderCharts(current));
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    const current = this.data();
    if (!this.loading() && current) {
      this.renderCharts(current);
    }
  }

  ngOnDestroy(): void {
    this.lineChart?.destroy();
    this.donutChart?.destroy();
    this.lineChart = null;
    this.donutChart = null;
  }

  private renderCharts(demographics: DemographicsAnalytics): void {
    ensureChartsRegistered();
    this.renderTimeline(demographics);
    this.renderDonut(demographics);
  }

  private renderTimeline(demographics: DemographicsAnalytics): void {
    const canvas = this.timelineCanvas()?.nativeElement;
    if (!canvas) return;

    const labels = demographics.series.map((p) => p.label);
    const maleValues = demographics.series.map((p) => p.male);
    const femaleValues = demographics.series.map((p) => p.female);

    if (this.lineChart) {
      this.lineChart.data.labels = labels;
      this.lineChart.data.datasets[0].data = maleValues;
      this.lineChart.data.datasets[1].data = femaleValues;
      this.lineChart.update('none');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.lineChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Male',
            data: maleValues,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            borderWidth: 2.25,
            pointRadius: 2.5,
            tension: 0.35,
            fill: false,
          },
          {
            label: 'Female',
            data: femaleValues,
            borderColor: '#ec4899',
            backgroundColor: 'rgba(236, 72, 153, 0.12)',
            borderWidth: 2.25,
            pointRadius: 2.5,
            tension: 0.35,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: { usePointStyle: true, boxWidth: 8 },
          },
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

  private renderDonut(demographics: DemographicsAnalytics): void {
    const canvas = this.donutCanvas()?.nativeElement;
    if (!canvas) return;

    const values = [demographics.maleTotal, demographics.femaleTotal];
    const labels = ['Male', 'Female'];
    const colors = ['#2563eb', '#ec4899'];

    if (demographics.otherTotal > 0) {
      values.push(demographics.otherTotal);
      labels.push('Other');
      colors.push('#94a3b8');
    }

    if (this.donutChart) {
      this.donutChart.data.labels = labels;
      this.donutChart.data.datasets[0].data = values;
      this.donutChart.data.datasets[0].backgroundColor = colors;
      this.donutChart.update('none');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    this.donutChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: colors,
            borderWidth: 0,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            cornerRadius: 8,
          },
        },
      },
    });
  }
}
