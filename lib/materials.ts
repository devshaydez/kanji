import { createHash } from "crypto";
import type { Material, State, User } from "./store";
import { uid } from "./store";
import { paginate, countWords, fetchWalrusBlob, uploadToWalrus } from "./books-text";
import {
  buildAddMaterialMemberTx,
  buildCreateMaterialTx,
  buildRemoveMaterialMemberTx,
  buildRemoveMaterialTx,
  buildReportMaterialTx,
  buildRestoreMaterialTx,
  demoAddress,
  keypairFromEnv,
  sealDecryptMaterial,
  sealEncryptMaterial,
  signAndExecute,
} from "./chain";

/**
 * Uploaded reading material. The original file plus its extracted,
 * paginated text travel as one JSON bundle, Seal-encrypted under the
 * on-chain MaterialAccess object id, ciphertext only on Walrus.
 * Metadata (never plaintext) lives in Postgres. The server decrypts
 * only after its own owner/member session check; the on-chain
 * seal_approve_material policy approves owner, members, or the
 * verifier operator, and denies everyone else and removed material.
 */
export const MATERIAL_MAX_BYTES = 4 * 1024 * 1024; // Vercel request body limit is about 4.5MB
export const MATERIAL_MAX_WORDS = 400_000;
export const RIGHTS_TEXT =
  "I have the right to share this material with my group in Kanji.";

export interface MaterialBundle {
  filename: string;
  format: string;
  originalBase64: string;
  text: string;
  pages: string[];
}

export const materialBookId = (materialId: string) => `material:${materialId}`;
export const materialIdFromBookId = (bookId: string) =>
  bookId.startsWith("material:") ? bookId.slice("material:".length) : null;

export function materialAddress(user: User): string | null {
  return user.address || (user.demo ? demoAddress() : null);
}

export function canReadMaterial(state: State, material: Material, userId: string): boolean {
  if (material.status === "removed") return false;
  if (material.ownerId === userId) return true;
  if (material.memberUserIds.includes(userId)) return true;
  return state.clubs.some(
    (c) => material.sharedExpeditionIds.includes(c.id) && c.members.includes(userId) && !c.removed,
  );
}

export function audit(state: State, actor: string, action: string, target: string, note: string) {
  state.audit.push({ id: uid(), actor, action, target, note, at: new Date().toISOString() });
  if (state.audit.length > 2000) state.audit = state.audit.slice(-2000);
}

const bundleCache = new Map<string, MaterialBundle>();

export async function loadMaterialBundle(material: Material): Promise<MaterialBundle> {
  const hit = bundleCache.get(material.id);
  if (hit) return hit;
  if (!material.accessObjectId) throw new Error("This material has no on-chain access record");
  const signer =
    keypairFromEnv("VERIFIER_SECRET_KEY") || keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
  if (!signer) throw new Error("Material decryption is not configured on this deployment");
  const encrypted = await fetchWalrusBlob(material.blobId);
  const plain = await sealDecryptMaterial(encrypted, material.accessObjectId, signer);
  const bundle = JSON.parse(new TextDecoder().decode(plain)) as MaterialBundle;
  bundleCache.set(material.id, bundle);
  return bundle;
}

export async function materialPages(
  state: State,
  materialId: string,
): Promise<{ material: Material; pages: string[] } | null> {
  const material = state.materials.find((m) => m.id === materialId);
  if (!material || material.status === "removed") return null;
  const bundle = await loadMaterialBundle(material);
  return { material, pages: bundle.pages };
}

/** Operator keypair: verifier holds material operator authority on-chain. */
export function operatorKeypair() {
  return keypairFromEnv("VERIFIER_SECRET_KEY") || keypairFromEnv("DEMO_ACCOUNT_SECRET_KEY");
}

export interface CreateMaterialInput {
  owner: User;
  ownerAddress: string;
  title: string;
  filename: string;
  format: string;
  bytes: Uint8Array;
  text: string;
  ocr: boolean;
  ocrNote?: string;
  warnings: string[];
}

