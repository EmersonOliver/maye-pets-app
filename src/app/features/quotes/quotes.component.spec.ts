import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DestroyRef } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { QuotesComponent } from './quotes.component';
import { ServiceCatalogService } from '../services/service-catalog.service';
import { ClientDataService } from '../clients/client-data.service';
import { QuoteDataService } from './quote-data.service';
import { Client } from '../clients/client.model';
import { of } from 'rxjs';

function createQuotesComponent(
  serviceId?: string,
  configureCatalog?: (catalog: ServiceCatalogService) => void,
  clientData = jasmine.createSpyObj<ClientDataService>('ClientDataService', ['findActiveByName', 'searchClients', 'create'])
): QuotesComponent {
  const createdClient: Client = {
    id: 'created-client',
    active: true,
    name: 'Mariana Oliveira',
    phone: '11999990000',
    email: null,
    address: '',
    pets: []
  };
  clientData.searchClients.and.returnValue(of([]));
  clientData.findActiveByName.and.returnValue(undefined);
  clientData.create.and.returnValue(of(createdClient));
  TestBed.configureTestingModule({
    providers: [{
      provide: ActivatedRoute,
      useValue: { snapshot: { queryParamMap: convertToParamMap(serviceId ? { service: serviceId } : {}) } }
    }]
  });
  const serviceCatalog = TestBed.inject(ServiceCatalogService);
  configureCatalog?.(serviceCatalog);
  return new QuotesComponent(
    TestBed.inject(ActivatedRoute),
    serviceCatalog,
    clientData,
    new QuoteDataService(),
    TestBed.inject(DestroyRef)
  );
}

