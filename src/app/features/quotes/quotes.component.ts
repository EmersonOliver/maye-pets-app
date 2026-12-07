import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { PetService, ServiceCatalogService } from '../services/service-catalog.service';

interface QuotePet {
  species: string;
  size: string;
  weight: number;
  priceAdjustment: number;
  vaccinated: boolean;
  dewormed: boolean;
  neutered: boolean;
}

interface DateRange {
  id: number;
  startDate: string;
  endDate: string;
}

interface NumericDateRange {
  start: number;
  end: number;
}

interface SavedQuote {
  clientName: string;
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
}

interface SavedQuotePet {
  species: string;
  size: string;
  weight: number;
  vaccinated: boolean;
  dewormed: boolean;
  neutered: boolean;
  unitRate: number;
  subtotal: number;
}

const STORAGE_KEY = 'maye-pets.quotes';
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-quotes',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './quotes.component.html'
})
export class QuotesComponent {
  readonly scheduleModes = [
    { id: 'daily', label: 'Todos os dias' },
    { id: 'weekly', label: 'Semanalmente' }
  ];
  readonly speciesOptions = ['Cachorro', 'Gato', 'Coelho', 'Pássaro', 'Réptil', 'Peixe', 'Outro'];
  readonly weekdays = [
    { value: 1, label: 'Segunda-feira' },
    { value: 2, label: 'Terça-feira' },
    { value: 3, label: 'Quarta-feira' },
    { value: 4, label: 'Quinta-feira' },
    { value: 5, label: 'Sexta-feira' },
    { value: 6, label: 'Sábado' },
    { value: 0, label: 'Domingo' }
  ];
  serviceType = 'visit';
  baseRate = 65;
  pets: QuotePet[] = [this.createPet()];
  clientName = '';
  scheduleMode: 'daily' | 'weekly' = 'daily';
  selectedWeekdays = [2, 4];
  dateRanges: DateRange[] = [this.createDateRange()];
  travelFee = 12;
  savedMessage = '';
  printableQuote: SavedQuote | null = null;
  readonly savedQuotes: SavedQuote[];
  private nextDateRangeId = 2;

  constructor(route: ActivatedRoute, private readonly serviceCatalog: ServiceCatalogService) {
    const storedQuotes = localStorage.getItem(STORAGE_KEY);
    this.savedQuotes = storedQuotes ? JSON.parse(storedQuotes) as SavedQuote[] : [];
    const firstActiveService = this.serviceCatalog.activeServices[0];
    if (firstActiveService) this.serviceType = firstActiveService.id;
    this.updateServiceRate(route.snapshot.queryParamMap.get('service') ?? this.serviceType);
  }

  get services(): readonly PetService[] {
    return this.serviceCatalog.activeServices;
  }

  get selectedServiceName(): string {
    return this.serviceCatalog.findActiveById(this.serviceType)?.title ?? 'Serviço';
  }

  get occurrenceCount(): number {
    return this.mergedDateRanges().reduce((total, range) => total + this.countOccurrences(range), 0);
  }

  get frequencyDescription(): string {
    if (this.scheduleMode === 'daily') return 'Todos os dias';
    const selectedDays = this.weekdays
      .filter((day) => this.selectedWeekdays.includes(day.value))
      .map((day) => day.label.toLocaleLowerCase('pt-BR'));
    if (!selectedDays.length) return 'Selecione ao menos um dia';
    const dayDescription = selectedDays.length > 1
      ? `${selectedDays.slice(0, -1).join(', ')} e ${selectedDays[selectedDays.length - 1]}`
      : selectedDays[0];
    return `Semanalmente · ${dayDescription}`;
  }

  get periodDescription(): string {
    if (this.invalidDateRangeCount) return 'Períodos incompletos ou inválidos';
    return this.dateRanges.map((range) => {
      const start = this.formatDate(range.startDate);
      const end = this.formatDate(range.endDate);
      return start === end ? start : `${start} a ${end}`;
    }).join(' · ');
  }

  get invalidDateRangeCount(): number {
    return this.dateRanges.filter((range) => !this.toTimestamp(range.startDate)
      || !this.toTimestamp(range.endDate)
      || this.toTimestamp(range.endDate)! < this.toTimestamp(range.startDate)!).length;
  }

  get usesTravelFee(): boolean {
    return this.serviceCatalog.findById(this.serviceType)?.chargeTravel ?? false;
  }

  get petRate(): number {
    return this.pets.reduce((total, pet) => total + this.petRateFor(pet), 0);
  }

  get total(): number {
    return this.occurrenceCount * (this.petRate + (this.usesTravelFee ? Math.max(0, this.travelFee) : 0));
  }

  updateServiceRate(serviceId: string): void {
    const service = this.serviceCatalog.findActiveById(serviceId);
    if (service) {
      this.serviceType = service.id;
      this.baseRate = service.baseRate;
    }
  }

  addPet(): void {
    this.pets.push(this.createPet());
  }

  addDateRange(): void {
    this.dateRanges.push({ id: this.nextDateRangeId++, startDate: '', endDate: '' });
  }

  removeDateRange(index: number): void {
    if (this.dateRanges.length > 1) this.dateRanges.splice(index, 1);
  }

  toggleWeekday(weekday: number, event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    this.selectedWeekdays = checkbox.checked
      ? [...this.selectedWeekdays, weekday]
      : this.selectedWeekdays.filter((day) => day !== weekday);
  }

  isWeekdaySelected(weekday: number): boolean {
    return this.selectedWeekdays.includes(weekday);
  }