export async function createMaterial(input: CreateMaterialInput): Promise<Material> {
  const pages = paginate(input.text);
  const pageWords = pages.map(countWords);
  const totalWords = pageWords.reduce((a, b) => a + b, 0);
  if (totalWords < 50)
    throw new Error("That file has almost no readable text. Check the file and try again.");
  if (totalWords > MATERIAL_MAX_WORDS)
    throw new Error(`That material is too long here. Keep uploads under ${MATERIAL_MAX_WORDS.toLocaleString()} words.`);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const kp = operatorKeypair();
  if (!kp) throw new Error("Material storage is not configured on this deployment");
  // Access object first: its id is the Seal identity for the bundle.
  const created = await signAndExecute(
    buildCreateMaterialTx(kp.toSuiAddress(), input.ownerAddress, sha256),
    kp,
  );
  if (!created.materialAccessId)
    throw new Error("The on-chain access record was not created. Nothing was stored.");
  const bundle: MaterialBundle = {
    filename: input.filename,
    format: input.format,
    originalBase64: Buffer.from(input.bytes).toString("base64"),
    text: input.text,
    pages,
  };
  const encrypted = await sealEncryptMaterial(
    created.materialAccessId,
    new TextEncoder().encode(JSON.stringify(bundle)),
  );
  const up = await uploadToWalrus(encrypted);
  const material: Material = {
    id: uid(),
    ownerId: input.owner.id,
    ownerAddress: input.ownerAddress,
    title: input.title,
    format: input.format,
    filename: input.filename,
    sizeBytes: input.bytes.length,
    sha256,
    blobId: up.blobId,
    endEpoch: up.endEpoch,
    accessObjectId: created.materialAccessId,
    accessDigest: created.digest,
    accessExplorer: created.explorer,
    totalPages: pages.length,
    totalWords,
    pageWords,
    ocr: input.ocr,
    ocrNote: input.ocrNote,
    warnings: input.warnings,
    status: "active",
    reportCount: 0,
    rightsConfirmedAt: new Date().toISOString(),
    memberUserIds: [input.owner.id],
    sharedExpeditionIds: [],
    createdAt: new Date().toISOString(),
  };
  bundleCache.set(material.id, bundle);
  return material;
}

/** Add a reader address to the on-chain member list (operator executes). */
export async function chainAddMember(material: Material, address: string): Promise<string | null> {
  const kp = operatorKeypair();
  if (!kp || !material.accessObjectId) return null;
  const r = await signAndExecute(
    buildAddMaterialMemberTx(kp.toSuiAddress(), material.accessObjectId, address),
    kp,
  );
  return r.digest;
}
export async function chainRemoveMember(material: Material, address: string): Promise<string | null> {
  const kp = operatorKeypair();
  if (!kp || !material.accessObjectId) return null;
  const r = await signAndExecute(
    buildRemoveMaterialMemberTx(kp.toSuiAddress(), material.accessObjectId, address),
    kp,
  );
  return r.digest;
}
export async function chainReportMaterial(material: Material): Promise<string | null> {
  const kp = operatorKeypair();
  if (!kp || !material.accessObjectId) return null;
  const r = await signAndExecute(buildReportMaterialTx(kp.toSuiAddress(), material.accessObjectId), kp);
  return r.digest;
}
export async function chainRemoveMaterial(material: Material): Promise<string | null> {
  const kp = operatorKeypair();
  if (!kp || !material.accessObjectId) return null;
  const r = await signAndExecute(buildRemoveMaterialTx(kp.toSuiAddress(), material.accessObjectId), kp);
  bundleCache.delete(material.id);
  return r.digest;
}
export async function chainRestoreMaterial(material: Material): Promise<string | null> {
  const kp = operatorKeypair();
  if (!kp || !material.accessObjectId) return null;
  const r = await signAndExecute(buildRestoreMaterialTx(kp.toSuiAddress(), material.accessObjectId), kp);
  return r.digest;
}

export function materialView(m: Material, userId?: string) {
  return {
    id: m.id,
    title: m.title,
    format: m.format,
    filename: m.filename,
    sizeBytes: m.sizeBytes,
    sha256: m.sha256,
    totalPages: m.totalPages,
    totalWords: m.totalWords,
    pageWords: m.pageWords,
    ocr: m.ocr,
    ocrNote: m.ocrNote ?? null,
    warnings: m.warnings,
    status: m.status,
    reportCount: m.reportCount,
    ownerId: m.ownerId,
    isOwner: userId === m.ownerId,
    memberCount: m.memberUserIds.length,
    sharedExpeditionIds: m.sharedExpeditionIds,
    accessObjectId: m.accessObjectId ?? null,
    accessDigest: m.accessDigest ?? null,
    accessExplorer: m.accessExplorer ?? null,
    blobId: m.blobId,
    storage: "Seal-encrypted on Walrus; only the owner and shared group members can open it",
    createdAt: m.createdAt,
  };
}
