import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { PetService, ServiceCatalogService } from './service-catalog.service';

@Component({
  selector: 'app-services',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './services.component.html'
})
export class ServicesComponent {
  readonly iconOptions = [
    { value: 'bi-house-heart', label: 'Casa e cuidados' },
    { value: 'bi-sun', label: 'Passeio ao ar livre' },
    { value: 'bi-balloon-heart', label: 'Creche e diversão' },
    { value: 'bi-stars', label: 'Serviço personalizado' },
    { value: 'bi-heart-pulse', label: 'Saúde e bem-estar' },
    { value: 'bi-bandaid', label: 'Cuidados especiais' }
  ];
  showForm = false;
  iconPickerOpen = false;
  editingServiceId: string | null = null;
  statusMessage = '';
  errorMessage = '';
  isLoading = true;
  isSaving = false;
  draft = this.createDraft();

  constructor(private readonly serviceCatalog: ServiceCatalogService) {
    this.loadServices();
  }

  get services(): readonly PetService[] {
    return this.serviceCatalog.services;
  }

  createService(): void {
    this.editingServiceId = null;
    this.draft = this.createDraft();
    this.iconPickerOpen = false;
    this.showForm = true;
  }

  editService(service: PetService): void {
    this.editingServiceId = service.id;
    this.draft = {
      title: service.title,
      subtitle: service.subtitle,
      description: service.description,
      baseRate: service.baseRate,
      chargeTravel: service.chargeTravel,
      icon: service.icon
    };
    this.iconPickerOpen = false;
    this.showForm = true;
  }

  get selectedIconOption(): { value: string; label: string } {
    return this.iconOptions.find((option) => option.value === this.draft.icon)
      ?? { value: this.draft.icon, label: 'Ícone atual do serviço' };
  }

  toggleIconPicker(): void {
    this.iconPickerOpen = !this.iconPickerOpen;
  }

  selectIcon(icon: string): void {
    this.draft.icon = icon;
    this.iconPickerOpen = false;
  }

  saveService(form: NgForm): void {
    if (form.invalid || this.isSaving) return;

    const request = this.editingServiceId
      ? this.serviceCatalog.findById(this.editingServiceId)
      : undefined;
    if (this.editingServiceId && !request) {
      this.errorMessage = 'O serviço selecionado não está mais disponível. Atualize a lista e tente novamente.';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    const operation = request
      ? this.serviceCatalog.update({ ...request, ...this.draft })
      : this.serviceCatalog.add({
        ...this.draft,
        active: true,
        color: 'mint',
        details: []
      });
    operation.subscribe({
      next: (service) => {
        this.statusMessage = request
          ? `O serviço “${service.title}” foi atualizado.`
          : `O serviço “${service.title}” foi cadastrado.`;
        this.showForm = false;
        this.editingServiceId = null;
        this.draft = this.createDraft();
        form.resetForm();
      },
      error: (error: unknown) => this.handleError(error, 'Não foi possível salvar o serviço.'),
      complete: () => this.isSaving = false
    });
  }

  removeService(service: PetService): void {
    const confirmation = `“${service.title}” será removido ou arquivado conforme o histórico de orçamentos. Deseja continuar?`;
    if (!window.confirm(confirmation)) return;

    this.isSaving = true;
    this.errorMessage = '';
    this.serviceCatalog.remove(service.id).subscribe({
      next: (result) => {
        this.statusMessage = result === 'archived'
          ? `O serviço “${service.title}” foi arquivado.`
          : `O serviço “${service.title}” foi removido.`;
      },
      error: (error: unknown) => this.handleError(error, 'Não foi possível remover o serviço.'),
      complete: () => this.isSaving = false
    });
  }

  restoreService(service: PetService): void {
    this.isSaving = true;
    this.errorMessage = '';
    this.serviceCatalog.restore(service.id).subscribe({
      next: (restoredService) => this.statusMessage = `O serviço “${restoredService.title}” foi reativado.`,
      error: (error: unknown) => this.handleError(error, 'Não foi possível reativar o serviço.'),
      complete: () => this.isSaving = false
    });
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingServiceId = null;
    this.iconPickerOpen = false;
    this.draft = this.createDraft();
  }

  formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private createDraft(): Omit<PetService, 'id' | 'color' | 'details' | 'active'> {
    return {
      title: '',
      subtitle: '',
      description: '',
      baseRate: 0,
      chargeTravel: false,
      icon: 'bi-stars'
    };
  }

  private loadServices(): void {
    this.serviceCatalog.loadServices().subscribe({
      error: (error: unknown) => this.handleError(error, 'Não foi possível carregar os serviços.'),
      complete: () => this.isLoading = false
    });
  }

  private handleError(error: unknown, fallback: string): void {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      this.errorMessage = detail ? `${fallback} ${detail}` : `${fallback} (HTTP ${error.status}).`;
    } else {
      this.errorMessage = error instanceof Error ? `${fallback} ${error.message}` : fallback;
    }
    this.isLoading = false;
    this.isSaving = false;
  }
}
