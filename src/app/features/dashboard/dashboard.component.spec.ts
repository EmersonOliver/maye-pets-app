import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AttendanceDataService } from '../attendance/attendance-data.service';
import { SavedAttendance } from '../attendance/model/attendance.model';
import { SavedQuote } from '../quotes/quote-data.service';
import { DashboardComponent } from './dashboard.component';

function attendance(
  id: string,
  serviceName: string,
  requestStatus: SavedAttendance['requestStatus'],
  serviceId?: string
): SavedAttendance {
  const quote: SavedQuote = {
    id: `quote-${id}`,
    clientName: `Cliente ${id}`,
    serviceName,
    frequencyDescription: 'Todos os dias',
    periodDescription: '01/01/2099 a 02/01/2099',
    petCount: 1,
    occurrenceCount: 2,
    total: 220,
    createdOn: '2099-01-01',
    requestStatus,
    paymentStatus: 'pending'
  };
  return {
    id,
    quoteId: quote.id,
    clientName: quote.clientName,
    serviceId,
    serviceName,
    periodDescription: quote.periodDescription,
    petCount: quote.petCount,
    originalTotal: quote.total,
    total: quote.total,
    requestStatus,
    paymentStatus: 'pending',
    additionalServices: [],
    createdAt: new Date().toISOString(),
    quoteSnapshot: quote
  };
}

describe('DashboardComponent', () => {
  beforeEach(() => {
    localStorage.removeItem('maye-pets.attendances');
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([])]
    });
  });

  it('counts only in-progress Hotelzinho attendances and lists upcoming bookings', () => {
    const attendanceData = TestBed.inject(AttendanceDataService);
    attendanceData.add(attendance('hotel-current', 'Hotelzinho', 'in-progress', 'backend-id'));
    attendanceData.add(attendance('hotel-confirmed', 'Hotelzinho', 'confirmed', 'backend-id'));
    attendanceData.add(attendance('walk-current', 'Passeios', 'in-progress', 'walk-id'));

    const component = TestBed.createComponent(DashboardComponent).componentInstance;

    expect(component.hotelInProgressCount).toBe(1);
    expect(component.upcomingBookingCount).toBe(3);
    expect(component.nextBookings.length).toBe(3);
    expect(component.nextBookings[0].serviceName).toBe('Hotelzinho');
  });
});
