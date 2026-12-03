import { useState } from "react";
import type { CreditCardType } from "credit-card-type/dist/types";
import { Button, InlineFeedback } from "@weaveui/ds";
import { useFormValidation } from "@/components/form-validation-context";
import { CardNumberField, TextField } from "@/components/payment/card-fields";
import { identifyCard } from "@/lib/identify-card";

export function PaymentCardFields({ className = "gap-(--primitives-spacing-4)" }: { className?: string }) {
  const { clear } = useFormValidation();
  const [brand, setBrand] = useState<CreditCardType | null>(null);
  const [testCardVersion, setTestCardVersion] = useState(0);
  return <div className={`flex w-full flex-col ${className}`}>
    <div className="flex w-full"><InlineFeedback role="note" type="info" title="Testing this demo?" className="w-full md:max-w-[20.0625rem] p-(--primitives-spacing-2)" description={<><span className="block">Use test card details to explore the payment flow.</span><Button type="button" size="xs" className="mt-(--primitives-spacing-1)" onClick={() => { clear(["cardholder", "card-number", "expiration", "security"]); setBrand(identifyCard("4242424242424242")); setTestCardVersion(version => version + 1); }}>Use test card</Button></>} /></div>
    <div key={testCardVersion} className="grid gap-(--primitives-spacing-4) md:grid-cols-2">
      <TextField id="cardholder" label="Cardholder name" placeholder="Enter the name on card" autoComplete="cc-name" defaultValue={testCardVersion ? "Alex Doe" : undefined} />
      <CardNumberField brand={brand} onBrandChange={setBrand} defaultValue={testCardVersion ? "4242 4242 4242 4242" : undefined} />
      <TextField id="expiration" label="Expiration date" placeholder="MM/YY" autoComplete="cc-exp" numericFormat="expiration" defaultValue={testCardVersion ? `12/${String((new Date().getFullYear() + 5) % 100).padStart(2, "0")}` : undefined} />
      <TextField id="security" label="Security code" placeholder={brand?.code.name ?? "CVV"} autoComplete="cc-csc" numericFormat="security" securityLength={brand?.code.size} defaultValue={testCardVersion ? "123" : undefined} />
    </div>
  </div>;
}
