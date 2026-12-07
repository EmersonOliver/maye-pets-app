import { ClientDataService } from './client-data.service';

describe('ClientDataService', () => {
  beforeEach(() => localStorage.removeItem('maye-pets.clients'));

  it('persists new client records across service instances', () => {
    const firstInstance = new ClientDataService();
    firstInstance.add({
      name: 'Joana Lima',
      phone: '11999990000',
      address: '',
      pets: [{ name: 'Sol', species: 'Peixe', vaccinated: false, dewormed: false, neutered: false, size: 'Pequeno', weight: 1 }]
    });

    const reloadedInstance = new ClientDataService();
    expect(reloadedInstance.clients[0].name).toBe('Joana Lima');
    expect(reloadedInstance.clients[0].pets[0].species).toBe('Peixe');
  });
});
