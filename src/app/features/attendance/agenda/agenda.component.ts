import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AttendanceCalendarService, CalendarAppointment } from '../attendance-calendar.service';
import { AttendanceDataService } from '../attendance-data.service';

interface CalendarDay {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  appointments: CalendarAppointment[];
}

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './agenda.component.html'
})
export class AgendaComponent {
  readonly weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  currentMonth: Date;
  selectedDateKey: string;
  attendanceLoading = true;
  errorMessage = '';

  constructor(
    private readonly calendar: AttendanceCalendarService,
    private readonly attendanceData: AttendanceDataService
  ) {
    const today = this.toLocalDateKey(new Date());
    this.selectedDateKey = today;
    this.currentMonth = this.dateFromKey(this.selectedDateKey);
    this.loadAttendances();
  }

  loadAttendances(): void {
    this.attendanceLoading = true;
    this.errorMessage = '';
    this.attendanceData.loadAttendances().subscribe({
      error: (error: unknown) => {
        this.errorMessage = this.describeError(error);
        this.attendanceLoading = false;
      },
      complete: () => {
        const firstUpcoming = this.appointments[0];
        if (firstUpcoming) {
          this.selectedDateKey = firstUpcoming.dateKey;
          this.currentMonth = this.dateFromKey(this.selectedDateKey);
        }
        this.attendanceLoading = false;
      }
    });
  }

  get monthLabel(): string {
    return this.currentMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }

  get calendarDays(): CalendarDay[] {
    const year = this.currentMonth.getFullYear();
    const month = this.currentMonth.getMonth();
    const firstWeekdayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const startTime = Date.UTC(year, month, 1 - firstWeekdayOffset);
    const today = this.toLocalDateKey(new Date());
    const appointments = this.appointments;

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(startTime + index * DAY_IN_MILLISECONDS);
      const dateKey = this.toUtcDateKey(date);
      return {
        dateKey,
        dayNumber: date.getUTCDate(),
        inCurrentMonth: date.getUTCMonth() === month,
        isToday: dateKey === today,
        appointments: appointments.filter((appointment) => appointment.dateKey === dateKey)
      };
    });
  }

  get appointments(): CalendarAppointment[] {
    return this.calendar.appointments;
  }

  get selectedAppointments(): CalendarAppointment[] {
    return this.appointments.filter((appointment) => appointment.dateKey === this.selectedDateKey);
  }

  get nextSevenDaysCount(): number {
    const today = Date.parse(`${this.toLocalDateKey(new Date())}T00:00:00.000Z`);
    const lastDay = today + 6 * DAY_IN_MILLISECONDS;
    const appointments = this.appointments;
    return appointments.filter((appointment) => {
      const date = Date.parse(`${appointment.dateKey}T00:00:00.000Z`);
      return date >= today && date <= lastDay;
    }).length;
  }

  previousMonth(): void {
    this.currentMonth = new Date(this.currentMonth.getFullYear(), this.currentMonth.getMonth() - 1, 1);
  }

  nextMonth(): void {
    this.currentMonth = new Date(this.currentMonth.getFullYear(), this.currentMonth.getMonth() + 1, 1);
  }

  goToToday(): void {
    this.currentMonth = new Date();
    this.selectedDateKey = this.toLocalDateKey(new Date());
  }

  selectDate(dateKey: string): void {
    this.selectedDateKey = dateKey;
    const selectedDate = this.dateFromKey(dateKey);
    if (selectedDate.getMonth() !== this.currentMonth.getMonth()
      || selectedDate.getFullYear() !== this.currentMonth.getFullYear()) {
      this.currentMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    }
  }

  formatDate(dateKey: string, options: Intl.DateTimeFormatOptions): string {
    return this.dateFromKey(dateKey).toLocaleDateString('pt-BR', options);
  }

  calendarDayLabel(day: CalendarDay): string {
    const date = this.formatDate(day.dateKey, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    const count = day.appointments.length;
    return count ? `${date}, ${count} ${count === 1 ? 'atendimento' : 'atendimentos'}` : date;
  }

  statusLabel(status: CalendarAppointment['requestStatus']): string {
    return status === 'in-progress' ? 'Em andamento' : 'Confirmado';
  }

  private dateFromKey(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private toLocalDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private toUtcDateKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      return detail
        ? `Não foi possível carregar os atendimentos. ${detail}`
        : `Não foi possível carregar os atendimentos (HTTP ${error.status}).`;
    }
    return error instanceof Error
      ? `Não foi possível carregar os atendimentos. ${error.message}`
      : 'Não foi possível carregar os atendimentos.';
  }
}
