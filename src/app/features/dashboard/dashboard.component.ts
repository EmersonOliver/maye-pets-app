import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardData, DashboardDataService } from './dashboard-data.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent {
  readonly todayLabel = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).toLocaleUpperCase('pt-BR');

  dashboardData: DashboardData | null = null;
  dashboardLoading = true;
  dashboardErrorMessage = '';

  constructor(private readonly dashboardService: DashboardDataService) {
    this.loadDashboard();
  }

  get activeClientCount(): number {
    return this.dashboardData?.activeClientCount ?? 0;
  }

  get newClientsThisMonth(): number {
    return this.dashboardData?.newClientsThisMonth ?? 0;
  }

  get petCount(): number {
    return this.dashboardData?.petCount ?? 0;
  }

  get todayAttendanceCount(): number {
    return this.dashboardData?.todayAttendanceCount ?? 0;
  }

  get todayVisitCount(): number {
    return this.dashboardData?.todayVisitCount ?? 0;
  }

  get todayBoardingCount(): number {
    return this.dashboardData?.todayBoardingCount ?? 0;
  }

  get upcomingBookingCount(): number {
    return this.dashboardData?.upcomingBookingCount ?? 0;
  }

  get monthlyRevenue(): number {
    return this.dashboardData?.monthlyRevenue ?? 0;
  }

  get monthlyAttendanceCount(): number {
    return this.dashboardData?.monthlyAttendanceCount ?? 0;
  }

  get averageTicket(): number {
    return this.dashboardData?.averageTicket ?? 0;
  }

  get receivableAmount(): number {
    return this.dashboardData?.receivableAmount ?? 0;
  }

  get hotelInProgressCount(): number {
    return this.dashboardData?.hotelInProgressCount ?? 0;
  }

  get nextBookings(): DashboardData['nextBookings'] {
    return this.dashboardData?.nextBookings ?? [];
  }

  get additionalUpcomingCount(): number {
    return this.dashboardData?.additionalUpcomingCount ?? 0;
  }

  get recentClients(): DashboardData['recentClients'] {
    return this.dashboardData?.recentClients ?? [];
  }

  loadDashboard(): void {
    this.dashboardLoading = true;
    this.dashboardErrorMessage = '';
    this.dashboardService.getDashboard().subscribe({
      next: (data) => this.dashboardData = data,
      error: (error: unknown) => {
        this.dashboardErrorMessage = this.describeError(error);
        this.dashboardLoading = false;
      },
      complete: () => this.dashboardLoading = false
    });
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      return detail
        ? `Não foi possível carregar o dashboard. ${detail}`
        : `Não foi possível carregar o dashboard (HTTP ${error.status}).`;
    }
    return error instanceof Error
      ? `Não foi possível carregar o dashboard. ${error.message}`
      : 'Não foi possível carregar o dashboard.';
  }
}
