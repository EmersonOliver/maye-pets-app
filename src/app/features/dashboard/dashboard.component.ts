import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AttendanceCalendarService, CalendarAppointment } from '../attendance/attendance-calendar.service';
import { AttendanceDataService } from '../attendance/attendance-data.service';

interface DashboardBooking extends CalendarAppointment {
  dateLabel: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent {
  readonly todayLabel = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).toLocaleUpperCase('pt-BR');

  readonly recentClients = [
    { initials: 'CR', name: 'Camila Rodrigues', pets: 'Luna · Gata', color: 'peach' },
    { initials: 'RC', name: 'Rafael Costa', pets: 'Thor · Cachorro', color: 'mint' },
    { initials: 'JA', name: 'Juliana Alves', pets: 'Nina e Mel · Coelhas', color: 'lavender' }
  ];

  constructor(
    private readonly attendanceData: AttendanceDataService,
    private readonly calendar: AttendanceCalendarService
  ) {}

  get hotelInProgressCount(): number {
    return this.attendanceData.attendances.filter((attendance) =>
      attendance.requestStatus === 'in-progress' && this.isHotelService(attendance.serviceId, attendance.serviceName)
    ).length;
  }

  get nextBookings(): DashboardBooking[] {
    return this.uniqueUpcomingBookings().slice(0, 3).map((booking) => ({
      ...booking,
      dateLabel: this.formatDateLabel(booking.dateKey)
    }));
  }

  get additionalUpcomingCount(): number {
    return Math.max(0, this.uniqueUpcomingBookings().length - this.nextBookings.length);
  }

  get upcomingBookingCount(): number {
    return this.uniqueUpcomingBookings().length;
  }

  private uniqueUpcomingBookings(): CalendarAppointment[] {
    const unique = new Map<string, CalendarAppointment>();
    for (const appointment of this.calendar.appointments) {
      if (!unique.has(appointment.attendanceId)) unique.set(appointment.attendanceId, appointment);
    }
    return Array.from(unique.values());
  }

  private isHotelService(serviceId: string | undefined, serviceName: string): boolean {
    const normalizedName = serviceName.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return serviceId === 'boarding' || normalizedName.includes('hotelzinho') || normalizedName.includes('hosped');
  }

  private formatDateLabel(dateKey: string): string {
    const today = new Date();
    const date = new Date(`${dateKey}T00:00:00`);
    const todayKey = this.toLocalDateKey(today);
    if (dateKey === todayKey) return 'Hoje';
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (dateKey === this.toLocalDateKey(tomorrow)) return 'Amanhã';
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
  }

  private toLocalDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
