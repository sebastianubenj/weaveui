import type { ReactNode } from "react";
import { PaymentMethodsContext, type BillingAddress, type PaymentCard } from "./payment-methods-context";
import { changeCard, loadCards, type CardSnapshot } from "./account-data";
import { useAccountCollection } from "./use-account-collection";

const guestInitial: CardSnapshot = {
  cards: [
    { id: "visa", brand: "Visa", last4: "4242", type: "visa", billingAddress: { street: "456 Main Street", line2: "Apt 8C", city: "New York", state: "NY", zip: "10001" } },
    { id: "mastercard", brand: "Mastercard", last4: "3737", type: "mastercard", billingAddress: { street: "123 Main Street", line2: "Apt 4B", city: "New York", state: "NY", zip: "10001" } },
  ],
  defaultCardId: "visa",
};
function isGuestSnapshot(value: unknown): value is CardSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<CardSnapshot>;
  return Array.isArray(snapshot.cards) && snapshot.cards.every(card => card && typeof card.id === "string" && typeof card.brand === "string" && typeof card.last4 === "string" && card.billingAddress && ["street", "line2", "city", "state", "zip"].every(key => typeof card.billingAddress[key as keyof BillingAddress] === "string")) && (snapshot.defaultCardId === null ? snapshot.cards.length === 0 : snapshot.cards.some(card => card.id === snapshot.defaultCardId));
}
type Action = { type: "add"; card: PaymentCard; makeDefault: boolean } | { type: "billing"; id: string; address: BillingAddress } | { type: "default"; id: string } | { type: "delete"; id: string; replacementId?: string };
function localChange(current: CardSnapshot, action: Action): CardSnapshot {
  if (action.type === "add") return { cards: [...current.cards, action.card], defaultCardId: action.makeDefault || !current.defaultCardId ? action.card.id : current.defaultCardId };
  if (action.type === "billing") return { ...current, cards: current.cards.map(card => card.id === action.id ? { ...card, billingAddress: action.address } : card) };
  if (action.type === "default") return current.cards.some(card => card.id === action.id) ? { ...current, defaultCardId: action.id } : current;
  if (!current.cards.some(card => card.id === action.id)) return current;
  const remaining = current.cards.filter(card => card.id !== action.id);
  if (current.defaultCardId === action.id && remaining.length > 1 && !remaining.some(card => card.id === action.replacementId)) return current;
  return { cards: remaining, defaultCardId: current.defaultCardId === action.id ? (remaining.find(card => card.id === action.replacementId)?.id ?? remaining[0]?.id ?? null) : current.defaultCardId };
}
function remoteChange(action: Action, userId: string) {
  if (action.type === "add") return changeCard(userId, "add", action.card.id, action.card, action.makeDefault);
  if (action.type === "billing") return changeCard(userId, "billing", action.id, action.address);
  if (action.type === "default") return changeCard(userId, "default", action.id);
  return changeCard(userId, "delete", action.id, undefined, false, action.replacementId);
}
export function PaymentMethodsProvider({ children }: { children: ReactNode }) {
  const { data, loading, loadError, pending, error, retry, clearError, mutate } = useAccountCollection(guestInitial, "weave-guest-demo-cards", isGuestSnapshot, loadCards, remoteChange, localChange);
  return <PaymentMethodsContext.Provider value={{ ...data, loading, loadError, pending, error, retry, clearError, addCard: (card, makeDefault) => mutate({ type: "add", card, makeDefault }), deleteCard: (id, replacementId) => mutate({ type: "delete", id, replacementId }), setDefaultCardId: id => mutate({ type: "default", id }), updateBillingAddress: (id, address) => mutate({ type: "billing", id, address }) }}>{children}</PaymentMethodsContext.Provider>;
}
