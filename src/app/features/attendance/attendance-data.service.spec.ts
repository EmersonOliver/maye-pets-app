import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AttendanceDataService } from './attendance-data.service';
import { SavedAttendance } from './model/attendance.model';
import { SavedQuote } from '../quotes/quote-data.service';

describe('AttendanceDataService', () => {
  let service: AttendanceDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AttendanceDataService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads every page and normalizes backend enum values', () => {
    let result: SavedAttendance[] = [];
    service.loadAttendances().subscribe((attendances) => result = attendances);

    const firstPage = http.expectOne((request) =>
      request.url === '/api/mayepets/attendances'
      && request.params.get('page') === '0'
      && request.params.get('size') === '100'
      && request.params.get('sort') === 'createdAt,desc'
    );
    firstPage.flush({ content: [attendanceResponse()], totalPages: 2 });
    http.expectOne((request) => request.params.get('page') === '1')
      .flush({ content: [attendanceResponse({ id: 'attendance-2' })], totalPages: 2 });

    expect(result.length).toBe(2);
    expect(result[0].requestStatus).toBe('in-progress');
    expect(result[0].paymentStatus).toBe('deposit-received');
    expect(service.attendances).toEqual(result);
  });

  it('creates an attendance from a quote and sends additional service ranges', () => {
    const quote: SavedQuote = {
      id: 'quote-1',
      quoteNumber: 'MP-1',
      clientName: 'Mariana Oliveira',
      serviceName: 'Hospedagem',
      frequencyDescription: 'Todos os dias',
      periodDescription: '10/12/2026 a 15/12/2026',
      petCount: 1,
      occurrenceCount: 6,
      total: 660,
      createdOn: '10/12/2026',
      requestStatus: 'confirmed',
      paymentStatus: 'pending'
    };

    service.createFromQuote(quote).subscribe();
    const createRequest = http.expectOne('/api/mayepets/attendances');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({ quoteId: 'quote-1' });
    createRequest.flush(attendanceResponse());

    service.updateAdditionalServices('attendance-1', [{
      id: 'addition-1',
      ranges: [{ id: 1, startDate: '2026-12-16', endDate: '2026-12-17' }],
      occurrenceCount: 2,
      careAmount: 220,
      travelAmount: 0,
      totalAmount: 220
    }]).subscribe();
    const additionalRequest = http.expectOne('/api/mayepets/attendances/attendance-1/additional-services');
    expect(additionalRequest.request.method).toBe('PUT');
    expect(additionalRequest.request.body).toEqual([{
      id: 'addition-1',
      ranges: [{ id: 1, startDate: '2026-12-16', endDate: '2026-12-17' }]
    }]);
    additionalRequest.flush(attendanceResponse({
      additionalServices: [{
        id: 'addition-1',
        ranges: [{ id: 1, startDate: '2026-12-16', endDate: '2026-12-17' }]
      }],
      total: 880
    }));
    expect(service.attendances[0].total).toBe(880);
  });

  it('sends payment and status details to the REST contract', () => {
    service.updatePaymentDetails(
      'attendance-1',
      'in-progress',
      'deposit-received',
      'percentage',
      10
    ).subscribe();

    const request = http.expectOne('/api/mayepets/attendances/attendance-1/payment-details');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      requestStatus: 'in-progress',
      paymentStatus: 'deposit-received',
      depositType: 'percentage',
      depositValue: 10
    });
    request.flush(attendanceResponse());
  });
});

function attendanceResponse(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'attendance-1',
    quoteId: 'quote-1',
    quoteNumber: 'MP-1',
    clientName: 'Mariana Oliveira',
    serviceName: 'Hospedagem',
    periodDescription: '10/12/2026 a 15/12/2026',
    frequencyDescription: 'Todos os dias',
    petCount: 1,
    originalTotal: 660,
    total: 660,
    requestStatus: 'IN_PROGRESS',
    paymentStatus: 'DEPOSIT_RECEIVED',
    depositType: 'PERCENTAGE',
    depositValue: 10,
    depositAmount: 66,
    amountPaid: 66,
    additionalServices: [],
    createdAt: '2026-12-10T10:00:00Z',
    ...overrides
  };
}
