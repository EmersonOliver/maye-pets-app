import { Injectable } from '@angular/core';
import { SavedAttendance } from './model/attendance.model';
import { AttendanceDataService } from './attendance-data.service';

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const PERIOD_PATTERN = /(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})(?:\s+a\s+(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}))?/g;
const WEEKDAY_NAMES = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado'
];

export interface CalendarAppointment {
  id: string;
  attendanceId: string;
  dateKey: string;
  petNames: string;
  clientName: string;
  serviceName: string;
  requestStatus: SavedAttendance['requestStatus'];
  icon: string;
  color: string;
}

@Injectable({ providedIn: 'root' })
export class AttendanceCalendarService {
  constructor(private readonly attendanceData: AttendanceDataService) {}

  get appointments(): CalendarAppointment[] {
    const today = this.toLocalDateKey(new Date());
    return this.attendanceData.attendances
      .filter((attendance) => attendance.requestStatus === 'confirmed'
        || attendance.requestStatus === 'in-progress')
      .flatMap((attendance) => this.appointmentsFor(attendance, today))
      .sort((left, right) => left.dateKey.localeCompare(right.dateKey)
        || left.clientName.localeCompare(right.clientName, 'pt-BR'));
  }

  private appointmentsFor(attendance: SavedAttendance, today: string): CalendarAppointment[] {
    const dates = new Set<string>();
    const frequencyDescription = attendance.frequencyDescription
      ?? attendance.quoteSnapshot?.frequencyDescription
      ?? 'Todos os dias';
    const scheduledWeekdays = this.weekdaysFor(frequencyDescription);

    for (const [start, end] of this.parsePeriods(attendance.periodDescription)) {
      for (const dateKey of this.expandRange(start, end, today, scheduledWeekdays)) dates.add(dateKey);
    }

    for (const addition of attendance.additionalServices) {
      for (const range of addition.ranges) {
        const start = this.toDateKeyFromValue(range.startDate);
        const end = this.toDateKeyFromValue(range.endDate);
        if (start && end) {
          for (const dateKey of this.expandRange(start, end, today)) dates.add(dateKey);
        }
      }
    }

    const visual = this.serviceVisual(attendance.serviceName, attendance.serviceId);
    const petNames = (attendance.petDetails ?? attendance.quoteSnapshot?.petDetails)
      ?.map((pet) => pet.name?.trim())
      .filter((name): name is string => Boolean(name))
      .join(' e ')
      || `${attendance.petCount} ${attendance.petCount === 1 ? 'pet' : 'pets'}`;

    return Array.from(dates, (dateKey) => ({
      id: `${attendance.id}-${dateKey}`,
      attendanceId: attendance.id,
      dateKey,
      petNames,
      clientName: attendance.clientName,
      serviceName: attendance.serviceName,
      requestStatus: attendance.requestStatus,
      ...visual
    }));
  }

  private parsePeriods(description: string): Array<[string, string]> {
    const ranges: Array<[string, string]> = [];
    for (const match of description.matchAll(PERIOD_PATTERN)) {
      const start = this.toDateKeyFromValue(match[1]);
      const end = this.toDateKeyFromValue(match[2] ?? match[1]);
      if (start && end && end >= start) ranges.push([start, end]);
    }
    return ranges;
  }

  private weekdaysFor(description: string): Set<number> | undefined {
    const normalized = description.toLocaleLowerCase('pt-BR');
    if (!normalized.startsWith('semanalmente')) return undefined;
    const selected = new Set<number>();
    WEEKDAY_NAMES.forEach((name, day) => {
      if (normalized.includes(name)) selected.add(day);
    });
    return selected.size ? selected : undefined;
  }

  private expandRange(
    start: string,
    end: string,
    today: string,
    weekdays?: Set<number>
  ): string[] {
    const startTime = Date.parse(`${start}T00:00:00.000Z`);
    const endTime = Date.parse(`${end}T00:00:00.000Z`);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime) return [];

    const firstUpcomingDay = Math.max(startTime, Date.parse(`${today}T00:00:00.000Z`));
    const dates: string[] = [];
    for (let time = firstUpcomingDay; time <= endTime; time += DAY_IN_MILLISECONDS) {
      const date = new Date(time);
      if (!weekdays || weekdays.has(date.getUTCDay())) dates.push(this.toDateKey(date));
    }
    return dates;
  }

  private toDateKeyFromValue(value: string | undefined): string | undefined {
    if (!value) return undefined;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
      ?? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (!match) return undefined;

    const isIsoDate = value.includes('-');
    const [year, month, day] = isIsoDate
      ? match.slice(1).map(Number)
      : [Number(match[3]), Number(match[2]), Number(match[1])];
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      return undefined;
    }
    return this.toDateKey(date);
  }

  private toDateKey(date: Date): string {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  private toLocalDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private serviceVisual(serviceName: string, serviceId?: string): Pick<CalendarAppointment, 'icon' | 'color'> {
    const normalizedName = serviceName.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (serviceId === 'boarding' || normalizedName.includes('hotelzinho') || normalizedName.includes('hosped')) {
      return { icon: 'bi-house-heart', color: 'lavender' };
    }
    if (normalizedName.includes('passeio')) return { icon: 'bi-sun', color: 'peach' };
    if (normalizedName.includes('creche') || normalizedName.includes('day care')) {
      return { icon: 'bi-balloon-heart', color: 'lavender' };
    }
    if (normalizedName.includes('visita')) return { icon: 'bi-house-heart', color: 'mint' };
    return { icon: 'bi-stars', color: 'butter' };
  }
}
