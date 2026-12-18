import { Injectable } from '@angular/core';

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

const STORAGE_KEY = 'maye-pets.quotes';

@Injectable({ providedIn: 'root' })
export class QuoteDataService {
  private quoteList: SavedQuote[];

  constructor() {
    this.quoteList = this.readQuotes();
  }

  get quotes(): readonly SavedQuote[] {
    return this.quoteList;
  }

  add(quote: SavedQuote): void {
    this.quoteList = [quote, ...this.quoteList];
    this.persist();
  }

  updateStatus(id: string, requestStatus: RequestStatus, paymentStatus: PaymentStatus): void {
    const index = this.quoteList.findIndex((quote) => quote.id === id);
    if (index < 0) throw new Error(`Orçamento não encontrado: ${id}`);

    this.quoteList[index] = { ...this.quoteList[index], requestStatus, paymentStatus };
    this.persist();
  }

  private readQuotes(): SavedQuote[] {
    const storedQuotes = localStorage.getItem(STORAGE_KEY);
    if (!storedQuotes) return [];

    const parsedQuotes = JSON.parse(storedQuotes) as Array<Partial<SavedQuote> & Pick<SavedQuote, 'clientName' | 'serviceName'>>;
    const quotes = parsedQuotes.map((quote) => ({
      ...quote,
      id: quote.id ?? quote.quoteNumber ?? crypto.randomUUID(),
      requestStatus: quote.requestStatus ?? 'pending',
      paymentStatus: quote.paymentStatus ?? 'pending'
    } as SavedQuote));

    if (quotes.some((quote, index) => quote.id !== parsedQuotes[index].id
      || !parsedQuotes[index].requestStatus
      || !parsedQuotes[index].paymentStatus)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(quotes));
    }

    return quotes;
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.quoteList));
  }
}
