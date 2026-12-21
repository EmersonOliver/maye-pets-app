import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AttendanceCalendarService } from './attendance-calendar.service';
import { AttendanceDataService } from './attendance-data.service';
import { SavedAttendance } from './model/attendance.model';
import { SavedQuote } from '../quotes/quote-data.service';

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function quote(periodDescription: string, frequencyDescription = 'Todos os dias'): SavedQuote {
  return {
    id: 'quote-1',
    clientName: 'Joana Lima',
    serviceName: 'Hotelzinho',
    frequencyDescription,
    periodDescription,
    petCount: 1,
    occurrenceCount: 1,
    total: 110,
    createdOn: '2099-01-01',
    requestStatus: 'confirmed',
    paymentStatus: 'pending',
    petDetails: [{
      name: 'Luna',
      species: 'Cachorro',
      size: 'Médio',
      weight: 12,
      vaccinated: true,
      dewormed: true,
      neutered: false,
      unitRate: 110,
      subtotal: 110
    }]
  };
}

function attendance(
  id: string,
  requestStatus: SavedAttendance['requestStatus'],
  periodDescription: string,
  frequencyDescription = 'Todos os dias'
): SavedAttendance {
  const savedQuote = quote(periodDescription, frequencyDescription);
  return {
    id,
    quoteId: savedQuote.id,
    clientName: savedQuote.clientName,
    serviceId: 'boarding',
    serviceName: savedQuote.serviceName,
    periodDescription,
    petCount: savedQuote.petCount,
    originalTotal: savedQuote.total,
    total: savedQuote.total,
    requestStatus,
    paymentStatus: 'pending',
    additionalServices: [],
    createdAt: new Date().toISOString(),
    quoteSnapshot: savedQuote
  };
}

describe('AttendanceCalendarService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates upcoming all-day entries from daily booking periods', () => {
    const data = TestBed.inject(AttendanceDataService);
    data.loadAttendances().subscribe();
    http.expectOne((request) => request.url === '/api/mayepets/attendances').flush({
      content: [attendanceResponse(attendance('stay-1', 'confirmed', '01/01/2099 a 03/01/2099'))],
      totalPages: 1
    });

    const appointments = TestBed.inject(AttendanceCalendarService).appointments;

    expect(appointments.map((appointment) => appointment.dateKey)).toEqual([
      '2099-01-01',
      '2099-01-02',
      '2099-01-03'
    ]);
    expect(appointments[0].petNames).toBe('Luna');
    expect(appointments[0].icon).toBe('bi-house-heart');
  });

  it('honors weekly weekdays and excludes completed or cancelled attendances', () => {
    const data = TestBed.inject(AttendanceDataService);
    const start = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1));
    const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
    const startKey = start.toISOString().slice(0, 10);
    const endKey = end.toISOString().slice(0, 10);
    const startLabel = `${start.getUTCDate()}/${start.getUTCMonth() + 1}/${start.getUTCFullYear()}`;
    const endLabel = `${end.getUTCDate()}/${end.getUTCMonth() + 1}/${end.getUTCFullYear()}`;
    const selectedWeekdays = new Set([2, 4]);
    const frequency = `Semanalmente · ${Array.from(selectedWeekdays, (day) => WEEKDAYS[day]).join(' e ')}`;
    data.loadAttendances().subscribe();
    http.expectOne((request) => request.url === '/api/mayepets/attendances').flush({
      content: [
        attendanceResponse(attendance('weekly-1', 'in-progress', `${startLabel} a ${endLabel}`, frequency)),
        attendanceResponse(attendance('completed-1', 'completed', `${startLabel} a ${endLabel}`)),
        attendanceResponse(attendance('cancelled-1', 'cancelled', `${startLabel} a ${endLabel}`))
      ],
      totalPages: 1
    });

    const appointments = TestBed.inject(AttendanceCalendarService).appointments;

    expect(appointments.map((appointment) => appointment.dateKey)).toEqual(
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(start.getTime() + index * 24 * 60 * 60 * 1000);
        return selectedWeekdays.has(date.getUTCDay()) ? date.toISOString().slice(0, 10) : undefined;
      }).filter((date): date is string => date !== undefined)
    );
    expect(appointments.every((appointment) => appointment.dateKey >= startKey && appointment.dateKey <= endKey)).toBeTrue();
    expect(appointments.every((appointment) => appointment.requestStatus === 'in-progress')).toBeTrue();
  });
});

function attendanceResponse(value: SavedAttendance): Record<string, unknown> {
  return {
    ...value,
    quoteSnapshot: value.quoteSnapshot
  };
}
