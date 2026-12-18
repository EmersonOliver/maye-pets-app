export interface Pet {
  id?: string;
  name: string;
  species: string;
  vaccinated: boolean;
  dewormed: boolean;
  neutered: boolean;
  size: string;
  weight: number | null;
}

export interface Client {
  id: string;
  active: boolean;
  name: string;
  email: string | null;
  phone: string;
  address: string;
  pets: Pet[];
}

export type NewClient = Omit<Client, 'id' | 'active'>;

export type ClientRequest = Omit<NewClient, 'pets' | 'address' | 'email'> & {
  email: string | null;
  address: string | null;
  active?: boolean;
};

export type PetRequest = Omit<Pet, 'id'>;
