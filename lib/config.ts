import { existsSync } from "fs";
import path from "path";

/**
 * Public testnet ids from the deployed chain build (chain/CHAIN.md).
 * These are public object ids, safe to bake in as defaults so the chain
 * is configured out of the box. Every one can be overridden by env.
 * The charity default is the real Lofi Foundation Sui address
 * (corroborated from the foundation's public posts, lofifoundation.com).
 * The on-chain Config charity is repointed to it with the AdminCap
 * (set_charity). This deployment is testnet, so settled shares are
 * fake test money and no real value reaches the foundation; on
 * mainnet the same routing would send real funds to this address.
 */
export const CHAIN_DEFAULTS = {
  packageId: "0xb90358068c7ba95623d20a1d8e22e5ce9a6c37b702863bcdddd49ddb7878a595",
  configId: "0x102bfceab3bded87b96d4de27f83de46ef5ad16477dbcfaa62d8b37c030d05ce",
  verifierCapId: "0x76af2e2a8a456a0cfda17a6d00a49286fdd193598c40f230c0bde0b254d77c75",
  reviewerCapId: "0xbd6ead2b6a366612230b045986fd732b5fa851a58fed28e9495bf603b87fa23d", 
  dbusdcType:
    "0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDC::DBUSDC",
  deepType:
    "0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP",
  suiDbusdcPoolId:
    "0x1c19362ca52b8ffd7a33cee805a67d40f31e6ba303753fd3a4cfdfacea7163a5",
  deepbookPackageId:
    "0x4b1c2a827983d8fa73f6dc366cfab23636ae52e81e499d8724b71408fe6a00a4",
  lofiFoundationAddress:
    "0xb1a99b2135e594ed62506352a79362a146dda11398cacb187cb42533b66ce69c",
} as const;

export const SUI_TYPE = "0x2::sui::SUI";
export const CLOCK_ID = "0x6";

export const env = (k: string) => process.env[k]?.trim() || "";

export const packageId = () =>
  env("NEXT_PUBLIC_KANJI_PACKAGE_ID") || CHAIN_DEFAULTS.packageId;
export const configId = () =>
  env("NEXT_PUBLIC_KANJI_CONFIG_ID") || CHAIN_DEFAULTS.configId;
export const verifierCapId = () =>
  env("VERIFIER_CAP_ID") || CHAIN_DEFAULTS.verifierCapId;
export const reviewerCapId = () =>
  env("REVIEWER_CAP_ID") || CHAIN_DEFAULTS.reviewerCapId;
export const dbusdcType = () =>
  env("NEXT_PUBLIC_DBUSDC_TYPE") || CHAIN_DEFAULTS.dbusdcType;
/**
 * Coin type signed-in pledges are created in: always DBUSDC, swapped
 * from test SUI on DeepBook in the pledge transaction. Demo pledges
 * are separate and placed directly in small amounts of demo test SUI.
 * (NEXT_PUBLIC_PLEDGE_COIN_TYPE used to switch this and silently
 * disabled the signed-in swap path in production; it is ignored now.)
 */
export const pledgeCoinType = () => dbusdcType();
export const pledgeCoinIsSui = () => pledgeCoinType() === SUI_TYPE;
export const charityAddress = () =>
  env("NEXT_PUBLIC_LOFI_CHARITY_ADDRESS") || CHAIN_DEFAULTS.lofiFoundationAddress;
/** The configured address is the real Lofi Foundation address. */
export const charityIsPlaceholder = () => false;
export const suiDbusdcPoolId = () =>
  env("DEEPBOOK_POOL_ID") || CHAIN_DEFAULTS.suiDbusdcPoolId;
export const deepbookPackageId = () =>
  env("DEEPBOOK_PACKAGE_ID") || CHAIN_DEFAULTS.deepbookPackageId;

export function walrusBooksConfigured(): boolean {
  if (env("BOOKS_WALRUS_JSON")) return true;
  try {
    return (
      existsSync(path.join(process.cwd(), "books-walrus.json")) ||
      existsSync(path.join(process.cwd(), "data", "books-walrus.json"))
    );
  } catch {
    return false;
  }
}

export function configStatus() {
  return {
    enokiPublic: !!env("NEXT_PUBLIC_ENOKI_PUBLIC_KEY"),
    googleClient: !!env("NEXT_PUBLIC_GOOGLE_CLIENT_ID"),
    enokiPrivate: !!env("ENOKI_PRIVATE_KEY"),
    gemini: !!env("GEMINI_API_KEY"),
    database: !!env("DATABASE_URL"),
    charityAddress: true,
    charityIsPlaceholder: charityIsPlaceholder(),
    packageId: true,
    configId: true,
    dbusdcType: true,
    pledgeCoinType: true,
    pledgeCoinIsSui: pledgeCoinIsSui(),
    deepbookPool: true,
    chain: true,
    verifierCap: true,
    reviewerCap: Boolean(env("REVIEWER_CAP_ID") || CHAIN_DEFAULTS.reviewerCapId),
    verifier: !!env("VERIFIER_SECRET_KEY"),
    demoAccount: !!env("DEMO_ACCOUNT_SECRET_KEY"),
    // Seal testnet server configs are baked in as defaults (lib/chain.ts);
    // SEAL_KEY_SERVER_IDS overrides them.
    seal: true,
    sealCustomServers: !!env("SEAL_KEY_SERVER_IDS"),
    sessionSecret: !!env("SESSION_SECRET"),
    cronSecret: !!env("CRON_SECRET"),
    telegramBot: !!(env("TELEGRAM_BOT_TOKEN") && env("TELEGRAM_BOT_USERNAME")),
    webPush: !!(env("VAPID_PRIVATE_KEY") && (env("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || env("VAPID_PUBLIC_KEY"))),
    walrusBooks: walrusBooksConfigured(),
  };
}

/** Public chain ids for health and status responses. Never secrets. */
export function publicChainInfo() {
  return {
    network: "testnet",
    packageId: packageId(),
    configId: configId(),
    verifierCapId: verifierCapId(),
    reviewerCapId: reviewerCapId(),
    pledgeCoinType: pledgeCoinType(),
    dbusdcType: dbusdcType(),
    suiDbusdcPoolId: suiDbusdcPoolId(),
    charityAddress: charityAddress(),
    charityIsPlaceholder: charityIsPlaceholder(),
  };
}

export const chainConfigured = () =>
  Boolean(packageId() && configId() && pledgeCoinType());

export const geminiModel = () => env("GEMINI_MODEL") || "gemini-3.5-flash-lite";

/** Demo pledge size in mist of test SUI. Small on purpose. */
export const demoPledgeMist = () => {
  const raw = Number(env("DEMO_PLEDGE_MIST"));
  return Number.isFinite(raw) && raw >= 1000 ? BigInt(Math.round(raw)) : 3_000_000n;
};
