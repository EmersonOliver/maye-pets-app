import { ServiceCatalogService } from './service-catalog.service';

describe('ServiceCatalogService', () => {
  beforeEach(() => {
    localStorage.removeItem('maye-pets.services');
    localStorage.removeItem('maye-pets.quotes');
  });

  it('persists new services and edited base rates for use in quotes', () => {
    const catalog = new ServiceCatalogService();
    const added = catalog.add({
      title: 'Banho em domicílio',
      subtitle: 'Higiene',
      description: 'Banho personalizado na casa do cliente.',
      baseRate: 90,
      chargeTravel: true,
      active: true,
      icon: 'bi-stars',
      color: 'mint',
      details: []
    });

    const reloadedCatalog = new ServiceCatalogService();
    const savedService = reloadedCatalog.findById(added.id);
    if (!savedService) throw new Error('Serviço recém-cadastrado não foi persistido.');
    reloadedCatalog.update({ ...savedService, baseRate: 105 });

    expect(new ServiceCatalogService().findById(added.id)?.baseRate).toBe(105);
  });

  it('removes a service that is not referenced by saved quotes', () => {
    const catalog = new ServiceCatalogService();
    const added = catalog.add({
      title: 'Banho em domicílio',
      subtitle: 'Higiene',
      description: 'Banho personalizado na casa do cliente.',
      baseRate: 90,
      chargeTravel: true,
      active: true,
      icon: 'bi-stars',
      color: 'mint',
      details: []
    });

    expect(catalog.remove(added.id)).toBe('removed');
    expect(catalog.findById(added.id)).toBeUndefined();
  });

  it('archives a service referenced by legacy saved quotes', () => {
    const catalog = new ServiceCatalogService();
    const added = catalog.add({
      title: 'Banho em domicílio',
      subtitle: 'Higiene',
      description: 'Banho personalizado na casa do cliente.',
      baseRate: 90,
      chargeTravel: true,
      active: true,
      icon: 'bi-stars',
      color: 'mint',
      details: []
    });
    localStorage.setItem('maye-pets.quotes', JSON.stringify([{ serviceName: added.title }]));

    expect(catalog.remove(added.id)).toBe('archived');
    expect(catalog.findById(added.id)?.active).toBeFalse();
    expect(catalog.findActiveById(added.id)).toBeUndefined();
  });

  it('links legacy quote history to a service before its title changes', () => {
    const catalog = new ServiceCatalogService();
    const added = catalog.add({
      title: 'Banho em domicílio',
      subtitle: 'Higiene',
      description: 'Banho personalizado na casa do cliente.',
      baseRate: 90,
      chargeTravel: true,
      active: true,
      icon: 'bi-stars',
      color: 'mint',
      details: []
    });
    localStorage.setItem('maye-pets.quotes', JSON.stringify([{ serviceName: added.title }]));
    catalog.update({ ...added, title: 'Banho e higiene' });

    expect(JSON.parse(localStorage.getItem('maye-pets.quotes') ?? '[]')[0].serviceId).toBe(added.id);
  });
});
