import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaymentStatus, RequestStatus } from '../quote-data.service';
import { AttendanceDataService } from '../../attendance/attendance-data.service';
import { DepositType, SavedAttendance } from '../../attendance/model/attendance.model';

@Component({
  selector: 'app-quote-tracking',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './quote-tracking.component.html'
})
export class QuoteTrackingComponent {
  readonly requestStatuses: Array<{ value: RequestStatus; label: string }> = [
    { value: 'pending', label: 'Pendente' },
    { value: 'confirmed', label: 'Confirmado' },
    { value: 'in-progress', label: 'Em andamento' },
    { value: 'completed', label: 'Concluído' },
    { value: 'cancelled', label: 'Cancelado' }
  ];
  readonly paymentStatuses: Array<{ value: PaymentStatus; label: string }> = [
    { value: 'pending', label: 'Pendente' },
    { value: 'deposit-received', label: 'Sinal recebido' },
    { value: 'paid', label: 'Integral recebido' }
  ];
  statusMessage = '';
  attendanceLoading = true;
  attendanceErrorMessage = '';
  isSavingEdit = false;
  pageSize = 10;
  currentPage = 0;
  editingAttendanceId = '';
  draftRequestStatus: RequestStatus = 'confirmed';
  draftPaymentStatus: PaymentStatus = 'pending';
  draftDepositType: DepositType = 'percentage';
  draftDepositValue = 0;
  editErrorMessage = '';
  printableAttendance: SavedAttendance | null = null;
  requestStatusFilter: 'all' | RequestStatus = 'all';
  paymentStatusFilter: 'all' | PaymentStatus = 'all';

  constructor(private readonly attendanceData: AttendanceDataService) {
    this.attendanceData.loadAttendances().subscribe({
      error: (error: unknown) => {
        this.attendanceErrorMessage = this.describeError(error);
        this.attendanceLoading = false;
      },
      complete: () => this.attendanceLoading = false
    });
  }

  get attendances(): readonly SavedAttendance[] {
    return this.attendanceData.attendances
      .filter((attendance) => this.requestStatusFilter === 'all' || attendance.requestStatus === this.requestStatusFilter)
      .filter((attendance) => this.paymentStatusFilter === 'all' || attendance.paymentStatus === this.paymentStatusFilter)
      .sort((left, right) => this.timestamp(right.createdAt) - this.timestamp(left.createdAt));
  }

  get pagedAttendances(): readonly SavedAttendance[] {
    const start = this.currentPage * this.pageSize;
    return this.attendances.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.attendances.length / this.pageSize));
  }

  beginEdit(attendance: SavedAttendance): void {
    this.editingAttendanceId = attendance.id;
    this.draftRequestStatus = attendance.requestStatus;
    this.draftPaymentStatus = attendance.paymentStatus;
    this.draftDepositType = attendance.depositType ?? 'percentage';
    this.draftDepositValue = attendance.depositValue ?? 0;
    this.editErrorMessage = '';
  }

  cancelEdit(): void {
    this.editingAttendanceId = '';
    this.editErrorMessage = '';
  }

  saveEdit(attendance: SavedAttendance): void {
    if (this.isSavingEdit) return;
    if (this.draftPaymentStatus === 'deposit-received') {
      const maxValue = this.draftDepositType === 'percentage' ? 100 : attendance.total;
      if (!Number.isFinite(this.draftDepositValue)
        || this.draftDepositValue <= 0
        || this.draftDepositValue > maxValue) {
        this.editErrorMessage = this.draftDepositType === 'percentage'
          ? 'Informe um sinal maior que 0% e menor ou igual a 100%.'
          : 'Informe um sinal maior que R$ 0 e menor ou igual ao total.';
        return;
      }
    }

    this.isSavingEdit = true;
    this.attendanceData.updatePaymentDetails(
      attendance.id,
      this.draftRequestStatus,
      this.draftPaymentStatus,
      this.draftDepositType,
      this.draftDepositValue
    ).subscribe({
      next: (updatedAttendance) => {
        this.editingAttendanceId = '';
        this.editErrorMessage = '';
        this.statusMessage = `Status do atendimento ${this.formatAttendanceId(updatedAttendance.id)} atualizado.`;
      },
      error: (error: unknown) => {
        this.editErrorMessage = this.describeError(error, 'Não foi possível atualizar o atendimento.');
        this.isSavingEdit = false;
      },
      complete: () => this.isSavingEdit = false
    });
  }

  previewDepositAmount(attendance: SavedAttendance): number {
    if (this.draftPaymentStatus === 'paid') return attendance.depositAmount ?? 0;
    if (this.draftPaymentStatus !== 'deposit-received' || this.draftDepositValue <= 0) return 0;
    return this.draftDepositType === 'percentage'
      ? attendance.total * this.draftDepositValue / 100
      : this.draftDepositValue;
  }

  paidAmount(attendance: SavedAttendance): number {
    if (attendance.amountPaid !== undefined) return attendance.amountPaid;
    if (attendance.paymentStatus === 'paid') return attendance.total;
    if (attendance.paymentStatus === 'deposit-received') return attendance.depositAmount ?? 0;
    return 0;
  }

  remainingAmount(attendance: SavedAttendance): number {
    return Math.max(0, attendance.total - this.paidAmount(attendance));
  }

  previewPaidAmount(attendance: SavedAttendance): number {
    if (this.draftPaymentStatus === 'paid') return attendance.total;
    if (this.draftPaymentStatus === 'deposit-received') return this.previewDepositAmount(attendance);
    return 0;
  }

  previewRemainingAmount(attendance: SavedAttendance): number {
    return Math.max(0, attendance.total - this.previewPaidAmount(attendance));
  }

  printAttendance(attendance: SavedAttendance): void {
    this.printableAttendance = attendance;
    setTimeout(() => window.print());
  }

  resetPage(): void {
    this.currentPage = 0;
  }

  previousPage(): void {
    if (this.currentPage > 0) this.currentPage--;
  }

  nextPage(): void {
    if (this.currentPage + 1 < this.totalPages) this.currentPage++;
  }

  formatAttendanceId(id: string): string {
    return id.length > 8 ? id.slice(0, 8).toUpperCase() : id.toUpperCase();
  }

  formatCreatedAt(value: string): string {
    return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  requestStatusLabel(status: RequestStatus): string {
    return this.requestStatuses.find((item) => item.value === status)?.label ?? status;
  }

  paymentStatusLabel(status: PaymentStatus): string {
    return this.paymentStatuses.find((item) => item.value === status)?.label ?? status;
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private timestamp(value?: string): number {
    if (!value) return 0;
    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  private describeError(error: unknown, fallback = 'Não foi possível carregar os atendimentos.'): string {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      return detail ? `${fallback} ${detail}` : `${fallback} (HTTP ${error.status}).`;
    }
    return error instanceof Error ? `${fallback} ${error.message}` : fallback;
  }
}
