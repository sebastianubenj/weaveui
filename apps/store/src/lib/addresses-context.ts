import { createContext, useContext } from "react";

export interface Address {
  id: string;
  name: string;
  first: string;
  last: string;
  street: string;
  line2: string;
  city: string;
  state: string;
  zip: string;
}

export interface AddressesState {
  addresses: Address[];
  defaultAddressId: string | null;
  loading: boolean;
  loadError: boolean;
  pending: boolean;
  error: string | null;
  retry: () => void;
  clearError: () => void;
  addAddress: (address: Address, makeDefault: boolean) => Promise<boolean>;
  deleteAddress: (id: string, replacementId?: string) => Promise<boolean>;
  updateAddress: (address: Address, makeDefault: boolean) => Promise<boolean>;
  setDefaultAddressId: (id: string) => Promise<boolean>;
}

export const AddressesContext = createContext<AddressesState | null>(null);

export function useAddresses() {
  const context = useContext(AddressesContext);
  if (!context) throw new Error("useAddresses requires AddressesProvider");
  return context;
}
