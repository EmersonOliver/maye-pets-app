import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { debounceTime, forkJoin, map, Subject, switchMap } from 'rxjs';
import { PetService, ServiceCatalogService } from '../services/service-catalog.service';
import { ClientDataService } from '../clients/client-data.service';
import { Client, NewClient } from '../clients/client.model';
import { NewQuote, QuoteDataService, SavedQuote } from './quote-data.service';

interface QuotePet {
  name: string;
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

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-quotes',
  standalone: true,
  imports: [FormsModule, RouterLink],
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
  clientPhone = '';
  clientEmail = '';
  clientAddress = '';
  selectedClientId = '';
  clientSearchTerm = '';
  clientSearchResults: Client[] = [];
  clientSearchOpen = false;
  clients: Client[] = [];
  clientsLoading = true;
  clientErrorMessage = '';
  serviceErrorMessage = '';
  quotesErrorMessage = '';
  servicesLoading = true;
  quotesLoading = true;
  isSavingQuote = false;
  scheduleMode: 'daily' | 'weekly' = 'daily';
  selectedWeekdays = [2, 4];
  dateRanges: DateRange[] = [this.createDateRange()];
  travelFee = 12;
  savedMessage = '';
  printableQuote: SavedQuote | null = null;
  private nextDateRangeId = 2;
  private readonly clientSearchTerms = new Subject<string>();

  constructor(
    route: ActivatedRoute,
    private readonly serviceCatalog: ServiceCatalogService,
    private readonly clientData: ClientDataService,
    private readonly quoteData: QuoteDataService,
    destroyRef: DestroyRef
  ) {
    const requestedServiceId = route.snapshot.queryParamMap.get('service');
    this.serviceCatalog.loadServices().subscribe({
      next: (services) => {
        const selectedService = services.find((service) => service.id === requestedServiceId && service.active)
          ?? services.find((service) => service.active);
        if (selectedService) this.updateServiceRate(selectedService.id);
      },
      error: (error: unknown) => {
        this.serviceErrorMessage = this.describeApiError(error, 'Não foi possível carregar os serviços.');
        this.servicesLoading = false;
      },
      complete: () => this.servicesLoading = false
    });
    this.quoteData.loadQuotes().subscribe({
      error: (error: unknown) => {
        this.quotesErrorMessage = this.describeApiError(error, 'Não foi possível carregar os orçamentos.');
        this.quotesLoading = false;
      },
      complete: () => this.quotesLoading = false
    });
    this.loadClients();
    this.clientSearchTerms.pipe(
      debounceTime(250),
      switchMap((term) => this.searchClients(term)),
      takeUntilDestroyed(destroyRef)
    ).subscribe({
      next: (clients) => {
        this.clientSearchResults = clients;
        this.clients = this.mergeClients(this.clients, clients);
        this.clientsLoading = false;
      },
      error: (error: unknown) => {
        this.clientErrorMessage = this.describeApiError(error, 'Não foi possível buscar os clientes.');
        this.clientsLoading = false;
      }
    });
  }

