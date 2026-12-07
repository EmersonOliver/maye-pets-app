import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './dashboard.component.html'
})
export class DashboardComponent {
  readonly todayLabel = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).toLocaleUpperCase('pt-BR');

  readonly nextBookings = [
    { time: '09:00', name: 'Luna', detail: 'Visita • Camila Rodrigues', icon: 'bi-house-heart', color: 'mint' },
    { time: '11:30', name: 'Thor', detail: 'Passeio • Rafael Costa', icon: 'bi-sun', color: 'peach' },
    { time: '14:00', name: 'Nina e Mel', detail: 'Day care • Juliana Alves', icon: 'bi-balloon-heart', color: 'lavender' }
  ];

  readonly recentClients = [
    { initials: 'CR', name: 'Camila Rodrigues', pets: 'Luna · Gata', color: 'peach' },
    { initials: 'RC', name: 'Rafael Costa', pets: 'Thor · Cachorro', color: 'mint' },
    { initials: 'JA', name: 'Juliana Alves', pets: 'Nina e Mel · Coelhas', color: 'lavender' }
  ];
}
