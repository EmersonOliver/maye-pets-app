import { TestBed } from '@angular/core/testing';
import { AttendanceDataService } from './attendance-data.service';
import { SavedAttendance } from './model/attendance.model';

describe('AttendanceDataService', () => {
  beforeEach(() => {
    localStorage.removeItem('maye-pets.attendances');
  });

  it('starts an attendance and recalculates the total with additional services', () => {
    const service = TestBed.inject(AttendanceDataService);
    const attendance: SavedAttendance = {
      id: 'attendance-1',
      quoteId: 'quote-1',
      quoteNumber: 'MP-1',
      clientName: 'Mariana Oliveira',
      serviceName: 'Hospedagem',
      periodDescription: '10/12/2026 a 15/12/2026',
      petCount: 1,
      originalTotal: 660,
      total: 660,
      requestStatus: 'confirmed',
      paymentStatus: 'pending',
      additionalServices: [],
      createdAt: new Date().toISOString(),
      quoteSnapshot: {
        id: 'quote-1',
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
      }
    };

    service.add(attendance);
    service.updatePaymentDetails('attendance-1', 'in-progress', 'deposit-received', 'percentage', 10);
    expect(service.attendances[0].depositAmount).toBe(66);
    expect(service.attendances[0].amountPaid).toBe(66);

    service.updatePaymentDetails('attendance-1', 'in-progress', 'deposit-received', 'fixed', 120);
    expect(service.attendances[0].depositAmount).toBe(120);

    service.updateAdditionalServices('attendance-1', [{
      id: 'addition-1',
      ranges: [{ id: 1, startDate: '2026-12-16', endDate: '2026-12-17' }],
      occurrenceCount: 2,
      careAmount: 220,
      travelAmount: 0,
      totalAmount: 220,
      createdAt: new Date().toISOString()
    }]);

    expect(service.attendances[0].requestStatus).toBe('in-progress');
    expect(service.attendances[0].paymentStatus).toBe('deposit-received');
    expect(service.attendances[0].depositAmount).toBe(120);
    expect(service.attendances[0].amountPaid).toBe(120);
    expect(service.attendances[0].total).toBe(880);
  });
});