  get savedQuotes(): readonly SavedQuote[] {
    return this.quoteData.quotes;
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

  selectClient(clientId: string): void {
    this.selectedClientId = clientId;
    const client = this.clients.find((item) => item.id === clientId)
      ?? this.clientSearchResults.find((item) => item.id === clientId);
    this.clientSearchOpen = false;
    this.clientSearchTerm = client ? `${client.name} · ${client.phone}` : '';
    this.clientName = client?.name ?? '';
    this.clientPhone = client?.phone ?? '';
    this.clientEmail = client?.email ?? '';
    this.clientAddress = client?.address ?? '';
    this.pets = client?.pets.length
      ? client.pets.map((pet) => ({
        name: pet.name,
        species: pet.species,
        size: pet.size,
        weight: pet.weight ?? 0,
        priceAdjustment: 0,
        vaccinated: pet.vaccinated,
        dewormed: pet.dewormed,
        neutered: pet.neutered
      }))
      : [this.createPet()];
  }

  onClientSearchTermChange(term: string): void {
    if (this.selectedClientId) {
      this.clearClientSelection();
    }
    this.clientSearchTerm = term;
    this.clientSearchOpen = true;
    this.clientSearchTerms.next(term.trim());
  }

  openClientSearch(): void {
    this.clientSearchOpen = true;
  }

  clearClientSelection(): void {
    this.selectedClientId = '';
    this.clientSearchTerm = '';
    this.clientName = '';
    this.clientPhone = '';
    this.clientEmail = '';
    this.clientAddress = '';
    this.pets = [this.createPet()];
  }

  updateServiceRate(serviceId: string): void {
    const service = this.serviceCatalog.findActiveById(serviceId);
    if (service) {
      this.serviceType = service.id;
      this.baseRate = service.baseRate;
    }
  }

  addPet(): void {
    this.pets.push(this.createPet(`Pet ${this.pets.length + 1}`));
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
    if (this.isSavingQuote) return;
    if (!this.serviceCatalog.findActiveById(this.serviceType)) {
      this.savedMessage = 'Selecione um serviço ativo para preparar o orçamento.';
      return;
    }
    if (!this.clientName.trim()) {
      this.savedMessage = 'Informe o nome do cliente para identificar o orçamento.';
      return;
    }
    if (this.pets.some((pet) => !pet.name.trim() || !pet.species.trim())) {
      this.savedMessage = 'Informe o nome e a espécie de cada pet para salvar o orçamento.';
      return;
    }
    const existingClient = this.selectedClientId
      ? this.clients.find((client) => client.id === this.selectedClientId)
      : this.clientData.findActiveByName(this.clientName);
    if (this.selectedClientId && !existingClient) {
      this.savedMessage = 'O cliente selecionado não está mais disponível. Atualize a lista e tente novamente.';
      return;
    }
    if (!existingClient && !this.clientPhone.trim()) {
      this.savedMessage = 'Informe o telefone para cadastrar o novo cliente automaticamente.';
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

    this.isSavingQuote = true;
    this.savedMessage = '';
    if (existingClient) {
      this.saveQuoteForClient(existingClient.id);
      return;
    }

    const newClient: NewClient = {
      name: this.clientName.trim(),
      phone: this.clientPhone.trim(),
      email: this.clientEmail.trim() || null,
      address: this.clientAddress.trim(),
      pets: this.pets.map((pet) => ({
        name: pet.name.trim(),
        species: pet.species.trim(),
        size: pet.size,
        weight: pet.weight,
        vaccinated: pet.vaccinated,
        dewormed: pet.dewormed,
        neutered: pet.neutered
      }))
    };
    this.clientData.create(newClient).subscribe({
      next: (createdClient) => {
        this.clients = [createdClient, ...this.clients.filter((client) => client.id !== createdClient.id)];
        this.selectedClientId = createdClient.id;
        this.saveQuoteForClient(createdClient.id);
      },
      error: (error: unknown) => {
        this.savedMessage = this.describeApiError(error, 'Não foi possível cadastrar o cliente e salvar o orçamento.');
        this.isSavingQuote = false;
      }
    });
  }

  private saveQuoteForClient(clientId: string): void {
    const issuedAt = new Date();
    const quoteNumber = this.createQuoteNumber(issuedAt);
    const quote: NewQuote = {
      clientName: this.clientName.trim(),
      clientId,
      serviceId: this.serviceType,
      serviceName: this.selectedServiceName,
      frequencyDescription: this.frequencyDescription,
      periodDescription: this.periodDescription,
      petCount: this.pets.length,
      occurrenceCount: this.occurrenceCount,
      total: this.total,
      createdOn: issuedAt.toISOString().slice(0, 10),
      quoteNumber,
      issuedAt: issuedAt.toISOString(),
      petDetails: this.pets.map((pet) => ({
        name: pet.name,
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
      travelTotal: this.usesTravelFee ? Math.max(0, this.travelFee) * this.occurrenceCount : 0,
      requestStatus: 'pending',
      paymentStatus: 'pending'
    };
    this.quoteData.add(quote).subscribe({
      next: (savedQuote: SavedQuote) => {
        this.savedMessage = `Orçamento de ${this.formatCurrency(savedQuote.total)} salvo para ${savedQuote.clientName}.`;
      },
      error: (error: unknown) => {
        this.savedMessage = this.describeApiError(error, 'Não foi possível salvar o orçamento.');
        this.isSavingQuote = false;
      },
      complete: () => this.isSavingQuote = false
    });
  }

  private loadClients(): void {
    this.clientsLoading = true;
    this.clientData.searchClients({ active: true }).subscribe({
      next: (clients) => this.clients = clients,
      error: (error: unknown) => {
        this.clientErrorMessage = this.describeApiError(error, 'Não foi possível carregar os clientes cadastrados.');
        this.clientsLoading = false;
      },
      complete: () => this.clientsLoading = false
    });
  }

  private searchClients(term: string) {
    if (!term) {
      return this.clientData.searchClients({ active: true });
    }

    this.clientsLoading = true;
    return forkJoin([
      this.clientData.searchClients({ name: term, active: true }),
      this.clientData.searchClients({ phone: term, active: true })
    ]).pipe(
      map(([byName, byPhone]) => {
        const unique = new Map<string, Client>();
        for (const client of [...byName, ...byPhone]) unique.set(client.id, client);
        return Array.from(unique.values());
      })
    );
  }

  private mergeClients(current: Client[], additions: Client[]): Client[] {
    const unique = new Map<string, Client>();
    for (const client of [...current, ...additions]) unique.set(client.id, client);
    return Array.from(unique.values());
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

  private createPet(name = 'Pet 1'): QuotePet {
    return { name, species: 'Cachorro', size: 'Médio', weight: 12, priceAdjustment: 0, vaccinated: true, dewormed: true, neutered: false };
  }

  private describeApiError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      return detail ? `${fallback} ${detail}` : `${fallback} (HTTP ${error.status}).`;
    }
    if (error instanceof Error) return `${fallback} ${error.message}`;
    return fallback;
  }
}
