import { createContext, useContext } from "react";
import type { Address } from "./addresses-context";

export type BillingAddress = Pick<Address, "street" | "line2" | "city" | "state" | "zip">;
export type PaymentCard = { id: string; brand: string; last4: string; type?: string; billingAddress: BillingAddress };
export interface PaymentMethodsState {
  cards: PaymentCard[];
  defaultCardId: string | null;
  loading: boolean;
  loadError: boolean;
  pending: boolean;
  error: string | null;
  retry: () => void;
  clearError: () => void;
  addCard: (card: PaymentCard, makeDefault: boolean) => Promise<boolean>;
  deleteCard: (id: string, replacementId?: string) => Promise<boolean>;
  setDefaultCardId: (id: string) => Promise<boolean>;
  updateBillingAddress: (id: string, address: BillingAddress) => Promise<boolean>;
}
export const PaymentMethodsContext = createContext<PaymentMethodsState | null>(null);
export function usePaymentMethods() {
  const context = useContext(PaymentMethodsContext);
  if (!context) throw new Error("usePaymentMethods requires PaymentMethodsProvider");
  return context;
}
