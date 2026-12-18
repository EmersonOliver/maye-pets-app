import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { PetService } from './service-catalog.service';
import { ServicesComponent } from './services.component';

const existingService: PetService = {
  id: 'walk',
  title: 'Passeios',
  subtitle: 'Dog walker',
  description: 'Passeios seguros e divertidos.',
  baseRate: 45,
  chargeTravel: true,
  active: true,
  icon: 'bi-sun',
  color: 'peach',
  details: []
};

function validForm(): NgForm {
  const form = jasmine.createSpyObj<NgForm>('NgForm', ['resetForm']);
  Object.defineProperty(form, 'invalid', { value: false });
  return form;
}

describe('ServicesComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ServicesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lets the user choose a service icon visually and sends it to the API', () => {
    const fixture = TestBed.createComponent(ServicesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne('/api/mayepets/services').flush([]);

    component.createService();
    fixture.detectChanges();
    const picker = fixture.nativeElement.querySelector('[role="combobox"]') as HTMLButtonElement;
    picker.click();
    fixture.detectChanges();

    const options = Array.from(fixture.nativeElement.querySelectorAll('[role="option"]')) as HTMLButtonElement[];
    const walkIcon = options.find((option) => option.textContent?.includes('Passeio ao ar livre'));
    expect(walkIcon).toBeDefined();
    walkIcon!.click();
    fixture.detectChanges();

    expect(component.draft.icon).toBe('bi-sun');
    component.draft.title = 'Passeios';
    component.draft.description = 'Passeios seguros e divertidos.';
    component.draft.baseRate = 45;
    component.saveService(validForm());

    const request = http.expectOne('/api/mayepets/services');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.icon).toBe('bi-sun');
    request.flush({ ...request.request.body, id: 'walk' });
  });

  it('keeps the existing icon selected when editing a service', () => {
    const fixture = TestBed.createComponent(ServicesComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne('/api/mayepets/services').flush([existingService]);
    component.editService(existingService);
    fixture.detectChanges();

    expect(component.draft.icon).toBe('bi-sun');
    expect(fixture.nativeElement.querySelector('[role="combobox"]').textContent).toContain('Passeio ao ar livre');

    component.saveService(validForm());
    const request = http.expectOne('/api/mayepets/services/walk');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.icon).toBe('bi-sun');
    request.flush(existingService);
  });
});
