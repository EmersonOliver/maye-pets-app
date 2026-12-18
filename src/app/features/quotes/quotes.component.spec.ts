import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DestroyRef } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { Client } from '../clients/client.model';
import { ClientDataService } from '../clients/client-data.service';
import { PetService, ServiceCatalogService } from '../services/service-catalog.service';
import { QuoteDataService, SavedQuote } from './quote-data.service';
import { QuotesComponent } from './quotes.component';

const services: PetService[] = [
  {
    id: 'visit',
    title: 'Visitas em domicílio',
    subtitle: 'Pet sitter',
    description: 'Cuidado no conforto da casa.',
    baseRate: 65,
    chargeTravel: true,
    active: true,
    icon: 'bi-house-heart',
    color: 'mint',
    details: []
  },
  {
    id: 'boarding',
    title: 'Hotelzinho',
    subtitle: 'Hospedagem',
    description: 'Estadia com atenção individual.',
    baseRate: 110,
    chargeTravel: false,
    active: true,
    icon: 'bi-house-heart',
    color: 'lavender',
    details: []
  },
  {
    id: 'daycare',
    title: 'Day care',
    subtitle: 'Creche',
    description: 'Um dia cheio de companhia.',
    baseRate: 80,
    chargeTravel: false,
    active: true,
    icon: 'bi-balloon-heart',
    color: 'butter',
    details: []
  }
];

function createQuotesComponent(
  serviceId?: string,
  clientData = jasmine.createSpyObj<ClientDataService>(
    'ClientDataService',
    ['findActiveByName', 'searchClients', 'create']
  ),
  serviceResponse: PetService[] = services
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
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(serviceId ? { service: serviceId } : {}) } }
      }
    ]
  });
  const serviceCatalog = TestBed.inject(ServiceCatalogService);
  const quoteData = TestBed.inject(QuoteDataService);
  const http = TestBed.inject(HttpTestingController);
  const component = new QuotesComponent(
    TestBed.inject(ActivatedRoute),
    serviceCatalog,
    clientData,
    quoteData,
    TestBed.inject(DestroyRef)
  );
  http.expectOne('/api/mayepets/services').flush(serviceResponse);
  http.expectOne((request) => request.url === '/api/mayepets/quotes').flush({ content: [] });
  return component;
}

function saveQuoteThroughApi(component: QuotesComponent, id: string): void {
  const http = TestBed.inject(HttpTestingController);
  const request = http.expectOne((pending) => pending.url === '/api/mayepets/quotes' && pending.method === 'POST');
  request.flush({ ...request.request.body, id });
}

