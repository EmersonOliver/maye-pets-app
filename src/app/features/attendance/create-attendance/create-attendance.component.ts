import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AttendanceDataService } from '../attendance-data.service';
import { AttendanceAdditional, AttendanceDateRange, SavedAttendance } from '../model/attendance.model';
import { QuoteDataService, SavedQuote } from '../../quotes/quote-data.service';

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-create-attendance',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './create-attendance.component.html'
})
export class CreateAttendanceComponent {
  selectedQuoteId = '';
  additionalRange: AttendanceDateRange = { id: 1, startDate: '', endDate: '' };
  feedbackMessage = '';
  isSavingQuoteStatus = false;
  quotesLoading = true;

  constructor(
    private readonly quoteData: QuoteDataService,
    private readonly attendanceData: AttendanceDataService
  ) {
    this.quoteData.loadQuotes().subscribe({
      error: (error: unknown) => {
        this.feedbackMessage = error instanceof Error
          ? `Não foi possível carregar os orçamentos. ${error.message}`
          : 'Não foi possível carregar os orçamentos.';
        this.quotesLoading = false;
      },
      complete: () => this.quotesLoading = false
    });
  }

  get approvedQuotes(): readonly SavedQuote[] {
    return this.quoteData.quotes
      .filter((quote) => quote.requestStatus === 'confirmed')
      .filter((quote) => !this.attendanceData.findByQuoteId(quote.id))
      .sort((left, right) => this.timestamp(right.issuedAt) - this.timestamp(left.issuedAt));
  }

  get pendingQuotes(): readonly SavedQuote[] {
    return this.quoteData.quotes
      .filter((quote) => quote.requestStatus === 'pending')
      .filter((quote) => !this.attendanceData.findByQuoteId(quote.id))
      .sort((left, right) => this.timestamp(right.issuedAt) - this.timestamp(left.issuedAt));
  }

  get attendances(): readonly SavedAttendance[] {
    return this.attendanceData.attendances;
  }

  get quoteCount(): number {
    return this.quoteData.quotes.length;
  }

  get attendanceCount(): number {
    return this.attendances.length;
  }

  get approvedQuoteCount(): number {
    return this.quoteData.quotes.filter((quote) => quote.requestStatus === 'confirmed').length;
  }

  get selectedQuote(): SavedQuote | undefined {
    return this.approvedQuotes.find((quote) => quote.id === this.selectedQuoteId);
  }

  get additionalOccurrenceCount(): number {
    return this.validRange(this.additionalRange)
      ? this.countInclusiveDays(this.additionalRange)
      : 0;
  }

  get additionalCareAmount(): number {
    if (!this.selectedQuote) return 0;
    const carePerOccurrence = this.selectedQuote.petDetails?.length
      ? this.selectedQuote.petDetails.reduce((total, pet) => total + pet.unitRate, 0)
      : this.selectedQuote.careSubtotal && this.selectedQuote.occurrenceCount
        ? this.selectedQuote.careSubtotal / this.selectedQuote.occurrenceCount
        : 0;
    return carePerOccurrence * this.additionalOccurrenceCount;
  }

  get additionalTravelAmount(): number {
    if (!this.selectedQuote) return 0;
    return (this.selectedQuote.travelFeePerOccurrence ?? 0) * this.additionalOccurrenceCount;
  }

  get additionalTotal(): number {
    return this.additionalCareAmount + this.additionalTravelAmount;
  }

  approveQuote(quote: SavedQuote): void {
    if (this.isSavingQuoteStatus) return;
    this.isSavingQuoteStatus = true;
    this.quoteData.updateStatus(quote.id, 'confirmed', quote.paymentStatus).subscribe({
      next: (updatedQuote) => {
        this.selectedQuoteId = updatedQuote.id;
        this.feedbackMessage = `Orçamento ${updatedQuote.quoteNumber ?? ''} confirmado e selecionado.`;
      },
      error: (error: unknown) => {
        this.feedbackMessage = error instanceof Error
          ? `Não foi possível confirmar o orçamento. ${error.message}`
          : 'Não foi possível confirmar o orçamento.';
        this.isSavingQuoteStatus = false;
      },
      complete: () => this.isSavingQuoteStatus = false
    });
  }

  startAttendance(): void {
    const quote = this.selectedQuote;
    if (!quote) {
      this.feedbackMessage = 'Selecione um orçamento confirmado para iniciar o atendimento.';
      return;
    }
    if (this.attendanceData.findByQuoteId(quote.id)) {
      this.feedbackMessage = 'Este orçamento já iniciou um atendimento.';
      return;
    }

    const attendance: SavedAttendance = {
      id: crypto.randomUUID(),
      quoteId: quote.id,
      quoteNumber: quote.quoteNumber,
      clientName: quote.clientName,
      clientId: quote.clientId,
      serviceId: quote.serviceId,
      serviceName: quote.serviceName,
      periodDescription: quote.periodDescription,
      petCount: quote.petCount,
      originalTotal: quote.total,
      total: quote.total,
      requestStatus: 'confirmed',
      paymentStatus: 'pending',
      additionalServices: [],
      createdAt: new Date().toISOString(),
      quoteSnapshot: quote
    };
    this.attendanceData.add(attendance);
    this.feedbackMessage = `Atendimento criado para ${quote.clientName}.`;
  }

  addAdditional(): void {
    const attendance = this.attendances.find((item) => item.quoteId === this.selectedQuoteId);
    if (!attendance) {
      this.feedbackMessage = 'Inicie o atendimento antes de adicionar diárias ou datas extras.';
      return;
    }
    if (!this.validRange(this.additionalRange) || !this.additionalOccurrenceCount) {
      this.feedbackMessage = 'Informe um período adicional válido.';
      return;
    }
    const addition: AttendanceAdditional = {
      id: crypto.randomUUID(),
      ranges: [{ ...this.additionalRange }],
      occurrenceCount: this.additionalOccurrenceCount,
      careAmount: this.additionalCareAmount,
      travelAmount: this.additionalTravelAmount,
      totalAmount: this.additionalTotal,
      createdAt: new Date().toISOString()
    };
    this.attendanceData.updateAdditionalServices(attendance.id, [
      ...attendance.additionalServices,
      addition
    ]);
    this.additionalRange = { id: 1, startDate: '', endDate: '' };
    this.feedbackMessage = `Adicional de ${this.formatCurrency(addition.totalAmount)} incluído no atendimento.`;
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private validRange(range: AttendanceDateRange): boolean {
    const start = this.toTimestamp(range.startDate);
    const end = this.toTimestamp(range.endDate);
    return start !== null && end !== null && end >= start;
  }

  private countInclusiveDays(range: AttendanceDateRange): number {
    const start = this.toTimestamp(range.startDate);
    const end = this.toTimestamp(range.endDate);
    if (start === null || end === null) return 0;
    return Math.floor((end - start) / DAY_IN_MILLISECONDS) + 1;
  }

  private toTimestamp(value: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const timestamp = new Date(`${value}T00:00:00.000Z`).getTime();
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
    return timestamp;
  }

  private timestamp(value?: string): number {
    if (!value) return 0;
    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }
}
