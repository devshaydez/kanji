export interface WalletValuation {
  /** Live DeepBook quote for selling 1 test SUI, in DBUSDC test dollars. */
  suiQuoteRate: number | null;
  /** DBUSDC already in the wallet, micro test dollars. */
  dbusdcReadyMicro: number;
  /** Test SUI valued at the live quote, micro test dollars. */
  suiValueMicro: number;
  /** DBUSDC ready plus SUI value, micro test dollars. */
  totalTestDollarsMicro: number;
}

/**
 * Value a wallet in test dollars. Claimed funds arrive as test SUI and
 * only become DBUSDC when a pledge swaps them, so counting DBUSDC alone
 * showed $0.00 right after a successful claim. The SUI leg is valued at
 * the live DeepBook quote for 1 SUI; with no live quote it contributes
 * nothing rather than an invented rate.
 */
export function walletValuation(
  suiMist: string,
  dbusdcRaw: string,
  suiQuoteRate: number | null,
): WalletValuation {
  const dbusdcReadyMicro = Number(BigInt(dbusdcRaw || "0"));
  const rate = suiQuoteRate && Number.isFinite(suiQuoteRate) && suiQuoteRate > 0
    ? suiQuoteRate
    : null;
  const rateMicro = rate ? BigInt(Math.round(rate * 1_000_000)) : 0n;
  const suiValueMicro = Number((BigInt(suiMist || "0") * rateMicro) / 1_000_000_000n);
  return {
    suiQuoteRate: rate,
    dbusdcReadyMicro,
    suiValueMicro,
    totalTestDollarsMicro: dbusdcReadyMicro + suiValueMicro,
  };
}
