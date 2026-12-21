import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap, tap, throwError } from 'rxjs';
import { PaymentStatus, RequestStatus, SavedQuote } from '../quotes/quote-data.service';
import {
  AttendanceAdditional,
  AttendanceDateRange,
  DepositType,
  SavedAttendance
} from './model/attendance.model';

const ATTENDANCES_URL = '/api/mayepets/attendances';
const PAGE_SIZE = 100;
const REQUEST_STATUSES: readonly RequestStatus[] = [
  'pending', 'confirmed', 'in-progress', 'completed', 'cancelled'
];
const PAYMENT_STATUSES: readonly PaymentStatus[] = ['pending', 'deposit-received', 'paid'];

interface AttendancePage {
  content: unknown[];
  totalPages: number;
}

interface AttendancePaymentRequest {
  requestStatus: RequestStatus;
  paymentStatus: PaymentStatus;
  depositType?: DepositType;
  depositValue?: number;
}

@Injectable({ providedIn: 'root' })
export class AttendanceDataService {
  private attendanceList: SavedAttendance[] = [];

  constructor(private readonly http: HttpClient) { }

  get attendances(): readonly SavedAttendance[] {
    return this.attendanceList;
  }

  loadAttendances(): Observable<SavedAttendance[]> {
    return this.getPage(0).pipe(
      switchMap((firstPage) => {
        const remainingPages = Array.from(
          { length: Math.max(0, firstPage.totalPages - 1) },
          (_, index) => this.getPage(index + 1)
        );
        return remainingPages.length
          ? forkJoin([of(firstPage), ...remainingPages])
          : of([firstPage]);
      }),
      map((pages) => pages.flatMap((page) => page.content).map((attendance) =>
        this.normalizeAttendance(attendance)
      )),
      tap((attendances) => this.attendanceList = attendances)
    );
  }

  getAttendanceById(id: string): Observable<SavedAttendance> {
    return this.http.get<unknown>(this.attendanceUrl(id)).pipe(
      map((attendance) => this.normalizeAttendance(attendance, this.findById(id))),
      tap((attendance) => this.upsert(attendance))
    );
  }

  getAttendanceByQuoteId(quoteId: string): Observable<SavedAttendance> {
    return this.http.get<unknown>(`${ATTENDANCES_URL}/by-quote/${encodeURIComponent(quoteId)}`).pipe(
      map((attendance) => this.normalizeAttendance(attendance, this.findByQuoteId(quoteId))),
      tap((attendance) => this.upsert(attendance))
    );
  }

  createFromQuote(quote: SavedQuote): Observable<SavedAttendance> {
    return this.http.post<unknown>(ATTENDANCES_URL, { quoteId: quote.id }).pipe(
      map((attendance) => this.normalizeAttendance(attendance, undefined, quote)),
      tap((attendance) => this.upsert(attendance))
    );
  }

  updatePaymentDetails(
    id: string,
    requestStatus: RequestStatus,
    paymentStatus: PaymentStatus,
    depositType: DepositType,
    depositValue: number
  ): Observable<SavedAttendance> {
    if (paymentStatus === 'deposit-received') {
      const maxValue = depositType === 'percentage' ? 100 : this.findById(id)?.total;
      if (!Number.isFinite(depositValue) || depositValue <= 0
        || (maxValue !== undefined && depositValue > maxValue)) {
        return throwError(() => new Error(depositType === 'percentage'
          ? 'O sinal deve ser maior que 0% e menor ou igual a 100%.'
          : 'O sinal deve ser maior que R$ 0 e não pode ultrapassar o total.'));
      }
    }

    const request: AttendancePaymentRequest = { requestStatus, paymentStatus };
    if (paymentStatus === 'deposit-received') {
      request.depositType = depositType;
      request.depositValue = depositValue;
    }
    return this.http.patch<unknown>(`${this.attendanceUrl(id)}/payment-details`, request).pipe(
      map((attendance) => this.normalizeAttendance(attendance, this.findById(id))),
      tap((attendance) => this.upsert(attendance))
    );
  }

  updateAdditionalServices(
    id: string,
    additions: AttendanceAdditional[]
  ): Observable<SavedAttendance> {
    const request = additions.map((addition) => ({
      id: addition.id,
      ranges: addition.ranges.map((range) => ({
        ...(range.id === undefined ? {} : { id: range.id }),
        startDate: range.startDate,
        endDate: range.endDate
      }))
    }));

    return this.http.put<unknown>(`${this.attendanceUrl(id)}/additional-services`, request).pipe(
      map((attendance) => this.normalizeAttendance(attendance, this.findById(id), undefined, additions)),
      tap((attendance) => this.upsert(attendance))
    );
  }

  findByQuoteId(quoteId: string): SavedAttendance | undefined {
    return this.attendanceList.find((attendance) => attendance.quoteId === quoteId);
  }

  private getPage(page: number): Observable<AttendancePage> {
    const params = new HttpParams()
      .set('page', page)
      .set('size', PAGE_SIZE)
      .set('sort', 'createdAt,desc');
    return this.http.get<AttendancePage>(ATTENDANCES_URL, { params }).pipe(
      map((response) => {
        if (!response || !Array.isArray(response.content)
          || !Number.isInteger(response.totalPages) || response.totalPages < 0) {
          throw new Error('A resposta da API não contém uma página de atendimentos válida.');
        }
        return response;
      })
    );
  }

