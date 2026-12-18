import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, concatMap, map, of, tap } from 'rxjs';
import { Client, ClientRequest, NewClient, Pet, PetRequest } from './client.model';

const CLIENTS_URL = '/api/mayepets/clients';
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const SORTABLE_CLIENT_FIELDS = new Set(['id', 'name', 'phone', 'email', 'address', 'active']);

export interface ClientPage<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface ClientPageQuery {
  page?: number;
  size?: number;
  sort?: string;
}

export interface ClientSearchFilters {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  active?: boolean;
}

export interface PetSearchFilters {
  name?: string;
  species?: string;
  vaccinated?: boolean;
  dewormed?: boolean;
  neutered?: boolean;
  size?: string;
  weight?: number;
}

@Injectable({ providedIn: 'root' })
export class ClientDataService {
  private clientList: Client[] = [];

  constructor(private readonly http: HttpClient) {}

  get clients(): Client[] {
    return this.clientList;
  }

  getAll(query: ClientPageQuery = {}): Observable<ClientPage<Client>> {
    const page = query.page ?? 0;
    const size = query.size ?? DEFAULT_PAGE_SIZE;
    const sort = query.sort ?? 'name,asc';
    this.validatePageQuery(page, size, sort);

    const params = new HttpParams()
      .set('page', page)
      .set('size', size)
      .set('sort', sort);

    return this.http.get<ClientPage<Client>>(CLIENTS_URL, { params }).pipe(
      map((response) => {
        if (!response || !Array.isArray(response.content)) {
          throw new Error('A resposta da API não contém a lista paginada de clientes esperada.');
        }
        return { ...response, content: response.content.map((client) => this.normalizeClient(client)) };
      }),
      tap((response) => {
        this.clientList = response.content;
      })
    );
  }

  getClientById(clientId: string): Observable<Client> {
    return this.http.get<Client>(this.clientUrl(clientId)).pipe(
      map((client) => this.normalizeClient(client)),
      tap((client) => this.upsertClient(client))
    );
  }

  searchClients(filters: ClientSearchFilters): Observable<Client[]> {
    return this.http.get<Client[]>(`${CLIENTS_URL}/search`, { params: this.toHttpParams(filters) }).pipe(
      map((clients) => this.normalizeClients(clients)),
      tap((clients) => {
        this.clientList = clients;
      })
    );
  }

  searchClientsByPet(filters: PetSearchFilters): Observable<Client[]> {
    return this.http.get<Client[]>(`${CLIENTS_URL}/search/by-pet`, { params: this.toHttpParams(filters) }).pipe(
      map((clients) => this.normalizeClients(clients)),
      tap((clients) => {
        this.clientList = clients;
      })
    );
  }

  create(client: NewClient): Observable<Client> {
    return this.http.post<Client>(CLIENTS_URL, this.toClientRequest(client, true)).pipe(
      concatMap((createdClient) => {
        const pets = client.pets.reduce(
          (previousRequest, pet) => previousRequest.pipe(
            concatMap(() => this.http.post<Client>(
              `${this.clientUrl(createdClient.id)}/pets`,
              this.toPetRequest(pet)
            ))
          ),
          of(createdClient)
        );
        return client.pets.length ? pets : of(createdClient);
      }),
      map((createdClient) => this.normalizeClient(createdClient)),
      tap((createdClient) => this.upsertClient(createdClient))
    );
  }

  update(client: Client, changes: NewClient): Observable<Client> {
    this.linkLegacyQuotes(client);
    const clientRequest: ClientRequest = { ...changes, active: client.active };

    return this.updateClient(client.id, clientRequest).pipe(
      concatMap(() => this.synchronizePets(client.id, client.pets, changes.pets)),
      concatMap(() => this.getClientById(client.id))
    );
  }

  updateClient(clientId: string, changes: ClientRequest): Observable<Client> {
    return this.http.put<Client>(this.clientUrl(clientId), this.toClientRequest(changes, changes.active)).pipe(
      map((client) => this.normalizeClient(client)),
      tap((client) => this.upsertClient(client))
    );
  }

