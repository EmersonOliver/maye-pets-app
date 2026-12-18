import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

const SERVICES_URL = '/api/mayepets/services';

export interface PetService {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  baseRate: number;
  chargeTravel: boolean;
  active: boolean;
  icon: string;
  color: string;
  details: string[];
}

export type NewPetService = Omit<PetService, 'id'>;

@Injectable({ providedIn: 'root' })
export class ServiceCatalogService {
  private serviceList: PetService[] = [];

  constructor(private readonly http: HttpClient) {}

  get services(): readonly PetService[] {
    return this.serviceList;
  }

  get activeServices(): readonly PetService[] {
    return this.serviceList.filter((service) => service.active);
  }

  loadServices(): Observable<PetService[]> {
    return this.http.get<PetService[]>(SERVICES_URL).pipe(
      map((services) => this.normalizeServices(services)),
      tap((services) => this.serviceList = services)
    );
  }

  findById(id: string): PetService | undefined {
    return this.serviceList.find((service) => service.id === id);
  }

  findActiveById(id: string): PetService | undefined {
    return this.serviceList.find((service) => service.id === id && service.active);
  }

  add(service: NewPetService): Observable<PetService> {
    return this.http.post<PetService>(SERVICES_URL, service).pipe(
      map((createdService) => this.normalizeService(createdService)),
      tap((createdService) => this.serviceList = [createdService, ...this.serviceList])
    );
  }

  update(service: PetService): Observable<PetService> {
    return this.http.put<PetService>(this.serviceUrl(service.id), this.toRequest(service)).pipe(
      map((updatedService) => this.normalizeService(updatedService)),
      tap((updatedService) => {
        this.serviceList = this.serviceList.map((current) =>
          current.id === updatedService.id ? updatedService : current
        );
      })
    );
  }

  remove(id: string): Observable<'removed' | 'archived'> {
    return this.http.delete(this.serviceUrl(id), { responseType: 'text' }).pipe(
      map((result) => {
        if (result !== 'removed' && result !== 'archived') {
          throw new Error(`Resultado inesperado ao remover serviço: ${result}`);
        }
        return result;
      }),
      tap((result) => {
        this.serviceList = result === 'removed'
          ? this.serviceList.filter((service) => service.id !== id)
          : this.serviceList.map((service) => service.id === id ? { ...service, active: false } : service);
      })
    );
  }

  restore(id: string): Observable<PetService> {
    return this.http.put<PetService>(`${this.serviceUrl(id)}/restore`, null).pipe(
      map((restoredService) => this.normalizeService(restoredService)),
      tap((restoredService) => {
        this.serviceList = this.serviceList.map((service) =>
          service.id === restoredService.id ? restoredService : service
        );
      })
    );
  }

  private serviceUrl(serviceId: string): string {
    return `${SERVICES_URL}/${encodeURIComponent(serviceId)}`;
  }

  private toRequest(service: PetService): NewPetService {
    return {
      title: service.title,
      subtitle: service.subtitle,
      description: service.description,
      baseRate: service.baseRate,
      chargeTravel: service.chargeTravel,
      active: service.active,
      icon: service.icon,
      color: service.color,
      details: service.details
    };
  }

  private normalizeServices(services: PetService[]): PetService[] {
    if (!Array.isArray(services)) {
      throw new Error('A resposta da API não contém uma lista de serviços válida.');
    }
    return services.map((service) => this.normalizeService(service));
  }

  private normalizeService(service: PetService): PetService {
    if (!service || typeof service.id !== 'string' || typeof service.title !== 'string'
      || typeof service.subtitle !== 'string' || typeof service.description !== 'string'
      || typeof service.baseRate !== 'number' || typeof service.chargeTravel !== 'boolean'
      || typeof service.active !== 'boolean' || typeof service.icon !== 'string'
      || typeof service.color !== 'string' || !Array.isArray(service.details)) {
      throw new Error('A resposta da API não contém um serviço válido.');
    }
    return service;
  }
}
