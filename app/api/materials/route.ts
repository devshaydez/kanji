import { json, err, rateLimit } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { getState, saveState } from "@/lib/store";
import { parseMaterial } from "@/lib/material-parse";
import { ocrPdfText, OCR_MAX_PAGES, OCR_MAX_BYTES } from "@/lib/ai";
import {
  MATERIAL_MAX_BYTES, RIGHTS_TEXT, audit, canReadMaterial,
  createMaterial, materialAddress, materialView,
} from "@/lib/materials";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Materials you own or that a group shared with you. Metadata only. */
export async function GET() {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const state = await getState();
  const mine = state.materials.filter((m) => canReadMaterial(state, m, user.id));
  return json({ materials: mine.map((m) => materialView(m, user.id)), rightsText: RIGHTS_TEXT, maxUploadBytes: MATERIAL_MAX_BYTES, ocrMaxPages: OCR_MAX_PAGES });
}

/**
 * Upload your own material (PDF, EPUB, DOCX or text), alone or for a
 * group. Multipart fields: file, title (optional), rightsConfirmation
 * must be "true". The file is parsed and paginated on the server,
 * scanned PDFs go through text recognition, then the original plus
 * extracted text are Seal-encrypted to Walrus under an on-chain
 * access record. Plaintext is never stored.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Sign in first", 401);
  const limited = rateLimit("material-uploads", user.id, 10, 3600_000);
  if (limited) return limited;
  const ownerAddress = materialAddress(user);
  if (!ownerAddress) return err("Your account address is not known yet. Sign in again and retry.", 409);
  let form: FormData;
  try { form = await req.formData(); } catch { return err("Send the file as a multipart upload with a file field."); }
  if (String(form.get("rightsConfirmation") || "") !== "true")
    return err(`Confirm first: "${RIGHTS_TEXT}" Uploads without that confirmation are refused.`, 400);
  const file = form.get("file");
  if (!(file instanceof File)) return err("Attach the material file first.");
  if (file.size <= 0) return err("That file is empty.");
  if (file.size > MATERIAL_MAX_BYTES)
    return err(`That file is too large here. Keep uploads under ${Math.floor(MATERIAL_MAX_BYTES / 1024 / 1024)}MB; split a long document into parts if needed.`, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let parsed;
  try {
    parsed = await parseMaterial(bytes, { filename: file.name, mimeType: file.type });
  } catch (e) {
    return err(e instanceof Error ? e.message : "That file could not be read.", 422);
  }
  let text = parsed.text;
  let ocr = false;
  let ocrNote: string | undefined;
  if (parsed.needsOcr) {
    if (parsed.format !== "pdf")
      return err("That file has almost no readable text. Try a text-based copy.", 422);
    if ((parsed.pageCountEstimate ?? 0) > OCR_MAX_PAGES)
      return err(`That scan has about ${parsed.pageCountEstimate} pages. Text recognition here covers up to ${OCR_MAX_PAGES} pages; split the scan into parts.`, 422);
    if (bytes.length > OCR_MAX_BYTES)
      return err("That scan is too large for text recognition here. Split it into parts.", 413);
    try {
      text = await ocrPdfText(bytes);
      ocr = true;
      ocrNote = "Scanned pages were read with text recognition. Check names and numbers against the original; Lofi questions come from the recognised text.";
    } catch (e) {
      return err(e instanceof Error ? e.message : "Text recognition failed. Try a clearer scan.", 502);
    }
  }
  const title = String(form.get("title") || parsed.title || file.name.replace(/\.[^.]+$/, "")).trim().slice(0, 160) || "Uploaded material";
  try {
    const material = await createMaterial({
      owner: user, ownerAddress, title,
      filename: file.name.slice(0, 200), format: parsed.format,
      bytes, text, ocr, ocrNote, warnings: parsed.warnings ?? [],
    });
    const state = await getState();
    state.materials.push(material);
    audit(state, user.id, "material.upload", material.id, `${parsed.format} ${material.totalPages} pages${ocr ? " ocr" : ""}`);
    await saveState();
    return json({ material: materialView(material, user.id), note: "Stored encrypted. Only you, and members of a group you share it with, can open it." }, 201);
  } catch (e) {
    return err(e instanceof Error ? e.message : "The upload could not be stored. Nothing was saved in plain text.", 502);
  }
}
