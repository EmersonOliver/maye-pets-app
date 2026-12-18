import { NgZone } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppComponent } from './app.component';
import { routes } from './app.routes';

describe('AppComponent', () => {
  beforeEach(async () => {
    localStorage.removeItem('maye-pets.quotes');
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should show the Maye Pets brand and navigation', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand strong')?.textContent).toContain('maye pets');
    expect(compiled.querySelector('nav')?.textContent).toContain('Clientes e pets');
  });

  it('should keep the breadcrumb correct when the route has query parameters', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const navigation = TestBed.inject(NgZone).run(() =>
      TestBed.inject(Router).navigateByUrl('/orcamentos?service=daycare'));
    await navigation;
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/mayepets/services').flush([]);
    http.expectOne((request) => request.url === '/api/mayepets/quotes').flush({ content: [] });
    http.expectOne((request) => request.url === '/api/mayepets/clients/search').flush([]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.breadcrumb strong')?.textContent).toContain('Orçamentos');
  });
});
