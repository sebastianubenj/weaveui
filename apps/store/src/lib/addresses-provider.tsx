import type { ReactNode } from "react";
import { AddressesContext, type Address } from "./addresses-context";
import { changeAddress, loadAddresses, type AddressSnapshot } from "./account-data";
import { useAccountCollection } from "./use-account-collection";

const guestInitial: AddressSnapshot = {
  addresses: [
    { id: "home", name: "Home", first: "John", last: "Doe", street: "123 Main Street", line2: "Apt 4B", city: "New York", state: "NY", zip: "10001" },
    { id: "work", name: "Work", first: "John", last: "Doe", street: "456 Main Street", line2: "Apt 8C", city: "New York", state: "NY", zip: "10001" },
  ],
  defaultAddressId: "home",
};
function isGuestSnapshot(value: unknown): value is AddressSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<AddressSnapshot>;
  return Array.isArray(snapshot.addresses) && snapshot.addresses.every(address => address && ["id", "name", "first", "last", "street", "line2", "city", "state", "zip"].every(key => typeof address[key as keyof Address] === "string")) && (snapshot.defaultAddressId === null ? snapshot.addresses.length === 0 : snapshot.addresses.some(address => address.id === snapshot.defaultAddressId));
}
type Action = { type: "add"; address: Address; makeDefault: boolean } | { type: "update"; address: Address; makeDefault: boolean } | { type: "default"; id: string } | { type: "delete"; id: string; replacementId?: string };
function localChange(current: AddressSnapshot, action: Action): AddressSnapshot {
  if (action.type === "add") return { addresses: [...current.addresses, action.address], defaultAddressId: action.makeDefault || !current.defaultAddressId ? action.address.id : current.defaultAddressId };
  if (action.type === "update") return { addresses: current.addresses.map(item => item.id === action.address.id ? action.address : item), defaultAddressId: action.makeDefault ? action.address.id : current.defaultAddressId };
  if (action.type === "default") return current.addresses.some(item => item.id === action.id) ? { ...current, defaultAddressId: action.id } : current;
  const remaining = current.addresses.filter(item => item.id !== action.id);
  if (current.defaultAddressId === action.id && remaining.length > 1 && !remaining.some(item => item.id === action.replacementId)) return current;
  return { addresses: remaining, defaultAddressId: current.defaultAddressId === action.id ? (remaining.find(item => item.id === action.replacementId)?.id ?? remaining[0]?.id ?? null) : current.defaultAddressId };
}
function remoteChange(action: Action, userId: string) {
  if (action.type === "add" || action.type === "update") return changeAddress(userId, action.type, action.address.id, action.address, action.makeDefault);
  if (action.type === "default") return changeAddress(userId, "default", action.id);
  return changeAddress(userId, "delete", action.id, undefined, false, action.replacementId);
}
export function AddressesProvider({ children }: { children: ReactNode }) {
  const { data, loading, loadError, pending, error, retry, clearError, mutate } = useAccountCollection(guestInitial, "weave-guest-addresses", isGuestSnapshot, loadAddresses, remoteChange, localChange);
  return <AddressesContext.Provider value={{ ...data, loading, loadError, pending, error, retry, clearError, addAddress: (address, makeDefault) => mutate({ type: "add", address, makeDefault }), updateAddress: (address, makeDefault) => mutate({ type: "update", address, makeDefault }), deleteAddress: (id, replacementId) => mutate({ type: "delete", id, replacementId }), setDefaultAddressId: id => mutate({ type: "default", id }) }}>{children}</AddressesContext.Provider>;
}