  deleteClient(clientId: string): Observable<void> {
    return this.http.delete<void>(this.clientUrl(clientId)).pipe(
      tap(() => {
        this.clientList = this.clientList.filter((client) => client.id !== clientId);
      })
    );
  }

  archiveClient(client: Client): Observable<Client> {
    return this.updateClient(client.id, { ...client, active: false });
  }

  restoreClient(client: Client): Observable<Client> {
    return this.updateClient(client.id, { ...client, active: true });
  }

  getClientPets(clientId: string): Observable<Pet[]> {
    return this.http.get<Pet[]>(`${this.clientUrl(clientId)}/pets`).pipe(
      tap((pets) => this.updateCachedPets(clientId, pets))
    );
  }

  getPet(clientId: string, petId: string): Observable<Pet> {
    return this.http.get<Pet>(this.petUrl(clientId, petId));
  }

  addPet(clientId: string, pet: PetRequest): Observable<Client> {
    return this.http.post<Client>(`${this.clientUrl(clientId)}/pets`, this.toPetRequest(pet)).pipe(
      map((client) => this.normalizeClient(client)),
      tap((client) => this.upsertClient(client))
    );
  }

  updatePet(clientId: string, pet: Pet): Observable<Pet> {
    if (!pet.id) throw new Error('Não é possível atualizar um pet sem identificador.');
    return this.http.put<Pet>(this.petUrl(clientId, pet.id), this.toPetRequest(pet)).pipe(
      tap((updatedPet) => this.updateCachedPet(clientId, updatedPet))
    );
  }

  deletePet(clientId: string, petId: string): Observable<void> {
    return this.http.delete<void>(this.petUrl(clientId, petId)).pipe(
      tap(() => {
        const client = this.clientList.find((current) => current.id === clientId);
        if (client) client.pets = client.pets.filter((pet) => pet.id !== petId);
      })
    );
  }

  isInUse(client: Client): boolean {
    const storedQuotes = localStorage.getItem('maye-pets.quotes');
    if (!storedQuotes) return false;

    const quotes = JSON.parse(storedQuotes) as Array<{ clientId?: string; clientName?: string }>;
    const names = [client.name, ...this.getHistoricalNames(client.id)].map((name) => this.normalizeName(name));
    return quotes.some((quote) => quote.clientId === client.id
      || (!quote.clientId && quote.clientName !== undefined && names.includes(this.normalizeName(quote.clientName))));
  }

  findActiveByName(name: string): Client | undefined {
    const normalizedName = this.normalizeName(name);
    const matches = this.clientList.filter((client) =>
      client.active && this.normalizeName(client.name) === normalizedName
    );
    return matches.length === 1 ? matches[0] : undefined;
  }

  private synchronizePets(clientId: string, currentPets: Pet[], desiredPets: Pet[]): Observable<void> {
    const desiredById = new Map(desiredPets.filter((pet) => pet.id).map((pet) => [pet.id!, pet]));
    const operations: Observable<unknown>[] = [];

    for (const currentPet of currentPets) {
      if (!currentPet.id) {
        throw new Error(`O pet ${currentPet.name} não possui identificador; não é seguro sincronizar a lista.`);
      }

      const desiredPet = desiredById.get(currentPet.id);
      if (!desiredPet) {
        operations.push(this.http.delete<void>(this.petUrl(clientId, currentPet.id)));
      } else if (!this.petsMatch(currentPet, desiredPet)) {
        operations.push(this.http.put<Pet>(
          this.petUrl(clientId, currentPet.id),
          this.toPetRequest(desiredPet)
        ));
      }
    }

    for (const desiredPet of desiredPets) {
      if (!desiredPet.id) {
        operations.push(this.http.post<Client>(
          `${this.clientUrl(clientId)}/pets`,
          this.toPetRequest(desiredPet)
        ));
      } else if (!currentPets.some((pet) => pet.id === desiredPet.id)) {
        throw new Error(`O pet ${desiredPet.name} não pertence ao cliente informado.`);
      }
    }

    let sequence: Observable<void> = of(undefined);
    for (const operation of operations) {
      sequence = sequence.pipe(concatMap(() => operation.pipe(map((): void => undefined))));
    }
    return sequence;
  }