describe('QuotesComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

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
    component.updateServiceRate('daycare');
    component.addPet();
    component.pets[1].priceAdjustment = 15;

    expect(component.total).toBe(205);
  });

  it('saves a named quote through the REST contract', () => {
    const component = createQuotesComponent();
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    component.saveQuote();

    const request = TestBed.inject(HttpTestingController).expectOne(
      (pending) => pending.url === '/api/mayepets/quotes' && pending.method === 'POST'
    );
    expect(request.request.body.clientName).toBe('Mariana Oliveira');
    expect(request.request.body.serviceId).toBe(component.serviceType);
    expect(request.request.body.id).toBeUndefined();
    request.flush({ ...request.request.body, id: 'server-quote-1' });

    expect(component.savedQuotes[0].id).toBe('server-quote-1');
    expect(component.savedQuotes[0].requestStatus).toBe('pending');
  });

  it('registers a quick customer with pet details before sending the quote', () => {
    const clientData = jasmine.createSpyObj<ClientDataService>(
      'ClientDataService',
      ['findActiveByName', 'searchClients', 'create']
    );
    const component = createQuotesComponent(undefined, clientData);
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    component.pets[0].name = 'Luna';
    component.saveQuote();

    expect(clientData.create).toHaveBeenCalledWith(jasmine.objectContaining({
      name: 'Mariana Oliveira',
      phone: '11999990000',
      pets: [jasmine.objectContaining({ name: 'Luna', species: 'Cachorro' })]
    }));
    saveQuoteThroughApi(component, 'server-quote-2');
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
    const component = createQuotesComponent(undefined, clientData);
    clientData.searchClients.and.returnValue(of([client]));

    component.onClientSearchTermChange('119999');
    tick(300);

    expect(clientData.searchClients).toHaveBeenCalledWith({ name: '119999', active: true });
    expect(clientData.searchClients).toHaveBeenCalledWith({ phone: '119999', active: true });
    expect(component.clientSearchResults).toEqual([client]);
  }));

  it('links a quote to a uniquely matching registered client', () => {
    const client: Client = {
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
    const component = createQuotesComponent(undefined, clientData);
    clientData.findActiveByName.and.returnValue(client);
    component.clientName = ' joana   lima ';
    component.saveQuote();
    saveQuoteThroughApi(component, 'server-quote-3');

    expect(component.savedQuotes[0].clientId).toBe(client.id);
    expect(component.savedQuotes[0].requestStatus).toBe('pending');
    expect(component.savedQuotes[0].paymentStatus).toBe('pending');
  });

  it('initializes the selected service and its base rate from the route', () => {
    const component = createQuotesComponent('boarding');

    expect(component.serviceType).toBe('boarding');
    expect(component.baseRate).toBe(110);
    expect(component.usesTravelFee).toBeFalse();
  });

  it('uses the fetched service rate and travel configuration in a quote', () => {
    const customizedServices = services.map((service) => service.id === 'boarding'
      ? { ...service, baseRate: 175, chargeTravel: true }
      : service);
    const component = createQuotesComponent('boarding', undefined, customizedServices);

    expect(component.baseRate).toBe(175);
    expect(component.usesTravelFee).toBeTrue();
  });

  it('stores the server quote reference and opens a quote for printing', fakeAsync(() => {
    const component = createQuotesComponent();
    component.clientName = 'Mariana Oliveira';
    component.clientPhone = '11999990000';
    const printSpy = spyOn(window, 'print');

    component.saveQuote();
    const firstRequest = TestBed.inject(HttpTestingController).expectOne(
      (pending) => pending.url === '/api/mayepets/quotes' && pending.method === 'POST'
    );
    firstRequest.flush({ ...firstRequest.request.body, id: 'server-quote-4', quoteNumber: 'MP-1' });
    const firstQuote = component.savedQuotes[0];
    component.saveQuote();
    const secondRequest = TestBed.inject(HttpTestingController).expectOne(
      (pending) => pending.url === '/api/mayepets/quotes' && pending.method === 'POST'
    );
    secondRequest.flush({ ...secondRequest.request.body, id: 'server-quote-5', quoteNumber: 'MP-2' });
    const secondQuote = component.savedQuotes[0];

    expect(firstQuote.quoteNumber).toBe('MP-1');
    expect(secondQuote.quoteNumber).toBe('MP-2');
    expect(secondQuote.id).not.toBe(firstQuote.id);

    component.printQuote(firstQuote);
    expect(component.printableQuote).toBe(firstQuote);
    tick();
    expect(printSpy).toHaveBeenCalledTimes(1);
  }));

  it('updates quote statuses through the PATCH contract', () => {
    createQuotesComponent();
    const quoteData = TestBed.inject(QuoteDataService);
    const quote: Omit<SavedQuote, 'id'> = {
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
    };
    quoteData.add(quote).subscribe();
    const createRequest = TestBed.inject(HttpTestingController).expectOne(
      (request) => request.url === '/api/mayepets/quotes' && request.method === 'POST'
    );
    createRequest.flush({ ...quote, id: 'server-quote-6' });

    quoteData.updateStatus('server-quote-6', 'confirmed', 'deposit-received').subscribe();
    const updateRequest = TestBed.inject(HttpTestingController).expectOne(
      '/api/mayepets/quotes/server-quote-6/status'
    );
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual({
      requestStatus: 'confirmed',
      paymentStatus: 'deposit-received'
    });
    updateRequest.flush({
      ...quote,
      id: 'server-quote-6',
      requestStatus: 'CONFIRMED',
      paymentStatus: 'DEPOSIT_RECEIVED'
    });

    expect(quoteData.quotes[0].requestStatus).toBe('confirmed');
    expect(quoteData.quotes[0].paymentStatus).toBe('deposit-received');
  });
});