  private normalizeAttendance(
    value: unknown,
    fallback?: SavedAttendance,
    quote?: SavedQuote,
    fallbackAdditions?: AttendanceAdditional[]
  ): SavedAttendance {
    const response = this.asRecord(value);
    if (!response) throw new Error('A resposta da API não contém um atendimento válido.');

    const id = this.requiredString(response['id'] ?? fallback?.id, 'id');
    const quoteId = this.requiredString(response['quoteId'] ?? fallback?.quoteId ?? quote?.id, 'quoteId');
    const clientName = this.requiredString(response['clientName'] ?? fallback?.clientName ?? quote?.clientName, 'clientName');
    const serviceName = this.requiredString(response['serviceName'] ?? fallback?.serviceName ?? quote?.serviceName, 'serviceName');
    const periodDescription = this.requiredString(
      response['periodDescription'] ?? fallback?.periodDescription ?? quote?.periodDescription,
      'periodDescription'
    );
    const petCount = this.requiredNumber(response['petCount'] ?? fallback?.petCount ?? quote?.petCount, 'petCount');
    const total = this.requiredNumber(response['total'] ?? fallback?.total ?? quote?.total, 'total');
    const createdAt = this.requiredString(response['createdAt'] ?? fallback?.createdAt, 'createdAt');
    const requestStatus = this.normalizeStatus(
      response['requestStatus'] ?? fallback?.requestStatus,
      REQUEST_STATUSES
    );
    const paymentStatus = this.normalizeStatus(
      response['paymentStatus'] ?? fallback?.paymentStatus,
      PAYMENT_STATUSES
    );
    if (!requestStatus || !paymentStatus) {
      throw new Error('A resposta da API contém um status de atendimento ou pagamento inválido.');
    }

    const depositType = this.normalizeDepositType(response['depositType'] ?? fallback?.depositType);
    const additionalServices = response['additionalServices'] === undefined
      ? fallbackAdditions ?? fallback?.additionalServices ?? []
      : this.normalizeAdditionalServices(
        response['additionalServices'],
        fallbackAdditions ?? fallback?.additionalServices
      );
    const additionalTotal = additionalServices.reduce(
      (amount, addition) => amount + (addition.totalAmount ?? 0),
      0
    );
    const originalTotal = this.optionalNumber(response['originalTotal'])
      ?? fallback?.originalTotal
      ?? quote?.total
      ?? Math.max(0, total - additionalTotal);
    const quoteSnapshot = this.normalizeQuoteSnapshot(response['quoteSnapshot'])
      ?? quote
      ?? fallback?.quoteSnapshot;
    const frequencyDescription = this.optionalString(response['frequencyDescription'])
      ?? fallback?.frequencyDescription
      ?? quote?.frequencyDescription
      ?? quoteSnapshot?.frequencyDescription
      ?? fallback?.quoteSnapshot?.frequencyDescription;
    const petDetails = this.isPetDetails(response['petDetails'])
      ? response['petDetails']
      : fallback?.petDetails ?? quote?.petDetails ?? quoteSnapshot?.petDetails
      ?? fallback?.quoteSnapshot?.petDetails;

    return {
      id,
      quoteId,
      quoteNumber: this.optionalString(response['quoteNumber']) ?? fallback?.quoteNumber ?? quote?.quoteNumber,
      clientName,
      clientId: this.optionalString(response['clientId']) ?? fallback?.clientId ?? quote?.clientId,
      serviceId: this.optionalString(response['serviceId']) ?? fallback?.serviceId ?? quote?.serviceId,
      serviceName,
      periodDescription,
      petCount,
      originalTotal,
      total,
      requestStatus,
      paymentStatus,
      depositType,
      depositValue: this.optionalNumber(response['depositValue']) ?? fallback?.depositValue,
      depositAmount: this.optionalNumber(response['depositAmount']) ?? fallback?.depositAmount,
      amountPaid: this.optionalNumber(response['amountPaid']) ?? fallback?.amountPaid,
      additionalServices,
      createdAt,
      frequencyDescription,
      petDetails,
      quoteSnapshot
    };
  }

