import { Injectable } from '@angular/core';
import { PaymentStatus, RequestStatus } from '../quotes/quote-data.service';
import { DepositType, SavedAttendance } from './model/attendance.model';

const STORAGE_KEY = 'maye-pets.attendances';

@Injectable({ providedIn: 'root' })
export class AttendanceDataService {
  private attendanceList: SavedAttendance[] = this.readAttendances();

  get attendances(): readonly SavedAttendance[] {
    return this.attendanceList;
  }

  add(attendance: SavedAttendance): void {
    this.attendanceList = [attendance, ...this.attendanceList];
    this.persist();
  }

  updatePaymentDetails(
    id: string,
    requestStatus: RequestStatus,
    paymentStatus: PaymentStatus,
    depositType: DepositType,
    depositValue: number
  ): void {
    const index = this.attendanceList.findIndex((attendance) => attendance.id === id);
    if (index < 0) throw new Error(`Atendimento não encontrado: ${id}`);

    const attendance = this.attendanceList[index];
    if (paymentStatus === 'deposit-received') {
      const maxValue = depositType === 'percentage' ? 100 : attendance.total;
      if (!Number.isFinite(depositValue) || depositValue <= 0 || depositValue > maxValue) {
        throw new Error('O valor do sinal deve ser positivo e não pode ultrapassar o total do atendimento.');
      }
    }

    const isDepositReceived = paymentStatus === 'deposit-received';
    const depositAmount = isDepositReceived
      ? depositType === 'percentage'
        ? attendance.total * depositValue / 100
        : depositValue
      : paymentStatus === 'pending'
        ? 0
        : attendance.depositAmount ?? 0;

    this.attendanceList[index] = {
      ...attendance,
      requestStatus,
      paymentStatus,
      depositType: isDepositReceived ? depositType : attendance.depositType,
      depositValue: isDepositReceived ? depositValue : attendance.depositValue,
      depositAmount,
      amountPaid: paymentStatus === 'paid' ? attendance.total : depositAmount
    };
    this.persist();
  }

  updateAdditionalServices(id: string, additions: SavedAttendance['additionalServices']): void {
    const index = this.attendanceList.findIndex((attendance) => attendance.id === id);
    if (index < 0) throw new Error(`Atendimento não encontrado: ${id}`);
    const additionalTotal = additions.reduce((total, addition) => total + addition.totalAmount, 0);
    this.attendanceList[index] = {
      ...this.attendanceList[index],
      additionalServices: additions,
      total: this.attendanceList[index].originalTotal + additionalTotal
    };
    this.persist();
  }

  findByQuoteId(quoteId: string): SavedAttendance | undefined {
    return this.attendanceList.find((attendance) => attendance.quoteId === quoteId);
  }

  private readAttendances(): SavedAttendance[] {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored) as SavedAttendance[];
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.attendanceList));
  }
}
