import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

const QUOTES_URL = '/api/mayepets/quotes';
const QUOTE_PAGE_SIZE = 100;

export type RequestStatus = 'pending' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled';
export type PaymentStatus = 'pending' | 'deposit-received' | 'paid';

export interface SavedQuotePet {
  name?: string;
  species: string;
  size: string;
  weight: number;
  vaccinated: boolean;
  dewormed: boolean;
  neutered: boolean;
  unitRate: number;
  subtotal: number;
}

export interface SavedQuote {
  id: string;
  clientName: string;
  clientId?: string;
  serviceId?: string;
  serviceName: string;
  frequencyDescription: string;
  periodDescription: string;
  petCount: number;
  occurrenceCount: number;
  total: number;
  createdOn: string;
  quoteNumber?: string;
  issuedAt?: string;
  petDetails?: SavedQuotePet[];
  careSubtotal?: number;
  travelFeePerOccurrence?: number;
  travelTotal?: number;
  requestStatus: RequestStatus;
  paymentStatus: PaymentStatus;
}

export type NewQuote = Omit<SavedQuote, 'id'>;

interface QuotePage {
  content: Partial<SavedQuote>[];
}

@Injectable({ providedIn: 'root' })
export class QuoteDataService {
  private quoteList: SavedQuote[] = [];

  constructor(private readonly http: HttpClient) {}

  get quotes(): readonly SavedQuote[] {
    return this.quoteList;
  }

  loadQuotes(): Observable<SavedQuote[]> {
    const params = new HttpParams()
      .set('page', 0)
      .set('size', QUOTE_PAGE_SIZE)
      .set('sort', 'issuedAt,desc');

    return this.http.get<QuotePage>(QUOTES_URL, { params }).pipe(
      map((response) => {
        if (!response || !Array.isArray(response.content)) {
          throw new Error('A resposta da API não contém a lista paginada de orçamentos esperada.');
        }
        return response.content.map((quote) => this.normalizeQuote(quote));
      }),
      tap((quotes) => this.quoteList = quotes)
    );
  }

  add(quote: NewQuote): Observable<SavedQuote> {
    return this.http.post<Partial<SavedQuote>>(QUOTES_URL, quote).pipe(
      map((createdQuote) => this.normalizeQuote({ ...quote, ...createdQuote })),
      tap((createdQuote) => this.quoteList = [
        createdQuote,
        ...this.quoteList.filter((current) => current.id !== createdQuote.id)
      ])
    );
  }

  updateStatus(
    id: string,
    requestStatus: RequestStatus,
    paymentStatus: PaymentStatus
  ): Observable<SavedQuote> {
    return this.http.patch<Partial<SavedQuote>>(
      `${QUOTES_URL}/${encodeURIComponent(id)}/status`,
      { requestStatus, paymentStatus }
    ).pipe(
      map((updatedQuote) => {
        const existingQuote = this.quoteList.find((quote) => quote.id === id);
        return this.normalizeQuote({ ...existingQuote, ...updatedQuote });
      }),
      tap((updatedQuote) => {
        this.quoteList = this.quoteList.map((quote) =>
          quote.id === updatedQuote.id ? updatedQuote : quote
        );
      })
    );
  }

  private normalizeQuote(quote: Partial<SavedQuote>): SavedQuote {
    const requestStatus = this.normalizeStatus(quote.requestStatus, [
      'pending', 'confirmed', 'in-progress', 'completed', 'cancelled'
    ]);
    const paymentStatus = this.normalizeStatus(quote.paymentStatus, [
      'pending', 'deposit-received', 'paid'
    ]);
    if (typeof quote.id !== 'string' || typeof quote.clientName !== 'string'
      || typeof quote.serviceName !== 'string'
      || typeof quote.frequencyDescription !== 'string'
      || typeof quote.periodDescription !== 'string'
      || typeof quote.petCount !== 'number' || typeof quote.occurrenceCount !== 'number'
      || typeof quote.total !== 'number' || typeof quote.createdOn !== 'string'
      || !requestStatus || !paymentStatus) {
      throw new Error('A resposta da API não contém um orçamento válido.');
    }

    return {
      id: quote.id,
      clientName: quote.clientName,
      clientId: quote.clientId,
      serviceId: quote.serviceId,
      serviceName: quote.serviceName,
      frequencyDescription: quote.frequencyDescription,
      periodDescription: quote.periodDescription,
      petCount: quote.petCount,
      occurrenceCount: quote.occurrenceCount,
      total: quote.total,
      createdOn: quote.createdOn,
      quoteNumber: quote.quoteNumber,
      issuedAt: quote.issuedAt,
      petDetails: quote.petDetails,
      careSubtotal: quote.careSubtotal,
      travelFeePerOccurrence: quote.travelFeePerOccurrence,
      travelTotal: quote.travelTotal,
      requestStatus,
      paymentStatus
    };
  }

  private normalizeStatus<T extends string>(status: unknown, allowed: readonly T[]): T | undefined {
    if (typeof status !== 'string') return undefined;
    const normalized = status.toLocaleLowerCase('en-US').replace(/_/g, '-');
    return allowed.find((value) => value === normalized);
  }
}
