import { getSupabase } from "@/lib/supabase";
import type { Address } from "@/lib/addresses-context";
import type { BillingAddress, PaymentCard } from "@/lib/payment-methods-context";

export type AddressSnapshot = { addresses: Address[]; defaultAddressId: string | null };
export type CardSnapshot = { cards: PaymentCard[]; defaultCardId: string | null };
type AddressRow = { id: string; name: string; first_name: string; last_name: string; street: string; line2: string; city: string; state: string; zip: string; is_default: boolean };
type CardRow = { id: string; brand: string; card_type: string | null; last4: string; billing_street: string; billing_line2: string; billing_city: string; billing_state: string; billing_zip: string; is_default: boolean };

async function client() { const value = await getSupabase(); if (!value) throw new Error("Supabase is not configured"); return value; }

export async function loadAddresses(userId: string): Promise<AddressSnapshot> {
  const { data, error } = await (await client()).from("saved_shipping_addresses").select("id,name,first_name,last_name,street,line2,city,state,zip,is_default").eq("user_id", userId).order("created_at").order("id");
  if (error) throw error;
  const rows = (data ?? []) as AddressRow[];
  return { addresses: rows.map(row => ({ id: row.id, name: row.name, first: row.first_name, last: row.last_name, street: row.street, line2: row.line2, city: row.city, state: row.state, zip: row.zip })), defaultAddressId: rows.find(row => row.is_default)?.id ?? null };
}

export async function loadCards(userId: string): Promise<CardSnapshot> {
  const { data, error } = await (await client()).from("saved_demo_cards").select("id,brand,card_type,last4,billing_street,billing_line2,billing_city,billing_state,billing_zip,is_default").eq("user_id", userId).order("created_at").order("id");
  if (error) throw error;
  const rows = (data ?? []) as CardRow[];
  return { cards: rows.map(row => ({ id: row.id, brand: row.brand, type: row.card_type ?? undefined, last4: row.last4, billingAddress: { street: row.billing_street, line2: row.billing_line2, city: row.billing_city, state: row.billing_state, zip: row.billing_zip } })), defaultCardId: rows.find(row => row.is_default)?.id ?? null };
}

export async function changeAddress(userId: string, action: "add" | "update" | "default" | "delete", id: string, data?: Address, makeDefault = false, replacementId?: string): Promise<AddressSnapshot> {
  const { data: result, error } = await (await client()).rpc("change_saved_address", { p_expected_user: userId, p_action: action, p_id: id, p_data: data ?? {}, p_make_default: makeDefault, p_replacement_id: replacementId ?? null });
  if (error) throw error;
  return result as AddressSnapshot;
}

export async function changeCard(userId: string, action: "add" | "billing" | "default" | "delete", id: string, data?: PaymentCard | BillingAddress, makeDefault = false, replacementId?: string): Promise<CardSnapshot> {
  // Only explicitly selected display metadata is sent; never send the card number or security code.
  const address = data && "brand" in data ? data.billingAddress : data;
  const billing = address ? { street: address.street, line2: address.line2, city: address.city, state: address.state, zip: address.zip } : undefined;
  const safe = data && "brand" in data ? { brand: data.brand, type: data.type, last4: data.last4, billingAddress: billing } : billing ?? {};
  const { data: result, error } = await (await client()).rpc("change_demo_card", { p_expected_user: userId, p_action: action, p_id: id, p_data: safe, p_make_default: makeDefault, p_replacement_id: replacementId ?? null });
  if (error) throw error;
  return result as CardSnapshot;
}
