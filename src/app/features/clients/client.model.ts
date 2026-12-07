export interface Pet {
  name: string;
  species: string;
  vaccinated: boolean;
  dewormed: boolean;
  neutered: boolean;
  size: string;
  weight: number | null;
}

export interface Client {
  name: string;
  phone: string;
  address: string;
  pets: Pet[];
}