  private toClientRequest(
    client: Pick<ClientRequest, 'name' | 'phone' | 'email' | 'address'>,
    active?: boolean
  ): ClientRequest {
    const request: ClientRequest = {
      name: client.name.trim(),
      phone: client.phone.trim(),
      email: client.email?.trim() || null,
      address: client.address?.trim() || null
    };
    if (active !== undefined) request.active = active;
    return request;
  }

  private toPetRequest(pet: Pet): PetRequest {
    return {
      name: pet.name.trim(),
      species: pet.species.trim(),
      vaccinated: pet.vaccinated,
      dewormed: pet.dewormed,
      neutered: pet.neutered,
      size: pet.size,
      weight: pet.weight
    };
  }

  private normalizeClients(clients: Client[]): Client[] {
    if (!Array.isArray(clients)) {
      throw new Error('A resposta da API não contém uma lista de clientes válida.');
    }
    return clients.map((client) => this.normalizeClient(client));
  }

  private normalizeClient(client: Client): Client {
    return {
      ...client,
      email: client.email ?? null,
      address: client.address ?? '',
      active: client.active ?? true,
      pets: client.pets ?? []
    };
  }

  private updateCachedPets(clientId: string, pets: Pet[]): void {
    const client = this.clientList.find((current) => current.id === clientId);
    if (client) client.pets = pets;
  }

  private updateCachedPet(clientId: string, updatedPet: Pet): void {
    const client = this.clientList.find((current) => current.id === clientId);
    if (!client || !updatedPet.id) return;
    client.pets = client.pets.map((pet) => pet.id === updatedPet.id ? updatedPet : pet);
  }

  private upsertClient(client: Client): void {
    this.clientList = [client, ...this.clientList.filter((current) => current.id !== client.id)];
  }

  private clientUrl(clientId: string): string {
    return `${CLIENTS_URL}/${encodeURIComponent(clientId)}`;
  }

  private petUrl(clientId: string, petId: string): string {
    return `${this.clientUrl(clientId)}/pets/${encodeURIComponent(petId)}`;
  }

  private toHttpParams(filters: ClientSearchFilters | PetSearchFilters): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  private validatePageQuery(page: number, size: number, sort: string): void {
    const [field, direction, ...extra] = sort.split(',');
    if (!Number.isInteger(page) || page < 0) throw new Error('O índice da página deve ser um inteiro não negativo.');
    if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
      throw new Error(`O tamanho da página deve estar entre 1 e ${MAX_PAGE_SIZE}.`);
    }
    if (!SORTABLE_CLIENT_FIELDS.has(field) || !['asc', 'desc'].includes(direction) || extra.length) {
      throw new Error('A ordenação solicitada não é suportada pela API de clientes.');
    }
  }

  private petsMatch(left: Pet, right: Pet): boolean {
    return left.name === right.name
      && left.species === right.species
      && left.vaccinated === right.vaccinated
      && left.dewormed === right.dewormed
      && left.neutered === right.neutered
      && left.size === right.size
      && left.weight === right.weight;
  }

  private getHistoricalNames(clientId: string): string[] {
    const storedQuotes = localStorage.getItem('maye-pets.quotes');
    if (!storedQuotes) return [];
    const quotes = JSON.parse(storedQuotes) as Array<{ clientId?: string; clientName?: string }>;
    return quotes
      .filter((quote) => quote.clientId === clientId && quote.clientName)
      .map((quote) => quote.clientName!);
  }

  private linkLegacyQuotes(client: Client): void {
    const clientsWithSameName = this.clientList.filter((current) => this.normalizeName(current.name) === this.normalizeName(client.name));
    if (clientsWithSameName.length !== 1) return;

    const storedQuotes = localStorage.getItem('maye-pets.quotes');
    if (!storedQuotes) return;
    const quotes = JSON.parse(storedQuotes) as Array<{ clientId?: string; clientName?: string }>;
    let changed = false;
    for (const quote of quotes) {
      if (!quote.clientId && quote.clientName && this.normalizeName(quote.clientName) === this.normalizeName(client.name)) {
        quote.clientId = client.id;
        changed = true;
      }
    }
    if (changed) localStorage.setItem('maye-pets.quotes', JSON.stringify(quotes));
  }

  private normalizeName(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  }
}
