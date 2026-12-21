import { PaymentStatus, RequestStatus, SavedQuote } from '../../quotes/quote-data.service';

export interface AttendanceDateRange {
  id?: number;
  startDate: string;
  endDate: string;
}

export interface AttendanceAdditional {
  id: string;
  ranges: AttendanceDateRange[];
  occurrenceCount?: number;
  careAmount?: number;
  travelAmount?: number;
  totalAmount?: number;
  createdAt?: string;
}

export type DepositType = 'percentage' | 'fixed';

export interface SavedAttendance {
  id: string;
  quoteId: string;
  quoteNumber?: string;
  clientName: string;
  clientId?: string;
  serviceId?: string;
  serviceName: string;
  periodDescription: string;
  petCount: number;
  originalTotal: number;
  total: number;
  requestStatus: RequestStatus;
  paymentStatus: PaymentStatus;
  depositType?: DepositType;
  depositValue?: number;
  depositAmount?: number;
  amountPaid?: number;
  additionalServices: AttendanceAdditional[];
  createdAt: string;
  frequencyDescription?: string;
  petDetails?: SavedQuote['petDetails'];
  quoteSnapshot?: SavedQuote;
}
