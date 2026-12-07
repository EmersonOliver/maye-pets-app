import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Client, Pet } from './client.model';
import { ClientDataService } from './client-data.service';

@Component({
  selector: 'app-clients',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './clients.component.html'
})
export class ClientsComponent {
  searchTerm = '';
  showForm = false;
  draft: Client = this.createEmptyClient();

  constructor(private readonly clientData: ClientDataService) {}

  get clients(): Client[] {
    return this.clientData.clients;
  }

  get filteredClients(): Client[] {
    const query = this.searchTerm.trim().toLocaleLowerCase('pt-BR');
    if (!query) return this.clients;
    return this.clients.filter((client) =>
      `${client.name} ${client.phone} ${client.pets.map((pet) => `${pet.name} ${pet.species}`).join(' ')}`
        .toLocaleLowerCase('pt-BR').includes(query)
    );
  }

  createEmptyClient(): Client {
    return {
      name: '',
      phone: '',
      address: '',
      pets: [this.createEmptyPet()]
    };
  }

  createEmptyPet(): Pet {
    return { name: '', species: '', vaccinated: false, dewormed: false, neutered: false, size: 'Pequeno', weight: null };
  }

  addPet(): void {
    this.draft.pets.push(this.createEmptyPet());
  }

  removePet(index: number): void {
    if (this.draft.pets.length > 1) this.draft.pets.splice(index, 1);
  }

  saveClient(form: NgForm): void {
    if (form.invalid || this.draft.pets.some((pet) => !pet.name.trim() || !pet.species.trim())) return;
    this.clientData.add({ ...this.draft, pets: this.draft.pets.map((pet) => ({ ...pet })) });
    this.draft = this.createEmptyClient();
    form.resetForm();
    this.showForm = false;
  }
}
