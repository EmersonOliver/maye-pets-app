import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ClientDataService } from './client-data.service';
import { Client, NewClient, Pet } from './client.model';

const CLIENTS_URL = '/api/mayepets/clients';

describe('ClientDataService', () => {
  let service: ClientDataService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ClientDataService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTestingController.verify());

  it('loads clients from the REST API and updates the in-memory list', () => {
    let response: Client[] = [];
    service.getAll().subscribe((page) => response = page.content);

    httpTestingController.expectOne((request) =>
      request.method === 'GET'
      && request.url === CLIENTS_URL
      && request.params.get('page') === '0'
      && request.params.get('size') === '20'
      && request.params.get('sort') === 'name,asc'
    ).flush({
      content: [{
        id: 'client-1',
        name: 'Joana Lima',
        email: null,
        phone: '11999990000',
        address: null,
        active: true,
        pets: []
      }],
      totalElements: 1,
      totalPages: 1
    });

    expect(response.length).toBe(1);
    expect(service.clients[0].name).toBe('Joana Lima');
    expect(service.clients[0].address).toBe('');
  });

  it('creates a client then adds each pet using the client pets endpoint', () => {
    const newClient: NewClient = {
      name: 'Joana Lima',
      phone: '11999990000',
      email: 'joana@example.com',
      address: 'Rua das Flores, 10',
      pets: [
        { name: 'Sol', species: 'Peixe', vaccinated: false, dewormed: true, neutered: false, size: 'Pequeno', weight: 1 },
        { name: 'Lua', species: 'Gato', vaccinated: true, dewormed: true, neutered: true, size: 'Médio', weight: 4 }
      ]
    };
    let createdClientName = '';

    service.create(newClient).subscribe((client) => createdClientName = client.name);

    const createRequest = httpTestingController.expectOne({ method: 'POST', url: CLIENTS_URL });
    expect(createRequest.request.body).toEqual({
      name: 'Joana Lima',
      phone: '11999990000',
      email: 'joana@example.com',
      address: 'Rua das Flores, 10',
      active: true
    });
    createRequest.flush({
      id: 'client-1',
      name: 'Joana Lima',
      email: 'joana@example.com',
      phone: '11999990000',
      address: 'Rua das Flores, 10',
      active: true,
      pets: []
    });

    const firstPetRequest = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets`);
    expect(firstPetRequest.request.method).toBe('POST');
    expect(firstPetRequest.request.body).toEqual(newClient.pets[0]);
    firstPetRequest.flush({
      id: 'client-1',
      name: 'Joana Lima',
      email: 'joana@example.com',
      phone: '11999990000',
      address: 'Rua das Flores, 10',
      active: true,
      pets: [newClient.pets[0]]
    });

    const secondPetRequest = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets`);
    expect(secondPetRequest.request.body).toEqual(newClient.pets[1]);
    secondPetRequest.flush({
      id: 'client-1',
      name: 'Joana Lima',
      email: 'joana@example.com',
      phone: '11999990000',
      address: 'Rua das Flores, 10',
      active: true,
      pets: newClient.pets
    });

    expect(createdClientName).toBe('Joana Lima');
    expect(service.clients[0].pets).toEqual(newClient.pets);
  });

  it('surfaces API errors when creating clients', () => {
    let receivedError = false;
    service.create({
      name: 'Joana Lima',
      phone: '11999990000',
      email: null,
      address: '',
      pets: []
    }).subscribe({ error: () => receivedError = true });

    httpTestingController.expectOne({ method: 'POST', url: CLIENTS_URL }).flush(
      { message: 'phone must not be blank' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(receivedError).toBeTrue();
    expect(service.clients).toEqual([]);
  });

  it('uses the client search endpoint and retains false boolean filters', () => {
    let results: Client[] = [];
    service.searchClients({ name: 'Joana', active: false }).subscribe((clients) => results = clients);

    const request = httpTestingController.expectOne(`${CLIENTS_URL}/search?name=Joana&active=false`);
    expect(request.request.method).toBe('GET');
    request.flush([{
      id: 'client-1',
      name: 'Joana Lima',
      email: null,
      phone: '11999990000',
      address: '',
      active: false,
      pets: []
    }]);

    expect(results[0].active).toBeFalse();
    expect(service.clients[0].id).toBe('client-1');
  });

  it('uses the pet search endpoint for pet attributes', () => {
    service.searchClientsByPet({ species: 'Gato', vaccinated: false }).subscribe();

    const request = httpTestingController.expectOne(`${CLIENTS_URL}/search/by-pet?species=Gato&vaccinated=false`);
    expect(request.request.method).toBe('GET');
    request.flush([]);
  });

  it('updates and deletes a client through the corresponding endpoints', () => {
    const clientRequest = {
      name: 'Joana Lima',
      phone: '11999990000',
      email: null,
      address: null,
      active: false
    };
    service.updateClient('client-1', clientRequest).subscribe();

    const updateRequest = httpTestingController.expectOne(`${CLIENTS_URL}/client-1`);
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual(clientRequest);
    updateRequest.flush({
      id: 'client-1',
      ...clientRequest,
      pets: []
    });

    service.deleteClient('client-1').subscribe();
    httpTestingController.expectOne({ method: 'DELETE', url: `${CLIENTS_URL}/client-1` }).flush(null);
    expect(service.clients.some((client) => client.id === 'client-1')).toBeFalse();
  });

  it('updates client fields and synchronizes changed, removed, and new pets', () => {
    const current: Client = {
      id: 'client-1',
      name: 'Joana Lima',
      email: null,
      phone: '11999990000',
      address: '',
      active: true,
      pets: [
        { id: 'pet-1', name: 'Sol', species: 'Peixe', vaccinated: false, dewormed: true, neutered: false, size: 'Pequeno', weight: 1 },
        { id: 'pet-2', name: 'Lua', species: 'Gato', vaccinated: true, dewormed: true, neutered: true, size: 'Médio', weight: 4 }
      ]
    };
    const updatedPet: Pet = { ...current.pets[0], name: 'Sol atualizado' };
    const newPet: Pet = {
      name: 'Nina',
      species: 'Coelho',
      vaccinated: true,
      dewormed: false,
      neutered: false,
      size: 'Pequeno',
      weight: 2
    };
    service.getAll().subscribe();
    httpTestingController.expectOne((request) => request.url === CLIENTS_URL).flush({
      content: [current],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    });

    service.update(current, {
      name: 'Joana Santos',
      phone: current.phone,
      email: current.email,
      address: current.address,
      pets: [updatedPet, newPet]
    }).subscribe();

    const clientUpdate = httpTestingController.expectOne(`${CLIENTS_URL}/client-1`);
    expect(clientUpdate.request.method).toBe('PUT');
    expect(clientUpdate.request.body.name).toBe('Joana Santos');
    clientUpdate.flush({ ...current, name: 'Joana Santos' });

    const petUpdate = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets/pet-1`);
    expect(petUpdate.request.method).toBe('PUT');
    petUpdate.flush(updatedPet);

    httpTestingController.expectOne({ method: 'DELETE', url: `${CLIENTS_URL}/client-1/pets/pet-2` }).flush(null);

    const petCreate = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets`);
    expect(petCreate.request.method).toBe('POST');
    expect(petCreate.request.body.name).toBe('Nina');
    petCreate.flush({ ...current, name: 'Joana Santos', pets: [updatedPet, newPet] });

    httpTestingController.expectOne({ method: 'GET', url: `${CLIENTS_URL}/client-1` }).flush({
      ...current,
      name: 'Joana Santos',
      pets: [updatedPet, { ...newPet, id: 'pet-3' }]
    });

    expect(service.clients[0].name).toBe('Joana Santos');
    expect(service.clients[0].pets.map((pet) => pet.name)).toEqual(['Sol atualizado', 'Nina']);
  });

  it('supports listing, reading, creating, updating, and deleting client pets', () => {
    const pet: Pet = {
      id: 'pet-1',
      name: 'Sol',
      species: 'Peixe',
      vaccinated: false,
      dewormed: true,
      neutered: false,
      size: 'Pequeno',
      weight: 1
    };

    service.getClientPets('client-1').subscribe();
    httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets`).flush([pet]);

    service.getPet('client-1', 'pet-1').subscribe();
    httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets/pet-1`).flush(pet);

    service.addPet('client-1', pet).subscribe();
    const addRequest = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets`);
    expect(addRequest.request.method).toBe('POST');
    expect(addRequest.request.body.id).toBeUndefined();
    addRequest.flush({
      id: 'client-1',
      name: 'Joana Lima',
      email: null,
      phone: '11999990000',
      address: '',
      active: true,
      pets: [pet]
    });

    service.updatePet('client-1', pet).subscribe();
    const updateRequest = httpTestingController.expectOne(`${CLIENTS_URL}/client-1/pets/pet-1`);
    expect(updateRequest.request.method).toBe('PUT');
    updateRequest.flush(pet);

    service.deletePet('client-1', 'pet-1').subscribe();
    httpTestingController.expectOne({ method: 'DELETE', url: `${CLIENTS_URL}/client-1/pets/pet-1` }).flush(null);
  });
});
