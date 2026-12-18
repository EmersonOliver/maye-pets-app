import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NewPetService, PetService, ServiceCatalogService } from './service-catalog.service';

const serviceDraft: NewPetService = {
  title: 'Banho em domicílio',
  subtitle: 'Higiene',
  description: 'Banho personalizado na casa do cliente.',
  baseRate: 90,
  chargeTravel: true,
  active: true,
  icon: 'bi-stars',
  color: 'mint',
  details: []
};

function createdService(id = 'service-1'): PetService {
  return { ...serviceDraft, id };
}

describe('ServiceCatalogService', () => {
  let catalog: ServiceCatalogService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    catalog = TestBed.inject(ServiceCatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the service catalog from the REST endpoint', () => {
    let response: PetService[] = [];
    catalog.loadServices().subscribe((services) => response = services);

    const request = http.expectOne('/api/mayepets/services');
    expect(request.request.method).toBe('GET');
    request.flush([createdService()]);

    expect(response).toEqual([createdService()]);
    expect(catalog.activeServices).toEqual([createdService()]);
  });

  it('creates and updates services through the REST endpoints', () => {
    let saved: PetService | undefined;
    catalog.add(serviceDraft).subscribe((service) => saved = service);
    const createRequest = http.expectOne('/api/mayepets/services');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual(serviceDraft);
    createRequest.flush(createdService());
    expect(saved).toEqual(createdService());

    const updated = { ...createdService(), baseRate: 105 };
    catalog.update(updated).subscribe((service) => saved = service);
    const updateRequest = http.expectOne('/api/mayepets/services/service-1');
    expect(updateRequest.request.method).toBe('PUT');
    const { id: _id, ...updateBody } = updated;
    expect(updateRequest.request.body).toEqual(updateBody);
    updateRequest.flush(updated);

    expect(catalog.findById('service-1')?.baseRate).toBe(105);
  });

  it('uses the server removal result to remove or archive a service', () => {
    catalog.loadServices().subscribe();
    http.expectOne('/api/mayepets/services').flush([createdService()]);

    let removalResult: 'removed' | 'archived' | undefined;
    catalog.remove('service-1').subscribe((result) => removalResult = result);
    const request = http.expectOne('/api/mayepets/services/service-1');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.responseType).toBe('text');
    request.flush('archived');

    expect(removalResult).toBe('archived');
    expect(catalog.findById('service-1')?.active).toBeFalse();
  });

  it('restores a service through the dedicated endpoint', () => {
    catalog.loadServices().subscribe();
    http.expectOne('/api/mayepets/services').flush([{ ...createdService(), active: false }]);

    let restored: PetService | undefined;
    catalog.restore('service-1').subscribe((service) => restored = service);
    const request = http.expectOne('/api/mayepets/services/service-1/restore');
    expect(request.request.method).toBe('PUT');
    request.flush(createdService());

    expect(restored?.active).toBeTrue();
    expect(catalog.findActiveById('service-1')).toEqual(createdService());
  });
});
