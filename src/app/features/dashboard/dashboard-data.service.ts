import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

const DASHBOARD_URL = '/api/mayepets/dashboard';

export interface DashboardBooking {
  id: string;
  attendanceId: string;
  dateKey: string;
  dateLabel: string;
  petNames: string;
  clientName: string;
  serviceName: string;
  requestStatus: string;
  icon: string;
  color: string;
}

export interface DashboardRecentClient {
  initials: string;
  name: string;
  pets: string;
  color: string;
}

export interface DashboardData {
  activeClientCount: number;
  newClientsThisMonth: number;
  petCount: number;
  todayAttendanceCount: number;
  todayVisitCount: number;
  todayBoardingCount: number;
  upcomingBookingCount: number;
  monthlyRevenue: number;
  monthlyAttendanceCount: number;
  averageTicket: number;
  receivableAmount: number;
  hotelInProgressCount: number;
  nextBookings: DashboardBooking[];
  additionalUpcomingCount: number;
  recentClients: DashboardRecentClient[];
}

@Injectable({ providedIn: 'root' })
export class DashboardDataService {
  constructor(private readonly http: HttpClient) {}

  getDashboard(): Observable<DashboardData> {
    return this.http.get<unknown>(DASHBOARD_URL).pipe(
      map((response) => this.normalizeDashboard(response))
    );
  }

  private normalizeDashboard(value: unknown): DashboardData {
    const response = this.asRecord(value);
    if (!response) throw new Error('A resposta da API não contém dados válidos do dashboard.');
    if (!Array.isArray(response['nextBookings']) || !Array.isArray(response['recentClients'])) {
      throw new Error('A resposta da API não contém as listas esperadas do dashboard.');
    }

    return {
      activeClientCount: this.requiredNumber(response['activeClientCount'], 'activeClientCount'),
      newClientsThisMonth: this.requiredNumber(response['newClientsThisMonth'], 'newClientsThisMonth'),
      petCount: this.requiredNumber(response['petCount'], 'petCount'),
      todayAttendanceCount: this.requiredNumber(response['todayAttendanceCount'], 'todayAttendanceCount'),
      todayVisitCount: this.requiredNumber(response['todayVisitCount'], 'todayVisitCount'),
      todayBoardingCount: this.requiredNumber(response['todayBoardingCount'], 'todayBoardingCount'),
      upcomingBookingCount: this.requiredNumber(response['upcomingBookingCount'], 'upcomingBookingCount'),
      monthlyRevenue: this.requiredNumber(response['monthlyRevenue'], 'monthlyRevenue'),
      monthlyAttendanceCount: this.requiredNumber(response['monthlyAttendanceCount'], 'monthlyAttendanceCount'),
      averageTicket: this.requiredNumber(response['averageTicket'], 'averageTicket'),
      receivableAmount: this.requiredNumber(response['receivableAmount'], 'receivableAmount'),
      hotelInProgressCount: this.requiredNumber(response['hotelInProgressCount'], 'hotelInProgressCount'),
      nextBookings: response['nextBookings'].map((booking) => this.normalizeBooking(booking)),
      additionalUpcomingCount: this.requiredNumber(response['additionalUpcomingCount'], 'additionalUpcomingCount'),
      recentClients: response['recentClients'].map((client) => this.normalizeRecentClient(client))
    };
  }

  private normalizeBooking(value: unknown): DashboardBooking {
    const booking = this.asRecord(value);
    if (!booking) throw new Error('A resposta da API contém um próximo atendimento inválido.');
    return {
      id: this.requiredString(booking['id'], 'nextBookings.id'),
      attendanceId: this.requiredString(booking['attendanceId'], 'nextBookings.attendanceId'),
      dateKey: this.requiredString(booking['dateKey'], 'nextBookings.dateKey'),
      dateLabel: this.requiredString(booking['dateLabel'], 'nextBookings.dateLabel'),
      petNames: this.requiredString(booking['petNames'], 'nextBookings.petNames'),
      clientName: this.requiredString(booking['clientName'], 'nextBookings.clientName'),
      serviceName: this.requiredString(booking['serviceName'], 'nextBookings.serviceName'),
      requestStatus: this.requiredString(booking['requestStatus'], 'nextBookings.requestStatus'),
      icon: this.requiredString(booking['icon'], 'nextBookings.icon'),
      color: this.requiredString(booking['color'], 'nextBookings.color')
    };
  }

  private normalizeRecentClient(value: unknown): DashboardRecentClient {
    const client = this.asRecord(value);
    if (!client) throw new Error('A resposta da API contém um cliente recente inválido.');
    return {
      initials: this.requiredString(client['initials'], 'recentClients.initials'),
      name: this.requiredString(client['name'], 'recentClients.name'),
      pets: this.requiredString(client['pets'], 'recentClients.pets'),
      color: this.requiredString(client['color'], 'recentClients.color')
    };
  }

  private asRecord(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : undefined;
  }

  private requiredString(value: unknown, field: string): string {
    if (typeof value !== 'string') {
      throw new Error(`A resposta da API não contém ${field} válido.`);
    }
    return value;
  }

  private requiredNumber(value: unknown, field: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`A resposta da API não contém ${field} válido.`);
    }
    return value;
  }
}
