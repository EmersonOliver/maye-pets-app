import { Injectable } from '@angular/core';
import { Client } from './client.model';

const STORAGE_KEY = 'maye-pets.clients';

@Injectable({ providedIn: 'root' })
export class ClientDataService {
  private readonly clientList: Client[];

  constructor() {
    const savedClients = localStorage.getItem(STORAGE_KEY);
    this.clientList = savedClients ? JSON.parse(savedClients) as Client[] : this.createDemoClients();
  }

  get clients(): Client[] {
    return this.clientList;
  }

  add(client: Client): void {
    this.clientList.unshift(client);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.clientList));
  }

  private createDemoClients(): Client[] {
    return [
      {
        name: 'Camila Rodrigues', phone: '(11) 99912-3456', address: 'Vila Mariana, São Paulo',
        pets: [{ name: 'Luna', species: 'Gata', vaccinated: true, dewormed: true, neutered: true, size: 'Pequeno', weight: 4 }]
      },
      {
        name: 'Rafael Costa', phone: '(11) 98876-5432', address: 'Moema, São Paulo',
        pets: [{ name: 'Thor', species: 'Cachorro', vaccinated: true, dewormed: true, neutered: false, size: 'Grande', weight: 28 }]
      },
      {
        name: 'Juliana Alves', phone: '(11) 97765-4321', address: 'Pinheiros, São Paulo',
        pets: [
          { name: 'Nina', species: 'Coelho', vaccinated: true, dewormed: true, neutered: true, size: 'Pequeno', weight: 2 },
          { name: 'Mel', species: 'Coelho', vaccinated: true, dewormed: true, neutered: true, size: 'Pequeno', weight: 2 }
        ]
      },
      {
        name: 'André Martins', phone: '(11) 96654-3210', address: 'Perdizes, São Paulo',
        pets: [{ name: 'Paco', species: 'Pássaro', vaccinated: false, dewormed: true, neutered: false, size: 'Pequeno', weight: 1 }]
      }
    ];
  }
}
