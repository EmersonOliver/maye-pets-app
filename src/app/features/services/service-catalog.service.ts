import { Injectable } from '@angular/core';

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

const STORAGE_KEY = 'maye-pets.services';
const QUOTES_STORAGE_KEY = 'maye-pets.quotes';

interface QuoteServiceReference {
  serviceId?: string;
  serviceName?: string;
}

@Injectable({ providedIn: 'root' })
export class ServiceCatalogService {
  private readonly serviceList: PetService[];

  constructor() {
    const storedServices = localStorage.getItem(STORAGE_KEY);
    const services = storedServices ? JSON.parse(storedServices) as PetService[] : this.createDefaultServices();
    this.serviceList = services.map((service) => ({ ...service, active: service.active !== false }));
  }

  get services(): readonly PetService[] {
    return this.serviceList;
  }

  get activeServices(): readonly PetService[] {
    return this.serviceList.filter((service) => service.active);
  }

  findById(id: string): PetService | undefined {
    return this.serviceList.find((service) => service.id === id);
  }

  findActiveById(id: string): PetService | undefined {
    return this.serviceList.find((service) => service.id === id && service.active);
  }

  add(service: NewPetService): PetService {
    const addedService = { ...service, id: crypto.randomUUID() };
    this.serviceList.push(addedService);
    this.persist();
    return addedService;
  }

  update(service: PetService): void {
    const index = this.serviceList.findIndex((current) => current.id === service.id);
    if (index < 0) throw new Error(`Serviço não encontrado: ${service.id}`);
    this.linkLegacyQuotes(service.id, this.serviceList[index].title);
    this.serviceList[index] = service;
    this.persist();
  }

  isInUse(service: PetService): boolean {
    const storedQuotes = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (!storedQuotes) return false;

    const quotes = JSON.parse(storedQuotes) as QuoteServiceReference[];
    return quotes.some((quote) => quote.serviceId === service.id
      || (!quote.serviceId && quote.serviceName === service.title));
  }

  remove(id: string): 'removed' | 'archived' {
    const index = this.serviceList.findIndex((service) => service.id === id);
    if (index < 0) throw new Error(`Serviço não encontrado: ${id}`);

    const service = this.serviceList[index];
    if (this.isInUse(service)) {
      this.serviceList[index] = { ...service, active: false };
      this.persist();
      return 'archived';
    }

    this.serviceList.splice(index, 1);
    this.persist();
    return 'removed';
  }

  restore(id: string): void {
    const service = this.findById(id);
    if (!service) throw new Error(`Serviço não encontrado: ${id}`);
    this.update({ ...service, active: true });
  }

  private linkLegacyQuotes(serviceId: string, serviceName: string): void {
    const storedQuotes = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (!storedQuotes) return;

    const quotes = JSON.parse(storedQuotes) as QuoteServiceReference[];
    let changed = false;
    for (const quote of quotes) {
      if (!quote.serviceId && quote.serviceName === serviceName) {
        quote.serviceId = serviceId;
        changed = true;
      }
    }
    if (changed) localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(quotes));
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.serviceList));
  }

  private createDefaultServices(): PetService[] {
    return [
      {
        id: 'visit',
        title: 'Visitas em domicílio',
        subtitle: 'Pet sitter',
        description: 'Um cuidado completo no conforto da casa: alimentação, limpeza, brincadeiras, medicação, curativos e carinho.',
        baseRate: 65,
        chargeTravel: true,
        active: true,
        icon: 'bi-house-heart',
        color: 'mint',
        details: ['Duração aproximada de 1 hora', 'Rotina personalizada para cada pet', 'Taxa de deslocamento configurável']
      },
      {
        id: 'walk',
        title: 'Passeios',
        subtitle: 'Dog walker',
        description: 'Caminhadas seguras e divertidas para cães, combinadas de acordo com a energia de cada companheiro.',
        baseRate: 45,
        chargeTravel: true,
        active: true,
        icon: 'bi-sun',
        color: 'peach',
        details: ['Agendamento combinado', 'Duração e frequência flexíveis', 'Para cães de todos os portes']
      },
      {
        id: 'boarding',
        title: 'Hotelzinho',
        subtitle: 'Hospedagem',
        description: 'Estadia com atenção individual e espaço limitado para que cada hóspede tenha conforto e segurança.',
        baseRate: 110,
        chargeTravel: false,
        active: true,
        icon: 'bi-house-heart',
        color: 'lavender',
        details: ['Vagas sujeitas à disponibilidade', 'Agendamento prévio', 'Informações de saúde registradas']
      },
      {
        id: 'daycare',
        title: 'Day care',
        subtitle: 'Creche',
        description: 'Um dia cheio de companhia, atividades e cuidado enquanto a família está fora.',
        baseRate: 80,
        chargeTravel: false,
        active: true,
        icon: 'bi-balloon-heart',
        color: 'butter',
        details: ['Cuidados durante o dia', 'Agendamento prévio', 'Vagas limitadas']
      }
    ];
  }
}
