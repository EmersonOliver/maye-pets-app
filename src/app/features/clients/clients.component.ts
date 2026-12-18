import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, EMPTY, map, Observable, Subject, switchMap, tap, throwError } from 'rxjs';
import { Client, NewClient, Pet } from './client.model';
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
  editingClient: Client | null = null;
  statusMessage = '';
  errorMessage = '';
  isLoading = false;
  isSaving = false;
  currentPage = 0;
  pageSize = 20;
  totalClients = 0;
  totalPages = 0;
  draft: NewClient = this.createEmptyClient();
  private readonly searchTerms = new Subject<string>();

  constructor(
    private readonly clientData: ClientDataService,
    destroyRef: DestroyRef
  ) {
    this.searchTerms.pipe(
      debounceTime(250),
      tap(() => {
        this.isLoading = true;
        this.errorMessage = '';
      }),
      switchMap((term) => {
        const request = term
          ? this.clientData.searchClients({ name: term }).pipe(
            tap((clients) => {
              this.totalClients = clients.length;
              this.totalPages = 1;
            })
          )
          : this.loadPage(this.currentPage);
        return request.pipe(catchError((error: unknown) => {
          this.handleRequestError(error, 'Não foi possível carregar os clientes.');
          return EMPTY;
        }));
      }),
      takeUntilDestroyed(destroyRef)
    ).subscribe({
      next: () => this.isLoading = false
    });
    this.searchTerms.next('');
  }

  get clients(): Client[] {
    return this.clientData.clients;
  }

  get filteredClients(): Client[] {
    return this.clients;
  }

  createEmptyClient(): NewClient {
    return {
      name: '',
      phone: '',
      address: '',
      email: '',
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

  createClient(): void {
    this.editingClient = null;
    this.draft = this.createEmptyClient();
    this.showForm = true;
  }

  editClient(client: Client): void {
    this.editingClient = client;
    this.draft = {
      name: client.name,
      phone: client.phone,
      email: client.email ?? '',
      address: client.address ?? '',
      pets: client.pets.map((pet) => ({ ...pet }))
    };
    this.showForm = true;
  }

  onSearchChange(term: string): void {
    this.searchTerm = term;
    this.currentPage = 0;
    this.searchTerms.next(term.trim());
  }

  changePage(page: number): void {
    if (page < 0 || page >= this.totalPages || this.searchTerm.trim()) return;
    this.currentPage = page;
    this.loadClients();
  }

  saveClient(form: NgForm): void {
    if (form.invalid || this.draft.pets.some((pet) => !pet.name.trim() || !pet.species.trim())) return;
    const clientData = { ...this.draft, pets: this.draft.pets.map((pet) => ({ ...pet })) };
    this.isSaving = true;
    this.statusMessage = '';
    this.errorMessage = '';
    const request = this.editingClient
      ? this.clientData.update(this.editingClient, clientData)
      : this.clientData.create(clientData);
    request.subscribe({
      next: (savedClient) => {
        this.statusMessage = this.editingClient
          ? `Os dados de ${savedClient.name} foram atualizados.`
          : `Cliente ${savedClient.name} cadastrado.`;
        this.finishForm(form);
        this.currentPage = 0;
        this.searchTerm = '';
        this.loadClients();
      },
      error: (error: unknown) => {
        this.handleRequestError(error, this.editingClient
          ? 'Não foi possível atualizar o cliente.'
          : 'Não foi possível cadastrar o cliente.');
      },
      complete: () => this.isSaving = false
    });
  }

  removeClient(client: Client): void {
    const related = this.clientData.isInUse(client);
    const confirmation = related
      ? `${client.name} possui orçamentos relacionados. O cadastro será arquivado, preservando o histórico. Deseja continuar?`
      : `${client.name} será excluído permanentemente. Deseja continuar?`;
    if (!window.confirm(confirmation)) return;

    this.isSaving = true;
    const request: Observable<'archived' | 'deleted'> = related
      ? this.clientData.archiveClient(client).pipe(map(() => 'archived' as const))
      : this.clientData.deleteClient(client.id).pipe(
        map(() => 'deleted' as const),
        catchError((error: unknown) => error instanceof HttpErrorResponse && error.status === 409
          ? this.clientData.archiveClient(client).pipe(map(() => 'archived' as const))
          : throwError(() => error))
      );
    request.subscribe({
      next: (result) => {
        this.statusMessage = result === 'archived'
          ? `${client.name} foi arquivado.`
          : `${client.name} foi excluído.`;
        if (result === 'deleted' && this.currentPage > 0
          && this.totalClients - 1 <= this.currentPage * this.pageSize) {
          this.currentPage--;
        }
        this.loadClients();
      },
      error: (error: unknown) => this.handleRequestError(error, 'Não foi possível excluir ou arquivar o cliente.'),
      complete: () => this.isSaving = false
    });
  }

  restoreClient(client: Client): void {
    this.isSaving = true;
    this.clientData.restoreClient(client).subscribe({
      next: (restoredClient) => {
        this.statusMessage = `${restoredClient.name} foi reativado.`;
        this.loadClients();
      },
      error: (error: unknown) => this.handleRequestError(error, 'Não foi possível reativar o cliente.'),
      complete: () => this.isSaving = false
    });
  }

  cancelForm(): void {
    this.showForm = false;
    this.editingClient = null;
    this.draft = this.createEmptyClient();
  }

  private loadClients(page = this.currentPage): void {
    this.currentPage = page;
    this.searchTerms.next(this.searchTerm.trim());
  }

  private loadPage(page: number) {
    return this.clientData.getAll({ page, size: this.pageSize, sort: 'name,asc' }).pipe(
      tap((clients) => {
        this.totalClients = clients.totalElements;
        this.totalPages = clients.totalPages;
        this.currentPage = clients.number;
      }),
      map((response) => response.content)
    );
  }

  private finishForm(form: NgForm): void {
    this.draft = this.createEmptyClient();
    form.resetForm();
    this.showForm = false;
    this.editingClient = null;
  }

  private handleRequestError(error: unknown, fallback: string): void {
    this.errorMessage = this.describeError(error, fallback);
    this.isLoading = false;
    this.isSaving = false;
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const detail = typeof error.error === 'string'
        ? error.error
        : error.error?.detail ?? error.error?.message;
      return detail ? `${fallback} ${detail}` : `${fallback} (HTTP ${error.status}).`;
    }
    if (error instanceof Error) return `${fallback} ${error.message}`;
    return fallback;
  }
}
