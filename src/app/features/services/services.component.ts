import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PetService, ServiceCatalogService } from './service-catalog.service';

@Component({
  selector: 'app-services',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './services.component.html'
})
export class ServicesComponent {
  showForm = false;
  editingServiceId: string | null = null;
  statusMessage = '';
  draft = this.createDraft();

  constructor(private readonly serviceCatalog: ServiceCatalogService) {}

  get services(): readonly PetService[] {
    return this.serviceCatalog.services;
  }

  createService(): void {
    this.editingServiceId = null;
    this.draft = this.createDraft();
    this.showForm = true;
  }

  editService(service: PetService): void {
    this.editingServiceId = service.id;
    this.draft = {
      title: service.title,
      subtitle: service.subtitle,
      description: service.description,
      baseRate: service.baseRate,
      chargeTravel: service.chargeTravel
    };
    this.showForm = true;
  }

  saveService(form: NgForm): void {
    if (form.invalid) return;

    if (this.editingServiceId) {
      const currentService = this.serviceCatalog.findById(this.editingServiceId);
      if (!currentService) throw new Error(`Serviço não encontrado: ${this.editingServiceId}`);
      this.serviceCatalog.update({ ...currentService, ...this.draft });
    } else {
      this.serviceCatalog.add({
        ...this.draft,
        active: true,
        icon: 'bi-stars',
        color: 'mint',
        details: []
      });
    }

    this.showForm = false;
    this.editingServiceId = null;
    this.draft = this.createDraft();
    form.resetForm();
  }

  removeService(service: PetService): void {
    const inUse = this.serviceCatalog.isInUse(service);
    const confirmation = inUse
      ? `“${service.title}” aparece em orçamentos salvos. Ele será arquivado, preservando o histórico e impedindo novas seleções. Deseja continuar?`
      : `“${service.title}” não está em uso e será removido permanentemente. Deseja continuar?`;
    if (!window.confirm(confirmation)) return;

    const result = this.serviceCatalog.remove(service.id);
    this.statusMessage = result === 'archived'
      ? `O serviço “${service.title}” foi arquivado.`
      : `O serviço “${service.title}” foi removido.`;
  }

  restoreService(service: PetService): void {
    this.serviceCatalog.restore(service.id);
    this.statusMessage = `O serviço “${service.title}” foi reativado.`;
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingServiceId = null;
    this.draft = this.createDraft();
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private createDraft(): Omit<PetService, 'id' | 'icon' | 'color' | 'details' | 'active'> {
    return { title: '', subtitle: '', description: '', baseRate: 0, chargeTravel: false };
  }
}