describe('QuotesComponent', () => {
  beforeEach(() => {
    localStorage.removeItem('maye-pets.quotes');
    localStorage.removeItem('maye-pets.services');
    localStorage.removeItem('maye-pets.clients');
  });

  it('counts all dates across multiple daily periods', () => {
    const component = createQuotesComponent();
    component.dateRanges[0] = { id: 1, startDate: '2026-12-10', endDate: '2026-12-15' };
    component.addDateRange();
    component.dateRanges[1] = { id: 2, startDate: '2026-12-24', endDate: '2027-01-04' };

    expect(component.occurrenceCount).toBe(18);
    expect(component.total).toBe(1656);
  });

  it('counts only checked weekdays in every selected period', () => {
    const component = createQuotesComponent();
    component.scheduleMode = 'weekly';
    component.dateRanges[0] = { id: 1, startDate: '2026-12-10', endDate: '2026-12-15' };
    component.addDateRange();
    component.dateRanges[1] = { id: 2, startDate: '2026-12-24', endDate: '2027-01-04' };

    expect(component.occurrenceCount).toBe(5);
    expect(component.frequencyDescription).toContain('terça-feira e quinta-feira');
    expect(component.total).toBe(460);
  });

  it('does not double-count dates shared by overlapping periods', () => {
    const component = createQuotesComponent();
    component.dateRanges[0] = { id: 1, startDate: '2026-12-10', endDate: '2026-12-15' };
    component.addDateRange();
    component.dateRanges[1] = { id: 2, startDate: '2026-12-15', endDate: '2026-12-24' };

    expect(component.occurrenceCount).toBe(15);
  });

  it('requires at least one weekday for weekly schedules', () => {
    const component = createQuotesComponent();
    component.scheduleMode = 'weekly';
    component.selectedWeekdays = [];

    expect(component.occurrenceCount).toBe(0);
    expect(component.total).toBe(0);
  });

  it('omits travel for daycare and recalculates when pets are added', () => {
    const component = createQuotesComponent();
    component.serviceType = 'daycare';
    component.updateServiceRate('daycare');
    component.addPet();
    component.pets[1].priceAdjustment = 15;

    expect(component.total).toBe(205);
  });

  it('saves a named quote for later', () => {
    const component = createQuotesComponent();
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    component.saveQuote();

    const storedQuotes = JSON.parse(localStorage.getItem('maye-pets.quotes') ?? '[]');
    expect(storedQuotes[0].clientName).toBe('Mariana Oliveira');
    expect(storedQuotes[0].serviceId).toBe(component.serviceType);
  });

  it('registers a quick customer with pet details before saving a pending quote', () => {
    const clientData = jasmine.createSpyObj<ClientDataService>(
      'ClientDataService',
      ['findActiveByName', 'searchClients', 'create']
    );
    const component = createQuotesComponent(undefined, undefined, clientData);
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    component.pets[0].name = 'Luna';
    component.saveQuote();

    expect(clientData.create).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Mariana Oliveira',
      phone: '11999990000',
      pets: [jasmine.objectContaining({ name: 'Luna', species: 'Cachorro' })]
    }));
    expect(component.savedQuotes[0].clientId).toBe('created-client');
    expect(component.savedQuotes[0].requestStatus).toBe('pending');
    expect(component.savedQuotes[0].paymentStatus).toBe('pending');
  });

  it('searches registered clients by name and phone instead of listing all clients', fakeAsync(() => {
    const client = {
      id: 'client-1',
      active: true,
      name: 'Joana Lima',
      phone: '11999990000',
      email: null,
      address: '',
      pets: []
    };
    const clientData = jasmine.createSpyObj<ClientDataService>(
      'ClientDataService',
      ['findActiveByName', 'searchClients', 'create']
    );
    const component = createQuotesComponent(undefined, undefined, clientData);
    clientData.searchClients.and.returnValue(of([client]));

    component.onClientSearchTermChange('119999');
    tick(300);

    expect(clientData.searchClients).toHaveBeenCalledWith({ name: '119999', active: true });
    expect(clientData.searchClients).toHaveBeenCalledWith({ phone: '119999', active: true });
    expect(component.clientSearchResults).toEqual([client]);
  }));

  it('links a quote to a uniquely matching registered client', () => {
    const client = {
      id: 'client-1',
      active: true,
      name: 'Joana Lima',
      phone: '11999990000',
      email: null,
      address: '',
      pets: []
    };
    const clientData = jasmine.createSpyObj<ClientDataService>('ClientDataService', ['findActiveByName', 'searchClients', 'create']);
    const component = createQuotesComponent(undefined, undefined, clientData);
    clientData.searchClients.and.returnValue(of([client]));
    clientData.findActiveByName.and.returnValue(client);
    component.clientName = ' joana   lima ';
    component.saveQuote();

    const storedQuotes = JSON.parse(localStorage.getItem('maye-pets.quotes') ?? '[]');
    expect(storedQuotes[0].clientId).toBe(client.id);
    expect(storedQuotes[0].requestStatus).toBe('pending');
    expect(storedQuotes[0].paymentStatus).toBe('pending');
  });

  it('initializes the selected service and its base rate from the route', () => {
    const component = createQuotesComponent('boarding');

    expect(component.serviceType).toBe('boarding');
    expect(component.baseRate).toBe(110);
    expect(component.usesTravelFee).toBeFalse();
  });

  it('uses the service catalog base rate and travel setting in the quote', () => {
    const component = createQuotesComponent('boarding', (catalog) => {
      const boarding = catalog.findById('boarding');
      if (!boarding) throw new Error('Serviço padrão de hospedagem não encontrado.');
      catalog.update({ ...boarding, baseRate: 175, chargeTravel: true });
    });

    expect(component.baseRate).toBe(175);
    expect(component.usesTravelFee).toBeTrue();
  });

  it('stores a unique reference and timestamp and opens the selected quote for printing', fakeAsync(() => {
    const component = createQuotesComponent();
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    const printSpy = spyOn(window, 'print');

    component.saveQuote();
    const firstQuote = component.savedQuotes[0];
    component.saveQuote();
    const secondQuote = component.savedQuotes[0];

    expect(firstQuote.issuedAt).toBeTruthy();
    expect(firstQuote.quoteNumber).toMatch(/^MP-\d{14}-[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}$/);
    expect(secondQuote.quoteNumber).not.toBe(firstQuote.quoteNumber);

    component.printQuote(firstQuote);
    expect(component.printableQuote).toBe(firstQuote);
    tick();
    expect(printSpy).toHaveBeenCalledTimes(1);
  }));

  it('persists service and payment status updates in quote history', () => {
    const quoteData = new QuoteDataService();
    quoteData.add({
      id: 'quote-1',
      clientName: 'Joana Lima',
      serviceName: 'Visita',
      frequencyDescription: 'Todos os dias',
      periodDescription: '10/12/2026',
      petCount: 1,
      occurrenceCount: 1,
      total: 65,
      createdOn: '10/12/2026',
      requestStatus: 'pending',
      paymentStatus: 'pending'
    });

    quoteData.updateStatus('quote-1', 'confirmed', 'deposit-received');

    const persistedQuotes = JSON.parse(localStorage.getItem('maye-pets.quotes') ?? '[]');
    expect(persistedQuotes[0].requestStatus).toBe('confirmed');
    expect(persistedQuotes[0].paymentStatus).toBe('deposit-received');
  });
});
