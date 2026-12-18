import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.component').then((module) => module.DashboardComponent)
  },
  {
    path: 'clientes',
    loadComponent: () => import('./features/clients/clients.component').then((module) => module.ClientsComponent)
  },
  {
    path: 'servicos',
    loadComponent: () => import('./features/services/services.component').then((module) => module.ServicesComponent)
  },
  {
    path: 'orcamentos/atendimentos',
    redirectTo: 'atendimentos/acompanhamento',
    pathMatch: 'full'
  },
  {
    path: 'atendimentos/criar',
    loadComponent: () => import('./features/attendance/create-attendance/create-attendance.component').then((module) => module.CreateAttendanceComponent)
  },
  {
    path: 'agenda',
    loadComponent: () => import('./features/attendance/agenda/agenda.component').then((module) => module.AgendaComponent)
  },
  {
    path: 'atendimentos/acompanhamento',
    loadComponent: () => import('./features/quotes/quote-tracking/quote-tracking.component').then((module) => module.QuoteTrackingComponent)
  },
  {
    path: 'orcamentos',
    loadComponent: () => import('./features/quotes/quotes.component').then((module) => module.QuotesComponent)
  },
  { path: '**', redirectTo: 'dashboard' }
];
