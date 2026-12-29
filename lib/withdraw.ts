export type WithdrawCoin = "sui" | "dbusdc";
export const WITHDRAW_DECIMALS: Record<WithdrawCoin, number> = { sui: 9, dbusdc: 6 };
export const WITHDRAW_LABEL: Record<WithdrawCoin, string> = { sui: "test SUI", dbusdc: "DBUSDC" };

export function parseWithdraw(input: { coin?: unknown; amount?: unknown; to?: unknown }) {
  const coin: WithdrawCoin | null = input.coin === "dbusdc" ? "dbusdc" : input.coin === "sui" ? "sui" : null;
  if (!coin) throw new Error("Choose test SUI or DBUSDC to withdraw.");
  const to = String(input.to ?? "").trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(to)) throw new Error("Enter a full Sui address, starting 0x with 64 characters after it.");
  const amountText = String(input.amount ?? "").trim();
  const decimals = WITHDRAW_DECIMALS[coin];
  if (!/^\d+(\.\d+)?$/.test(amountText)) throw new Error("Enter an amount above zero.");
  const [whole, frac = ""] = amountText.split(".");
  if (frac.length > decimals) throw new Error(`${WITHDRAW_LABEL[coin]} allows at most ${decimals} decimal places.`);
  const amountRaw = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
  if (amountRaw <= 0n) throw new Error("Enter an amount above zero.");
  return { coin, to, amountText, amountRaw };
}
export function formatWithdrawAmount(coin: WithdrawCoin, raw: bigint) {
  const d = WITHDRAW_DECIMALS[coin]; const base = 10n ** BigInt(d);
  const frac = (raw % base).toString().padStart(d, "0").replace(/0+$/, "");
  return `${raw / base}${frac ? `.${frac}` : ""} ${WITHDRAW_LABEL[coin]}`;
}
