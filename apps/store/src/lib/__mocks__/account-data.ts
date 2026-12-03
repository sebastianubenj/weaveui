import type { Address } from "../addresses-context";
import type { BillingAddress, PaymentCard } from "../payment-methods-context";
import type { AddressSnapshot, CardSnapshot } from "../account-data";

const seededAddresses: AddressSnapshot = { addresses: [
  { id: "home", name: "Home", first: "John", last: "Doe", street: "123 Main Street", line2: "Apt 4B", city: "New York", state: "NY", zip: "10001" },
  { id: "work", name: "Work", first: "John", last: "Doe", street: "456 Main Street", line2: "Apt 8C", city: "New York", state: "NY", zip: "10001" },
], defaultAddressId: "home" };
const seededCards: CardSnapshot = { cards: [
  { id: "visa", brand: "Visa", type: "visa", last4: "4242", billingAddress: { street: "456 Main Street", line2: "Apt 8C", city: "New York", state: "NY", zip: "10001" } },
  { id: "mastercard", brand: "Mastercard", type: "mastercard", last4: "3737", billingAddress: { street: "123 Main Street", line2: "Apt 4B", city: "New York", state: "NY", zip: "10001" } },
], defaultCardId: "visa" };
type MockStore = { addresses: Map<string, AddressSnapshot>; cards: Map<string, CardSnapshot>; failNextWrite: boolean; failNextAddressLoad: boolean };
const testGlobal = globalThis as typeof globalThis & { __weaveAccountMock?: MockStore };
function store() { return testGlobal.__weaveAccountMock ??= { addresses: new Map(), cards: new Map(), failNextWrite: false, failNextAddressLoad: false }; }
export function resetAccountData() { const state = store(); state.addresses = new Map([["test-user", structuredClone(seededAddresses)]]); state.cards = new Map([["test-user", structuredClone(seededCards)]]); state.failNextWrite = false; state.failNextAddressLoad = false; }
export function failAccountWrite() { store().failNextWrite = true; }
export function failAddressLoad() { store().failNextAddressLoad = true; }
export function restoreAddressLoad() { store().failNextAddressLoad = false; }
export function useEmptyAccountData() { store().addresses.set("test-user", { addresses: [], defaultAddressId: null }); store().cards.set("test-user", { cards: [], defaultCardId: null }); }
function checkFailure() { if (store().failNextWrite) { store().failNextWrite = false; throw new Error("Simulated write failure"); } }
export async function loadAddresses(userId: string): Promise<AddressSnapshot> { if (store().failNextAddressLoad) throw new Error("Simulated load failure"); return structuredClone(store().addresses.get(userId) ?? { addresses: [], defaultAddressId: null }); }
export async function loadCards(userId: string): Promise<CardSnapshot> { return structuredClone(store().cards.get(userId) ?? { cards: [], defaultCardId: null }); }
export async function changeAddress(userId: string, action: "add" | "update" | "default" | "delete", id: string, data?: Address, makeDefault = false, replacementId?: string): Promise<AddressSnapshot> {
  checkFailure();
  const addresses = await loadAddresses(userId);
  if (action === "add" && data) { addresses.addresses.push(data); if (makeDefault || !addresses.defaultAddressId) addresses.defaultAddressId = id; }
  if (action === "update" && data) { addresses.addresses = addresses.addresses.map(item => item.id === id ? data : item); if (makeDefault) addresses.defaultAddressId = id; }
  if (action === "default") addresses.defaultAddressId = id;
  if (action === "delete") { addresses.addresses = addresses.addresses.filter(item => item.id !== id); if (addresses.defaultAddressId === id) addresses.defaultAddressId = replacementId ?? addresses.addresses[0]?.id ?? null; }
  store().addresses.set(userId, structuredClone(addresses));
  return structuredClone(addresses);
}
export async function changeCard(userId: string, action: "add" | "billing" | "default" | "delete", id: string, data?: PaymentCard | BillingAddress, makeDefault = false, replacementId?: string): Promise<CardSnapshot> {
  checkFailure();
  const cards = await loadCards(userId);
  if (action === "add" && data && "brand" in data) { cards.cards.push(data); if (makeDefault || !cards.defaultCardId) cards.defaultCardId = id; }
  if (action === "billing" && data && !("brand" in data)) cards.cards = cards.cards.map(card => card.id === id ? { ...card, billingAddress: data } : card);
  if (action === "default") cards.defaultCardId = id;
  if (action === "delete") { cards.cards = cards.cards.filter(card => card.id !== id); if (cards.defaultCardId === id) cards.defaultCardId = replacementId ?? cards.cards[0]?.id ?? null; }
  store().cards.set(userId, structuredClone(cards));
  return structuredClone(cards);
}
