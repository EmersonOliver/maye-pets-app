import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly today = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  constructor(private readonly router: Router) {}

  get currentSection(): string {
    const section = this.router.url.split(/[/?#]/)[1];
    const titles: Record<string, string> = {
      dashboard: 'Painel',
      clientes: 'Clientes e pets',
      servicos: 'Serviços',
      agenda: 'Agenda',
      orcamentos: 'Orçamentos',
      atendimentos: 'Atendimento'
    };

    return titles[section] ?? 'Painel';
  }
}
