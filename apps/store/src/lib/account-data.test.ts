import { beforeEach, describe, expect, test, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ getSupabase: async () => ({ rpc }) }));

beforeEach(() => { rpc.mockReset(); });

describe("demo payment persistence", () => {
  test("sends only allowed card and billing metadata with the expected account", async () => {
    const result = { cards: [], defaultCardId: null };
    rpc.mockResolvedValue({ data: result, error: null });
    const { changeCard } = await import("./account-data");
    const card = { id: "card-id", brand: "Visa", type: "visa", last4: "4242", number: "4242424242424242", security: "123", billingAddress: { street: "123 Main", line2: "", city: "New York", state: "NY", zip: "10001", extra: "do not send" } };
    await expect(changeCard("user-id", "add", card.id, card, true)).resolves.toEqual(result);
    expect(rpc).toHaveBeenCalledWith("change_demo_card", { p_expected_user: "user-id", p_action: "add", p_id: "card-id", p_make_default: true, p_replacement_id: null, p_data: { brand: "Visa", type: "visa", last4: "4242", billingAddress: { street: "123 Main", line2: "", city: "New York", state: "NY", zip: "10001" } } });
  });

  test("propagates save failures so the form can retain its data", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("offline") });
    const { changeCard } = await import("./account-data");
    await expect(changeCard("user-id", "delete", "card-id")).rejects.toThrow("offline");
  });
});