  isDateRangeInvalid(range: DateRange): boolean {
    const start = this.toTimestamp(range.startDate);
    const end = this.toTimestamp(range.endDate);
    return start === null || end === null || end < start;
  }

  removePet(index: number): void {
    if (this.pets.length > 1) this.pets.splice(index, 1);
  }

  sizeSurcharge(pet: QuotePet): number {
    if (pet.size === 'Médio') return 12;
    if (pet.size === 'Grande') return 25;
    return 0;
  }

  weightSurcharge(pet: QuotePet): number {
    return Math.max(0, Math.floor(Math.max(0, pet.weight) / 10) * 3);
  }

  petRateFor(pet: QuotePet): number {
    return Math.max(0, this.baseRate) + Math.max(0, pet.priceAdjustment) + this.sizeSurcharge(pet) + this.weightSurcharge(pet);
  }

  saveQuote(): void {
    if (!this.serviceCatalog.findActiveById(this.serviceType)) {
      this.savedMessage = 'Selecione um serviço ativo para preparar o orçamento.';
      return;
    }
    if (!this.clientName.trim()) {
      this.savedMessage = 'Informe o nome do cliente para identificar o orçamento.';
      return;
    }
    if (this.invalidDateRangeCount) {
      this.savedMessage = 'Revise as datas de início e fim de cada período.';
      return;
    }
    if (!this.occurrenceCount) {
      this.savedMessage = 'Selecione ao menos um dia da semana para calcular o orçamento.';
      return;
    }
    const issuedAt = new Date();
    const quote: SavedQuote = {
      clientName: this.clientName.trim(),
      serviceId: this.serviceType,
      serviceName: this.selectedServiceName,
      frequencyDescription: this.frequencyDescription,
      periodDescription: this.periodDescription,
      petCount: this.pets.length,
      occurrenceCount: this.occurrenceCount,
      total: this.total,
      createdOn: issuedAt.toLocaleDateString('pt-BR'),
      quoteNumber: this.createQuoteNumber(issuedAt),
      issuedAt: issuedAt.toISOString(),
      petDetails: this.pets.map((pet) => ({
        species: pet.species,
        size: pet.size,
        weight: pet.weight,
        vaccinated: pet.vaccinated,
        dewormed: pet.dewormed,
        neutered: pet.neutered,
        unitRate: this.petRateFor(pet),
        subtotal: this.petRateFor(pet) * this.occurrenceCount
      })),
      careSubtotal: this.petRate * this.occurrenceCount,
      travelFeePerOccurrence: this.usesTravelFee ? Math.max(0, this.travelFee) : 0,
      travelTotal: this.usesTravelFee ? Math.max(0, this.travelFee) * this.occurrenceCount : 0
    };
    this.savedQuotes.unshift(quote);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.savedQuotes));
    this.savedMessage = `Orçamento de ${this.formatCurrency(quote.total)} salvo para ${quote.clientName}.`;
  }

  printQuote(quote: SavedQuote): void {
    this.printableQuote = quote;
    setTimeout(() => window.print());
  }

  formatIssuedAt(value?: string): string {
    if (!value) return 'Data e hora não registradas';
    return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
  }

  formatQuoteReference(value?: string): string {
    return value ?? 'Referência indisponível';
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private createDateRange(): DateRange {
    const today = this.toDateInputValue(new Date());
    return { id: 1, startDate: today, endDate: today };
  }

  private toDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private toTimestamp(value: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const timestamp = new Date(`${value}T00:00:00.000Z`).getTime();
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
    return timestamp;
  }

  private mergedDateRanges(): NumericDateRange[] {
    const ranges = this.dateRanges
      .map((range) => ({ start: this.toTimestamp(range.startDate), end: this.toTimestamp(range.endDate) }))
      .filter((range): range is NumericDateRange => range.start !== null && range.end !== null && range.end >= range.start)
      .sort((left, right) => left.start - right.start);
    const merged: NumericDateRange[] = [];

    for (const range of ranges) {
      const previous = merged[merged.length - 1];
      if (previous && range.start <= previous.end + DAY_IN_MILLISECONDS) {
        previous.end = Math.max(previous.end, range.end);
      } else {
        merged.push({ ...range });
      }
    }
    return merged;
  }

  private countOccurrences(range: NumericDateRange): number {
    const dayCount = Math.floor((range.end - range.start) / DAY_IN_MILLISECONDS) + 1;
    if (this.scheduleMode === 'daily') return dayCount;
    if (!this.selectedWeekdays.length) return 0;

    const completeWeeks = Math.floor(dayCount / 7);
    const remainingDays = dayCount % 7;
    let count = completeWeeks * this.selectedWeekdays.length;
    const firstWeekday = new Date(range.start).getUTCDay();
    for (let day = 0; day < remainingDays; day++) {
      const weekday = (firstWeekday + day) % 7;
      if (this.selectedWeekdays.includes(weekday)) count++;
    }
    return count;
  }

  private formatDate(value: string): string {
    const timestamp = this.toTimestamp(value);
    return timestamp === null ? '' : new Date(timestamp).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  }

  private createQuoteNumber(issuedAt: Date): string {
    const timestamp = issuedAt.toISOString().replace(/\D/g, '').slice(0, 14);
    return `MP-${timestamp}-${crypto.randomUUID().toUpperCase()}`;
  }

  private createPet(): QuotePet {
    return { species: 'Cachorro', size: 'Médio', weight: 12, priceAdjustment: 0, vaccinated: true, dewormed: true, neutered: false };
  }
}
