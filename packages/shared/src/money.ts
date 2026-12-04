/**
 * Money helpers. Amounts travel between API and UI as decimal strings with two
 * decimals ("50000.00"), never as floating-point numbers. Arithmetic is done in
 * integer paise to avoid rounding errors.
 */

export type Money = string;

const MONEY_RE = /^-?\d+(\.\d{1,2})?$/;

export function isMoneyString(value: string): boolean {
  return MONEY_RE.test(value.trim());
}

/** "50000.5" -> 5000050 paise. Throws on malformed input. */
export function toPaise(value: Money | number): number {
  const str = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!MONEY_RE.test(str)) throw new Error(`Invalid money value: ${value}`);
  const negative = str.startsWith("-");
  const [whole = "0", frac = ""] = str.replace("-", "").split(".");
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return negative ? -paise : paise;
}

/** 5000050 paise -> "50000.50" */
export function fromPaise(paise: number): Money {
  const negative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function addMoney(...values: Money[]): Money {
  return fromPaise(values.reduce((sum, v) => sum + toPaise(v), 0));
}

export function subtractMoney(a: Money, b: Money): Money {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function compareMoney(a: Money, b: Money): -1 | 0 | 1 {
  const diff = toPaise(a) - toPaise(b);
  return diff < 0 ? -1 : diff > 0 ? 1 : 0;
}

export function minMoney(a: Money, b: Money): Money {
  return compareMoney(a, b) <= 0 ? a : b;
}

export function isZeroMoney(value: Money): boolean {
  return toPaise(value) === 0;
}

/** Normalise user input such as "1,00,000" or "₹ 50000" to "100000.00". Returns null if not a number. */
export function parseMoneyInput(input: string): Money | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  if (cleaned === "" || !MONEY_RE.test(cleaned)) return null;
  return fromPaise(toPaise(cleaned));
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "100000.00" -> "₹1,00,000.00" */
export function formatINR(value: Money | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const paise = toPaise(value);
  return inrFormatter.format(paise / 100);
}

/** Same as formatINR but without the currency sign, for input fields. */
export function formatINRPlain(value: Money | number): string {
  return formatINR(value).replace("₹", "").trim();
}
