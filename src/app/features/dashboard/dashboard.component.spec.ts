import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashboardData } from './dashboard-data.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads dashboard metrics and lists from the dashboard REST endpoint', () => {
    const component = TestBed.createComponent(DashboardComponent).componentInstance;
    http.expectOne('/api/mayepets/dashboard').flush(dashboardResponse());

    expect(component.dashboardLoading).toBeFalse();
    expect(component.activeClientCount).toBe(48);
    expect(component.newClientsThisMonth).toBe(6);
    expect(component.petCount).toBe(67);
    expect(component.todayAttendanceCount).toBe(5);
    expect(component.todayVisitCount).toBe(3);
    expect(component.todayBoardingCount).toBe(2);
    expect(component.upcomingBookingCount).toBe(8);
    expect(component.monthlyRevenue).toBe(2750);
    expect(component.monthlyAttendanceCount).toBe(10);
    expect(component.averageTicket).toBe(275);
    expect(component.receivableAmount).toBe(900);
    expect(component.hotelInProgressCount).toBe(2);
    expect(component.nextBookings[0].dateLabel).toBe('Amanhã');
    expect(component.additionalUpcomingCount).toBe(5);
    expect(component.recentClients[0].name).toBe('Camila Rodrigues');
  });

  it('displays an explicit error when the dashboard request fails', () => {
    const component = TestBed.createComponent(DashboardComponent).componentInstance;
    http.expectOne('/api/mayepets/dashboard').flush(
      { detail: 'Serviço indisponível' },
      { status: 503, statusText: 'Service Unavailable' }
    );

    expect(component.dashboardLoading).toBeFalse();
    expect(component.dashboardErrorMessage).toContain('Serviço indisponível');
  });
});

function dashboardResponse(): DashboardData {
  return {
    activeClientCount: 48,
    newClientsThisMonth: 6,
    petCount: 67,
    todayAttendanceCount: 5,
    todayVisitCount: 3,
    todayBoardingCount: 2,
    upcomingBookingCount: 8,
    monthlyRevenue: 2750,
    monthlyAttendanceCount: 10,
    averageTicket: 275,
    receivableAmount: 900,
    hotelInProgressCount: 2,
    nextBookings: [{
      id: 'booking-1',
      attendanceId: 'attendance-1',
      dateKey: '2026-12-19',
      dateLabel: 'Amanhã',
      petNames: 'Luna',
      clientName: 'Camila Rodrigues',
      serviceName: 'Hotelzinho',
      requestStatus: 'CONFIRMED',
      icon: 'bi-house-heart',
      color: 'lavender'
    }],
    additionalUpcomingCount: 5,
    recentClients: [{
      initials: 'CR',
      name: 'Camila Rodrigues',
      pets: 'Luna · Gata',
      color: 'peach'
    }]
  };
}