  private normalizeQuoteSnapshot(value: unknown): SavedQuote | undefined {
    const quote = this.asRecord(value);
    if (!quote) return undefined;
    const requestStatus = this.normalizeStatus(quote['requestStatus'], REQUEST_STATUSES);
    const paymentStatus = this.normalizeStatus(quote['paymentStatus'], PAYMENT_STATUSES);
    if (!requestStatus || !paymentStatus) return undefined;
    const id = this.optionalString(quote['id']);
    const clientName = this.optionalString(quote['clientName']);
    const serviceName = this.optionalString(quote['serviceName']);
    const frequencyDescription = this.optionalString(quote['frequencyDescription']);
    const periodDescription = this.optionalString(quote['periodDescription']);
    const petCount = this.optionalNumber(quote['petCount']);
    const occurrenceCount = this.optionalNumber(quote['occurrenceCount']);
    const total = this.optionalNumber(quote['total']);
    const createdOn = this.optionalString(quote['createdOn']);
    if (!id || !clientName || !serviceName || !frequencyDescription || !periodDescription
      || petCount === undefined || occurrenceCount === undefined
      || total === undefined || !createdOn) {
      return undefined;
    }

    return {
      id,
      quoteNumber: this.optionalString(quote['quoteNumber']),
      clientName,
      clientId: this.optionalString(quote['clientId']),
      serviceId: this.optionalString(quote['serviceId']),
      serviceName,
      frequencyDescription,
      periodDescription,
      petCount,
      occurrenceCount,
      total,
      createdOn,
      issuedAt: this.optionalString(quote['issuedAt']),
      petDetails: this.isPetDetails(quote['petDetails']) ? quote['petDetails'] : undefined,
      careSubtotal: this.optionalNumber(quote['careSubtotal']),
      travelFeePerOccurrence: this.optionalNumber(quote['travelFeePerOccurrence']),
      travelTotal: this.optionalNumber(quote['travelTotal']),
      requestStatus,
      paymentStatus
    };
  }

  private normalizeAdditionalServices(
    value: unknown,
    fallbacks?: AttendanceAdditional[]
  ): AttendanceAdditional[] {
    if (!Array.isArray(value)) {
      throw new Error('A resposta da API não contém uma lista de serviços adicionais válida.');
    }
    return value.map((item) => {
      const response = this.asRecord(item);
      if (!response) throw new Error('A resposta da API contém um serviço adicional inválido.');
      const id = this.requiredString(response['id'], 'additionalService.id');
      const fallback = fallbacks?.find((addition) => addition.id === id);
      const ranges = response['ranges'] ?? fallback?.ranges;
      if (!Array.isArray(ranges)) {
        throw new Error(`O serviço adicional ${id} não contém períodos válidos.`);
      }
      return {
        id,
        ranges: ranges.map((range) => this.normalizeDateRange(range)),
        occurrenceCount: this.optionalNumber(response['occurrenceCount']) ?? fallback?.occurrenceCount,
        careAmount: this.optionalNumber(response['careAmount']) ?? fallback?.careAmount,
        travelAmount: this.optionalNumber(response['travelAmount']) ?? fallback?.travelAmount,
        totalAmount: this.optionalNumber(response['totalAmount']) ?? fallback?.totalAmount,
        createdAt: this.optionalString(response['createdAt']) ?? fallback?.createdAt
      };
    });
  }

  private normalizeDateRange(value: unknown): AttendanceDateRange {
    const range = this.asRecord(value);
    if (!range) throw new Error('A resposta da API contém um período adicional inválido.');
    return {
      id: this.optionalNumber(range['id']),
      startDate: this.requiredString(range['startDate'], 'range.startDate'),
      endDate: this.requiredString(range['endDate'], 'range.endDate')
    };
  }

  private normalizeStatus<T extends string>(value: unknown, statuses: readonly T[]): T | undefined {
    if (typeof value !== 'string') return undefined;
    const normalized = value.toLocaleLowerCase('en-US').replace(/_/g, '-');
    return statuses.find((status) => status === normalized);
  }

  private normalizeDepositType(value: unknown): DepositType | undefined {
    if (typeof value !== 'string') return undefined;
    const normalized = value.toLocaleLowerCase('en-US');
    if (normalized === 'percentage' || normalized === 'fixed') return normalized;
    throw new Error(`Tipo de sinal inválido recebido da API: ${value}`);
  }

  private isPetDetails(value: unknown): value is NonNullable<SavedQuote['petDetails']> {
    return Array.isArray(value) && value.every((pet) => {
      const details = this.asRecord(pet);
      return details !== undefined
        && typeof details['species'] === 'string'
        && typeof details['size'] === 'string'
        && typeof details['weight'] === 'number'
        && typeof details['vaccinated'] === 'boolean'
        && typeof details['dewormed'] === 'boolean'
        && typeof details['neutered'] === 'boolean'
        && typeof details['unitRate'] === 'number'
        && typeof details['subtotal'] === 'number'
        && (details['name'] === undefined || typeof details['name'] === 'string');
    });
  }

  private asRecord(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : undefined;
  }

  private requiredString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !value) {
      throw new Error(`A resposta da API não contém ${field} válido.`);
    }
    return value;
  }

  private requiredNumber(value: unknown, field: string): number {
    const number = this.optionalNumber(value);
    if (number === undefined) throw new Error(`A resposta da API não contém ${field} válido.`);
    return number;
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
  }

  private optionalNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  private findById(id: string): SavedAttendance | undefined {
    return this.attendanceList.find((attendance) => attendance.id === id);
  }

  private attendanceUrl(id: string): string {
    return `${ATTENDANCES_URL}/${encodeURIComponent(id)}`;
  }

  private upsert(attendance: SavedAttendance): void {
    this.attendanceList = [
      attendance,
      ...this.attendanceList.filter((current) => current.id !== attendance.id)
    ];
  }
}
