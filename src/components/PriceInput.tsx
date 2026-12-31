"use client";

import { useId } from "react";
import { checkPrice, digitsOnly, groupDigits } from "@/lib/persian-number";

/**
 * Price field: always TOMAN (the unit stored in the database), with live 3-digit grouping
 * and a Persian word caption. There is no Rial option.
 */
export function PriceInput({ label, value, onChange, required, placeholder }: { label: string; value: string; onChange: (toman: string) => void; required?: boolean; placeholder?: string }) {
  const id = useId();
  const shown = value ? groupDigits(String(Number(value) || "")) : "";
  const check = checkPrice(shown, "toman");

  const change = (raw: string) => {
    const d = digitsOnly(raw);
    onChange(d ? String(Number(d)) : "");
  };

  return (
    <div className="price-input">
      <label htmlFor={id}><span>{label}</span></label>
      <div className="pi-row">
        <input id={id} inputMode="numeric" dir="ltr" autoComplete="off" required={required} placeholder={placeholder} value={shown} onChange={(e) => change(e.target.value)} aria-describedby={`${id}-cap`} />
        <span className="pi-unit pi-fixed" aria-label="واحد: تومان">تومان</span>
      </div>
      <p id={`${id}-cap`} className="pi-caption" data-warn={check?.warning ? "1" : undefined} aria-live="polite">
        {check ? (
          <>
            <b>{check.caption}</b>
            {check.warning ? <em>{check.warning}</em> : null}
          </>
        ) : (
          "\u00a0"
        )}
      </p>
    </div>
  );
}
