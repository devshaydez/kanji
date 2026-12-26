/**
 * Upload material parser: PDF, EPUB, DOCX and plain text.
 *
 * Content is sniffed from magic bytes / container structure, never from
 * the filename or MIME type alone (both are untrusted hints). Only Node
 * builtins are used. ZIP containers (EPUB/DOCX) are read through their
 * central directory with hard guards against zip bombs and path
 * traversal; PDF text is extracted from content streams (FlateDecode,
 * Tj/TJ/'/" operators, literal and hex strings, simple ToUnicode CMaps).
 * Scanned PDFs (almost no extractable words) are flagged `needsOcr`
 * instead of being silently returned as empty books.
 */
import { inflate, inflateRaw, inflateRawSync } from "node:zlib";

export type MaterialFormat = "pdf" | "epub" | "docx" | "text";

export interface ParseResult {
  format: MaterialFormat;
  text: string;
  title?: string;
  needsOcr: boolean;
  pageCountEstimate?: number;
  warnings: string[];
}

export interface ParseMaterialOptions {
  filename?: string;
  mime?: string;
  mimeType?: string;
  contentType?: string;
  /** Lower-only overrides: values above the hard caps are clamped. */
  maxEntries?: number;
  maxTotalUncompressedBytes?: number;
  maxEntryUncompressedBytes?: number;
  maxCompressionRatio?: number;
}

export class MaterialParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaterialParseError";
  }
}

/** Hard container guards. Callers enforce the overall upload size. */
export const MATERIAL_PARSE_LIMITS = {
  maxEntries: 2000,
  maxTotalUncompressedBytes: 50 * 1024 * 1024,
  maxEntryUncompressedBytes: 20 * 1024 * 1024,
  maxCompressionRatio: 100,
  /** Ratio guard only bites above this size; smaller entries are harmless. */
  compressionRatioMinBytes: 1024 * 1024,
  maxPdfStreamBytes: 20 * 1024 * 1024,
  maxPdfTotalStreamBytes: 50 * 1024 * 1024,
} as const;

type BytesInput = Uint8Array | ArrayBuffer;

function toBuffer(bytes: BytesInput): Buffer {
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes);
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function clampLimit(value: number | undefined, hard: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return hard;
  return Math.min(Math.floor(value), hard);
}

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ensp: " ", emsp: " ", thinsp: " ", zwnj: "\u200c", zwj: "\u200d",
  lrm: "\u200e", rlm: "\u200f", shy: "\u00ad",
  copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
  laquo: "«", raquo: "»", bull: "•", middot: "·", dagger: "†", Dagger: "‡",
  permil: "‰", prime: "′", Prime: "″", deg: "°", plusmn: "±", times: "×",
  divide: "÷", minus: "−", frac12: "½", frac14: "¼", frac34: "¾",
  cent: "¢", pound: "£", curren: "¤", yen: "¥", euro: "€",
  sect: "§", para: "¶", iexcl: "¡", iquest: "¿", szlig: "ß",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å",
  aelig: "æ", ccedil: "ç", egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï", ntilde: "ñ",
  ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å",
  AElig: "Æ", Ccedil: "Ç", Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï", Ntilde: "Ñ",
  Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö", Oslash: "Ø",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü", Yacute: "Ý",
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ",
  lambda: "λ", mu: "μ", pi: "π", sigma: "σ", tau: "τ", phi: "φ", omega: "ω",
  Alpha: "Α", Beta: "Β", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ",
  Pi: "Π", Sigma: "Σ", Phi: "Φ", Omega: "Ω",
  le: "≤", ge: "≥", ne: "≠", approx: "≈", infin: "∞", radic: "√",
  larr: "←", uarr: "↑", rarr: "→", darr: "↓", harr: "↔",
  spades: "♠", clubs: "♣", hearts: "♥", diams: "♦",
  check: "✓", cross: "✗", star: "★",
};

export function decodeEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]+);/g,
    (whole, body: string) => {
      if (body.startsWith("#x") || body.startsWith("#X")) {
        const code = parseInt(body.slice(2), 16);
        return isValidCodePoint(code) ? String.fromCodePoint(code) : whole;
      }
      if (body.startsWith("#")) {
        const code = parseInt(body.slice(1), 10);
        return isValidCodePoint(code) ? String.fromCodePoint(code) : whole;
      }
      return NAMED_ENTITIES[body] ?? whole;
    },
  );
}

function isValidCodePoint(code: number): boolean {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff &&
    !(code >= 0xd800 && code <= 0xdfff);
}

/** Normalize whitespace while preserving paragraph (blank line) breaks. */
function normalizeText(input: string): string {
  const text = input
    .normalize("NFC")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b\ufeff]/g, "")
    // Drop C0/C1 controls except tab and newline.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, "")
    .split("\n")
    .map((line) => line.replace(/[ ]{2,}/g, " ").replace(/^[ \t]+|[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text;
}

function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

function estimatePages(text: string): number | undefined {
  const words = countWords(text);
  return words > 0 ? Math.max(1, Math.ceil(words / 300)) : undefined;
}

function cleanTitle(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const title = normalizeText(decodeEntities(raw)).replace(/\s+/g, " ").trim();
  return title ? title.slice(0, 300) : undefined;
}

/** Attribute value by local name, tolerant of prefixes and quote style. */
function xmlAttr(attrs: string, localName: string): string | undefined {
  const re = new RegExp(
    `(?:^|\\s)(?:[A-Za-z_][\\w.-]*:)?${localName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "i",
  );
  const match = attrs.match(re);
  if (!match) return undefined;
  return decodeEntities(match[1] ?? match[2] ?? "");
}

function stripXmlTags(fragment: string): string {
  return decodeEntities(
    fragment
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]*>/g, " "),
  );
}

/* ------------------------------------------------------------------ */
/* CRC32 (ZIP entry verification)                                      */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/* ------------------------------------------------------------------ */
/* ZIP reader (central directory, stored + deflate)                    */
/* ------------------------------------------------------------------ */

interface ZipEntry {
  /** Normalized in-archive path, or null when unsafe (traversal etc). */
  name: string | null;
  rawName: string;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  isDirectory: boolean;
}

interface ZipArchive {
  entries: ZipEntry[];
  byName: Map<string, ZipEntry>;
  warnings: string[];
}

interface ZipLimits {
  maxEntries: number;
  maxTotalUncompressedBytes: number;
  maxEntryUncompressedBytes: number;
  maxCompressionRatio: number;
}

function zipLimits(opts?: ParseMaterialOptions): ZipLimits {
  return {
    maxEntries: clampLimit(opts?.maxEntries, MATERIAL_PARSE_LIMITS.maxEntries),
    maxTotalUncompressedBytes: clampLimit(
      opts?.maxTotalUncompressedBytes,
      MATERIAL_PARSE_LIMITS.maxTotalUncompressedBytes,
    ),
    maxEntryUncompressedBytes: clampLimit(
      opts?.maxEntryUncompressedBytes,
      MATERIAL_PARSE_LIMITS.maxEntryUncompressedBytes,
    ),
    maxCompressionRatio: clampLimit(
      opts?.maxCompressionRatio,
      MATERIAL_PARSE_LIMITS.maxCompressionRatio,
    ),
  };
}

/**
 * Normalize an entry path, or return null for anything that could escape
 * the archive root (absolute paths, drive letters, `..` segments, NUL).
 */
function normalizeZipPath(rawName: string): string | null {
  if (!rawName || rawName.includes("\0")) return null;
  const slashed = rawName.replace(/\\/g, "/");
  if (slashed.startsWith("/") || /^[A-Za-z]:/.test(slashed)) return null;
  const parts: string[] = [];
  for (const part of slashed.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") return null;
    parts.push(part);
  }
  return parts.length ? parts.join("/") : null;
}

function readU64AsNumber(buf: Buffer, offset: number): number {
  const value = buf.readBigUInt64LE(offset);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new MaterialParseError("ZIP archive declares an implausibly large size.");
  }
  return Number(value);
}

function parseZipArchive(
  buf: Buffer,
  limits: ZipLimits | null,
): ZipArchive {
  // Locate the End Of Central Directory record (comment up to 64KiB).
  const minEocd = 22;
  if (buf.length < minEocd) throw new MaterialParseError("File is too small to be a ZIP container.");
  const scanFloor = Math.max(0, buf.length - minEocd - 0xffff);
  let eocd = -1;
  for (let i = buf.length - minEocd; i >= scanFloor; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50 &&
        i + minEocd + buf.readUInt16LE(i + 20) === buf.length) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new MaterialParseError("ZIP central directory not found; the file is corrupt or truncated.");

  let entryCount = buf.readUInt16LE(eocd + 10);
  let centralSize = buf.readUInt32LE(eocd + 12);
  let centralOffset = buf.readUInt32LE(eocd + 16);
  const disk = buf.readUInt16LE(eocd + 4);
  const centralDisk = buf.readUInt16LE(eocd + 6);
  if (disk !== 0 || centralDisk !== 0) {
    throw new MaterialParseError("Multi-disk ZIP archives are not supported.");
  }

  // ZIP64: sentinel values mean the real numbers live in the ZIP64 EOCD.
  if (entryCount === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    const locator = eocd - 20;
    if (locator < 0 || buf.readUInt32LE(locator) !== 0x07064b50) {
      throw new MaterialParseError("ZIP64 locator missing; the file is corrupt.");
    }
    const zip64Offset = readU64AsNumber(buf, locator + 8);
    if (zip64Offset + 56 > buf.length || buf.readUInt32LE(zip64Offset) !== 0x06064b50) {
      throw new MaterialParseError("ZIP64 end record missing; the file is corrupt.");
    }
    entryCount = readU64AsNumber(buf, zip64Offset + 32);
    centralSize = readU64AsNumber(buf, zip64Offset + 40);
    centralOffset = readU64AsNumber(buf, zip64Offset + 48);
  }

  if (limits && entryCount > limits.maxEntries) {
    throw new MaterialParseError(
      `ZIP archive has ${entryCount} entries, over the ${limits.maxEntries} entry limit.`,
    );
  }
  if (centralOffset > buf.length || centralSize > buf.length - centralOffset) {
    throw new MaterialParseError("ZIP central directory points outside the file.");
  }

  const entries: ZipEntry[] = [];
  const byName = new Map<string, ZipEntry>();
  const warnings: string[] = [];
  let offset = centralOffset;
  let totalUncompressed = 0;
  let totalCompressed = 0;

  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== 0x02014b50) {
      throw new MaterialParseError("ZIP central directory is corrupt.");
    }
    const flags = buf.readUInt16LE(offset + 8);
    const method = buf.readUInt16LE(offset + 10);
    const crc = buf.readUInt32LE(offset + 16);
    let compressedSize = buf.readUInt32LE(offset + 20);
    let uncompressedSize = buf.readUInt32LE(offset + 24);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const externalAttrs = buf.readUInt32LE(offset + 38);
    let localHeaderOffset = buf.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const extraStart = nameStart + nameLength;
    const recordEnd = extraStart + extraLength + commentLength;
    if (recordEnd > buf.length) throw new MaterialParseError("ZIP central directory is truncated.");

    const rawName = buf.toString("utf8", nameStart, extraStart);

    // ZIP64 extra field carries the real values for sentinel fields,
    // in the order: uncompressed, compressed, local offset, disk.
    let extra = extraStart;
    const extraEnd = extraStart + extraLength;
    while (extra + 4 <= extraEnd) {
      const tag = buf.readUInt16LE(extra);
      const size = buf.readUInt16LE(extra + 2);
      const data = extra + 4;
      if (data + size > extraEnd) break;
      if (tag === 0x0001) {
        let cursor = data;
        if (uncompressedSize === 0xffffffff && cursor + 8 <= data + size) {
          uncompressedSize = readU64AsNumber(buf, cursor); cursor += 8;
        }
        if (compressedSize === 0xffffffff && cursor + 8 <= data + size) {
          compressedSize = readU64AsNumber(buf, cursor); cursor += 8;
        }
        if (localHeaderOffset === 0xffffffff && cursor + 8 <= data + size) {
          localHeaderOffset = readU64AsNumber(buf, cursor); cursor += 8;
        }
      }
      extra = data + size;
    }

    if (limits) {
      if (uncompressedSize > limits.maxEntryUncompressedBytes) {
        throw new MaterialParseError(
          `ZIP entry "${rawName.slice(0, 80)}" declares ${uncompressedSize} uncompressed bytes, over the ${limits.maxEntryUncompressedBytes} byte per-entry limit.`,
        );
      }
      totalUncompressed += uncompressedSize;
      totalCompressed += compressedSize;
      if (totalUncompressed > limits.maxTotalUncompressedBytes) {
        throw new MaterialParseError(
          `ZIP archive declares ${totalUncompressed} total uncompressed bytes, over the ${limits.maxTotalUncompressedBytes} byte limit.`,
        );
      }
      if (uncompressedSize >= MATERIAL_PARSE_LIMITS.compressionRatioMinBytes) {
        if (compressedSize === 0 || uncompressedSize / compressedSize > limits.maxCompressionRatio) {
          throw new MaterialParseError(
            `ZIP entry "${rawName.slice(0, 80)}" has a suspicious compression ratio and was refused.`,
          );
        }
      }
    }

    const isDirectory = rawName.endsWith("/") || rawName.endsWith("\\");
    const unixMode = externalAttrs >>> 16;
    const isSymlink = (unixMode & 0o170000) === 0o120000;
    let name = isDirectory ? null : normalizeZipPath(rawName);
    if (!isDirectory && name === null) {
      warnings.push(`Ignored ZIP entry with an unsafe path: ${rawName.slice(0, 80)}`);
    }
    if (isSymlink) {
      warnings.push(`Ignored symbolic link entry in ZIP archive: ${rawName.slice(0, 80)}`);
      name = null;
    }

    const entry: ZipEntry = {
      name, rawName, method, flags, crc,
      compressedSize, uncompressedSize, localHeaderOffset, isDirectory,
    };
    entries.push(entry);
    if (name !== null) {
      if (byName.has(name)) {
        warnings.push(`Duplicate ZIP entry ignored: ${name.slice(0, 80)}`);
      } else {
        byName.set(name, entry);
      }
    }
    offset = recordEnd;
  }

  if (limits &&
      totalUncompressed >= MATERIAL_PARSE_LIMITS.compressionRatioMinBytes &&
      totalCompressed > 0 &&
      totalUncompressed / totalCompressed > limits.maxCompressionRatio) {
    throw new MaterialParseError("ZIP archive has a suspicious overall compression ratio and was refused.");
  }

  return { entries, byName, warnings };
}

function zipEntryDataSlice(buf: Buffer, entry: ZipEntry): Buffer {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buf.length || buf.readUInt32LE(offset) !== 0x04034b50) {
    throw new MaterialParseError(`ZIP entry "${entry.rawName.slice(0, 80)}" has a corrupt local header.`);
  }
  const nameLength = buf.readUInt16LE(offset + 26);
  const extraLength = buf.readUInt16LE(offset + 28);
  const localName = buf.toString("utf8", offset + 30, offset + 30 + nameLength);
  if (normalizeZipPath(localName) !== entry.name) {
    throw new MaterialParseError(`ZIP entry "${entry.rawName.slice(0, 80)}" name mismatch between headers.`);
  }
  const dataStart = offset + 30 + nameLength + extraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataStart > buf.length || dataEnd > buf.length) {
    throw new MaterialParseError(`ZIP entry "${entry.rawName.slice(0, 80)}" data points outside the file.`);
  }
  return buf.subarray(dataStart, dataEnd);
}

function verifyZipEntry(entry: ZipEntry, data: Buffer): Buffer {
  if (data.length !== entry.uncompressedSize) {
    throw new MaterialParseError(
      `ZIP entry "${entry.rawName.slice(0, 80)}" inflated to ${data.length} bytes, not the declared ${entry.uncompressedSize}.`,
    );
  }
  if (crc32(data) !== entry.crc) {
    throw new MaterialParseError(`ZIP entry "${entry.rawName.slice(0, 80)}" failed its CRC check; the file is corrupt.`);
  }
  return data;
}

async function extractZipEntry(buf: Buffer, entry: ZipEntry): Promise<Buffer> {
  if (entry.flags & 0x1) {
    throw new MaterialParseError(`ZIP entry "${entry.rawName.slice(0, 80)}" is encrypted and cannot be read.`);
  }
  const compressed = zipEntryDataSlice(buf, entry);
  if (entry.method === 0) return verifyZipEntry(entry, Buffer.from(compressed));
  if (entry.method !== 8) {
    throw new MaterialParseError(
      `ZIP entry "${entry.rawName.slice(0, 80)}" uses unsupported compression method ${entry.method}.`,
    );
  }
  const inflated = await new Promise<Buffer>((resolve, reject) => {
    inflateRaw(
      compressed,
      // One byte past the declared size proves a lying header without
      // ever allocating beyond the per-entry guard.
      { maxOutputLength: entry.uncompressedSize + 1 },
      (error, result) => (error ? reject(error) : resolve(result)),
    );
  }).catch((error: Error) => {
    throw new MaterialParseError(
      `ZIP entry "${entry.rawName.slice(0, 80)}" could not be inflated: ${error.message}`,
    );
  });
  return verifyZipEntry(entry, inflated);
}

/** Small synchronous extraction for sniffing the EPUB mimetype entry. */
function extractZipEntrySyncCapped(buf: Buffer, entry: ZipEntry, cap: number): Buffer | null {
  try {
    if (entry.flags & 0x1 || entry.uncompressedSize > cap) return null;
    const compressed = zipEntryDataSlice(buf, entry);
    let data: Buffer;
    if (entry.method === 0) data = Buffer.from(compressed);
    else if (entry.method === 8) {
      data = inflateRawSync(compressed, { maxOutputLength: entry.uncompressedSize + 1 });
    } else return null;
    return verifyZipEntry(entry, data);
  } catch {
    return null;
  }
}

async function zipEntryText(
  buf: Buffer,
  archive: ZipArchive,
  name: string,
): Promise<string | null> {
  const entry = archive.byName.get(name);
  if (!entry) return null;
  const data = await extractZipEntry(buf, entry);
  return data.toString("utf8").replace(/^\uFEFF/, "");
}

/* ------------------------------------------------------------------ */
/* XHTML / EPUB                                                        */
/* ------------------------------------------------------------------ */

function xhtmlToText(xhtml: string): string {
  let html = xhtml.replace(/^\uFEFF/, "");
  html = html.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  html = html.replace(/<!--[\s\S]*?-->/g, " ");
  html = html.replace(/<(script|style|head|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  // Keep image alt text: it is often the only caption a chapter carries.
  html = html.replace(/<img\b([^>]*)>/gi, (_whole, attrs: string) => {
    const alt = xmlAttr(attrs, "alt")?.trim();
    return alt ? `\n${alt}\n` : " ";
  });
  html = html.replace(/<br\b[^>]*>/gi, "\n");
  html = html.replace(/<hr\b[^>]*>/gi, "\n\n");
  html = html.replace(/<\/(?:p|div|section|article|header|footer|main|aside|nav|blockquote|pre|h[1-6]|figure|figcaption|table|ul|ol|dl)\s*>/gi, "\n\n");
  html = html.replace(/<\/(?:li|tr|dt|dd)\s*>/gi, "\n");
  html = html.replace(/<\/(?:td|th)\s*>/gi, "\t");
  html = html.replace(/<[^>]+>/g, "");
  return normalizeText(decodeEntities(html));
}

/** Resolve an href against a directory inside the archive. */
function resolveArchivePath(baseDir: string, href: string): string | null {
  let decoded = href.split("#")[0].split("?")[0];
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep the raw href; a malformed escape should not sink the book.
  }
  if (!decoded) return null;
  const joined = decoded.startsWith("/")
    ? decoded.slice(1)
    : baseDir
      ? `${baseDir}/${decoded}`
      : decoded;
  const parts: string[] = [];
  for (const part of joined.replace(/\\/g, "/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null; // escapes the archive root
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.length ? parts.join("/") : null;
}

function dirOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash >= 0 ? path.slice(0, slash) : "";
}

async function parseEpub(buf: Buffer, opts?: ParseMaterialOptions): Promise<ParseResult> {
  const archive = parseZipArchive(buf, zipLimits(opts));
  const warnings = [...archive.warnings];

  if (archive.byName.has("META-INF/encryption.xml")) {
    warnings.push("This EPUB declares encrypted content (DRM); some chapters may be unreadable.");
  }

  // container.xml -> OPF package document.
  let opfPath: string | null = null;
  const container = await zipEntryText(buf, archive, "META-INF/container.xml");
  if (container) {
    const rootfile = container.match(/<(?:[\w.-]+:)?rootfile\b([^>]*)>/i);
    const fullPath = rootfile ? xmlAttr(rootfile[1], "full-path") : undefined;
    if (fullPath) opfPath = resolveArchivePath("", fullPath);
  }
  if (!opfPath || !archive.byName.has(opfPath)) {
    const fallback = [...archive.byName.keys()].find((name) =>
      name.toLowerCase().endsWith(".opf"),
    );
    if (fallback) {
      if (opfPath) warnings.push("EPUB container pointed at a missing package file; used the first .opf found instead.");
      opfPath = fallback;
    }
  }
  if (!opfPath) {
    throw new MaterialParseError("EPUB package document (.opf) not found; the file is corrupt or not a real EPUB.");
  }

  const opf = await zipEntryText(buf, archive, opfPath);
  if (opf === null) throw new MaterialParseError("EPUB package document could not be read.");
  const opfDir = dirOf(opfPath);

  const titleMatch = opf.match(/<(?:[\w.-]+:)?title\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?title\s*>/i);
  const title = cleanTitle(titleMatch ? stripXmlTags(titleMatch[1]) : undefined);

  interface ManifestItem { href: string; mediaType: string; properties: string }
  const manifest = new Map<string, ManifestItem>();
  for (const match of opf.matchAll(/<(?:[\w.-]+:)?item\b([^>]*?)\/?>/gi)) {
    const id = xmlAttr(match[1], "id");
    const href = xmlAttr(match[1], "href");
    if (!id || !href) continue;
    manifest.set(id, {
      href,
      mediaType: (xmlAttr(match[1], "media-type") ?? "").toLowerCase(),
      properties: (xmlAttr(match[1], "properties") ?? "").toLowerCase(),
    });
  }

  const spineIds: string[] = [];
  const nonLinearIds: string[] = [];
  for (const match of opf.matchAll(/<(?:[\w.-]+:)?itemref\b([^>]*?)\/?>/gi)) {
    const idref = xmlAttr(match[1], "idref");
    if (!idref) continue;
    if ((xmlAttr(match[1], "linear") ?? "").toLowerCase() === "no") nonLinearIds.push(idref);
    else spineIds.push(idref);
  }
  const orderedIds = spineIds.length ? spineIds : [...spineIds, ...nonLinearIds];

  const chapters: string[] = [];
  const readChapter = async (item: ManifestItem): Promise<void> => {
    const path = resolveArchivePath(opfDir, item.href);
    if (!path) {
      warnings.push(`Skipped EPUB chapter with an unsafe path: ${item.href.slice(0, 80)}`);
      return;
    }
    const entry = archive.byName.get(path);
    if (!entry) {
      warnings.push(`EPUB chapter listed in the spine is missing from the archive: ${path.slice(0, 80)}`);
      return;
    }
    const xhtml = (await extractZipEntry(buf, entry)).toString("utf8");
    const text = xhtmlToText(xhtml);
    if (text) chapters.push(text);
  };

  for (const id of orderedIds) {
    const item = manifest.get(id);
    if (!item) {
      warnings.push(`EPUB spine references an unknown manifest item: ${id.slice(0, 80)}`);
      continue;
    }
    if (item.properties.split(/\s+/).includes("nav")) continue; // table of contents
    if (item.mediaType && !/xhtml|html|xml/.test(item.mediaType)) continue;
    await readChapter(item);
  }

  if (chapters.length === 0) {
    // Broken spine: fall back to manifest documents, then any XHTML entry.
    warnings.push("EPUB spine produced no text; fell back to the manifest document order.");
    for (const item of manifest.values()) {
      if (/xhtml|html/.test(item.mediaType) && !item.properties.split(/\s+/).includes("nav")) {
        await readChapter(item);
      }
    }
  }
  if (chapters.length === 0) {
    const htmlEntries = [...archive.byName.keys()]
      .filter((name) => /\.x?html?$/i.test(name))
      .sort();
    for (const name of htmlEntries) {
      const entry = archive.byName.get(name);
      if (!entry) continue;
      const text = xhtmlToText((await extractZipEntry(buf, entry)).toString("utf8"));
      if (text) chapters.push(text);
    }
  }
  if (chapters.length === 0) {
    throw new MaterialParseError("No readable chapter text found in this EPUB. It may be image-only or DRM protected.");
  }

  const text = normalizeText(chapters.join("\n\n"));
  return {
    format: "epub",
    text,
    title,
    needsOcr: false,
    pageCountEstimate: estimatePages(text),
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* DOCX                                                                */
/* ------------------------------------------------------------------ */

function docxXmlToText(xml: string): string {
  const chunks: string[] = [];
  const stack: string[] = [];
  let skipDepth = 0;
  const tokenRe = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<([^>]+)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(xml)) !== null) {
    const [whole, cdata, tag, textNode] = match;
    if (cdata !== undefined) {
      if (skipDepth === 0 && stack.includes("t")) chunks.push(cdata);
      continue;
    }
    if (textNode !== undefined) {
      // Only run text (w:t / a:t) counts. Field instructions (w:instrText)
      // and deleted text (w:delText) never reach the output.
      if (skipDepth === 0 && stack.includes("t")) chunks.push(decodeEntities(textNode));
      continue;
    }
    if (tag === undefined) continue;
    if (tag.startsWith("?") || tag.startsWith("!")) continue;
    const closing = tag.startsWith("/");
    const selfClosing = /\/\s*$/.test(tag);
    const nameMatch = tag.replace(/^\//, "").match(/^([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)/);
    if (!nameMatch) continue;
    const local = nameMatch[1].split(":").pop()!.toLowerCase();
    void whole;

    if (closing) {
      const at = stack.lastIndexOf(local);
      if (at >= 0) stack.length = at;
      if (skipDepth > 0 && (local === "fallback" || local === "del")) skipDepth--;
      if (skipDepth === 0) {
        if (local === "p") chunks.push("\n\n");
        else if (local === "tr") chunks.push("\n");
        else if (local === "tc") chunks.push("\t");
      }
      continue;
    }

    if (local === "fallback" || local === "del") {
      // AlternateContent fallback duplicates the primary drawing text;
      // w:del is tracked-deleted content. Skip both subtrees.
      if (!selfClosing) {
        skipDepth++;
        stack.push(local);
      }
      continue;
    }
    if (skipDepth === 0) {
      if (local === "tab") chunks.push("\t");
      else if (local === "br" || local === "cr") chunks.push("\n");
      else if (local === "nobreakhyphen") chunks.push("-");
      else if (local === "p" && chunks.length && chunks[chunks.length - 1] !== "\n\n") {
        chunks.push("\n\n");
      }
    }
    if (!selfClosing) stack.push(local);
  }
  return normalizeText(chunks.join(""));
}

async function parseDocx(buf: Buffer, opts?: ParseMaterialOptions): Promise<ParseResult> {
  const archive = parseZipArchive(buf, zipLimits(opts));
  const warnings = [...archive.warnings];

  const documentXml = await zipEntryText(buf, archive, "word/document.xml");
  if (documentXml === null) {
    throw new MaterialParseError("DOCX main document (word/document.xml) not found; the file is corrupt or not a real DOCX.");
  }
  const text = docxXmlToText(documentXml);
  if (!text) {
    throw new MaterialParseError("No readable text found in this DOCX document.");
  }

  let title: string | undefined;
  const core = await zipEntryText(buf, archive, "docProps/core.xml").catch(() => null);
  if (core) {
    const titleMatch = core.match(/<(?:[\w.-]+:)?title\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?title\s*>/i);
    title = cleanTitle(titleMatch ? stripXmlTags(titleMatch[1]) : undefined);
  }

  return {
    format: "docx",
    text,
    title,
    needsOcr: false,
    pageCountEstimate: estimatePages(text),
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

// WinAnsiEncoding differences from Latin-1 in the 0x80-0x9F range,
// the encoding most simple (non-embedded-font) PDFs actually use.
const WIN_ANSI_HIGH: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…",
  0x86: "†", 0x87: "‡", 0x88: "ˆ", 0x89: "‰", 0x8a: "Š",
  0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’",
  0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—",
  0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›", 0x9c: "œ",
  0x9e: "ž", 0x9f: "Ÿ",
};

function decodeUtf16(bytes: Buffer, littleEndian: boolean): string {
  let out = "";
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    out += String.fromCharCode(
      littleEndian ? bytes[i] | (bytes[i + 1] << 8) : (bytes[i] << 8) | bytes[i + 1],
    );
  }
  return out;
}

/** Decode a PDF string's bytes without a ToUnicode map. */
function decodePdfStringBytes(bytes: Buffer): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return decodeUtf16(bytes.subarray(2), false);
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return decodeUtf16(bytes.subarray(2), true);
  }
  // UTF-16BE without a BOM: high bytes are almost all zero for Latin text.
  if (bytes.length >= 4 && bytes.length % 2 === 0) {
    let zeroHigh = 0;
    const pairs = bytes.length / 2;
    for (let i = 0; i < bytes.length; i += 2) if (bytes[i] === 0) zeroHigh++;
    if (zeroHigh / pairs >= 0.8) return decodeUtf16(bytes, false);
  }
  let out = "";
  for (const byte of bytes) {
    out += WIN_ANSI_HIGH[byte] ?? String.fromCharCode(byte);
  }
  return out;
}

interface CMap {
  /** Source code hex (uppercase) -> decoded unicode text. */
  map: Map<string, string>;
  codeLengths: number[];
}

function parseCMap(content: string): CMap | null {
  if (!/beginbf(?:char|range)/.test(content)) return null;
  const map = new Map<string, string>();
  const decodeDst = (hex: string): string => {
    const bytes = Buffer.from(hex.replace(/\s+/g, ""), "hex");
    // Destinations are UTF-16BE code units (possibly several).
    return bytes.length % 2 === 0 && bytes.length >= 2
      ? decodeUtf16(bytes, false)
      : decodePdfStringBytes(bytes);
  };

  for (const section of content.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const pair of section[1].matchAll(/<([0-9A-Fa-f\s]+)>\s*<([0-9A-Fa-f\s]+)>/g)) {
      map.set(pair[1].replace(/\s+/g, "").toUpperCase(), decodeDst(pair[2]));
    }
  }
  for (const section of content.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    // <lo> <hi> <dstStart>  and  <lo> <hi> [<dst1> <dst2> ...]
    const rangeRe = /<([0-9A-Fa-f\s]+)>\s*<([0-9A-Fa-f\s]+)>\s*(?:<([0-9A-Fa-f\s]+)>|\[([^\]]*)\])/g;
    for (const range of section[1].matchAll(rangeRe)) {
      const loHex = range[1].replace(/\s+/g, "").toUpperCase();
      const hiHex = range[2].replace(/\s+/g, "").toUpperCase();
      const width = loHex.length;
      const lo = parseInt(loHex, 16);
      const hi = parseInt(hiHex, 16);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo || hi - lo > 65535) continue;
      if (range[4] !== undefined) {
        const destinations = [...range[4].matchAll(/<([0-9A-Fa-f\s]+)>/g)];
        destinations.forEach((dst, i) => {
          const code = (lo + i).toString(16).toUpperCase().padStart(width, "0");
          map.set(code, decodeDst(dst[1]));
        });
      } else if (range[3] !== undefined) {
        const dstHex = range[3].replace(/\s+/g, "");
        const dstBytes = Buffer.from(dstHex, "hex");
        // Increment the last code unit across the range.
        const base = dstBytes.length >= 2
          ? dstBytes.readUInt16BE(dstBytes.length - 2)
          : dstBytes[0] ?? 0;
        const prefix = dstBytes.length > 2
          ? decodeUtf16(dstBytes.subarray(0, dstBytes.length - 2), false)
          : "";
        for (let code = lo; code <= hi; code++) {
          const key = code.toString(16).toUpperCase().padStart(width, "0");
          map.set(key, prefix + String.fromCharCode(base + (code - lo)));
        }
      }
    }
  }
  if (map.size === 0) return null;
  const codeLengths = [...new Set([...map.keys()].map((key) => key.length / 2))]
    .sort((a, b) => b - a);
  return { map, codeLengths };
}

function decodeWithCMap(bytes: Buffer, cmap: CMap): string {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    let matched = false;
    for (const length of cmap.codeLengths) {
      if (i + length > bytes.length) continue;
      const key = bytes.subarray(i, i + length).toString("hex").toUpperCase();
      const value = cmap.map.get(key);
      if (value !== undefined) {
        out += value;
        i += length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      // Unmapped code: keep printable ASCII, drop the rest rather than
      // emitting control characters into the book text.
      const byte = bytes[i];
      if (byte >= 0x20 && byte < 0x7f) out += String.fromCharCode(byte);
      i += 1;
    }
  }
  return out;
}

interface PdfObject {
  num: number;
  dict: string;
  stream?: Buffer;
}

function parsePdfObjects(buf: Buffer, latin1: string): Map<number, PdfObject> {
  const objects = new Map<number, PdfObject>();
  const objectRe = /(\d+)\s+(\d+)\s+obj\b/g;
  let match: RegExpExecArray | null;
  while ((match = objectRe.exec(latin1)) !== null) {
    const num = parseInt(match[1], 10);
    const bodyStart = match.index + match[0].length;
    const streamKeyword = latin1.indexOf("stream", bodyStart);
    const endObject = latin1.indexOf("endobj", bodyStart);
    let dictEnd = endObject >= 0 ? endObject : latin1.length;
    let stream: Buffer | undefined;
    let resumeAt = dictEnd + "endobj".length;

    if (streamKeyword >= 0 && (endObject < 0 || streamKeyword < endObject)) {
      const afterKeyword = streamKeyword + "stream".length;
      // The keyword is followed by CRLF or LF (a lone CR is tolerated).
      let dataStart = afterKeyword;
      if (latin1.startsWith("\r\n", dataStart)) dataStart += 2;
      else if (latin1[dataStart] === "\n" || latin1[dataStart] === "\r") dataStart += 1;
      const dict = latin1.slice(bodyStart, streamKeyword);
      const lengthMatch = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
      const declaredLength = lengthMatch ? parseInt(lengthMatch[1], 10) : NaN;
      let dataEnd = -1;
      if (Number.isFinite(declaredLength) &&
          dataStart + declaredLength <= buf.length &&
          latin1.slice(dataStart + declaredLength, dataStart + declaredLength + 20).includes("endstream")) {
        dataEnd = dataStart + declaredLength;
      } else {
        const endStream = latin1.indexOf("endstream", dataStart);
        if (endStream >= 0) {
          dataEnd = endStream;
          // Strip the single EOL that precedes endstream.
          if (dataEnd >= 2 && latin1[dataEnd - 2] === "\r" && latin1[dataEnd - 1] === "\n") dataEnd -= 2;
          else if (latin1[dataEnd - 1] === "\n" || latin1[dataEnd - 1] === "\r") dataEnd -= 1;
          resumeAt = endStream + "endstream".length;
        }
      }
      if (dataEnd >= dataStart) {
        stream = buf.subarray(dataStart, dataEnd);
        dictEnd = streamKeyword;
        if (resumeAt < dataEnd) resumeAt = dataEnd;
      }
    }

    // Later revisions of the same object win (incremental updates).
    objects.set(num, { num, dict: latin1.slice(bodyStart, dictEnd), stream });
    if (resumeAt > objectRe.lastIndex) objectRe.lastIndex = resumeAt;
  }
  return objects;
}

function pdfRefs(text: string): number[] {
  return [...text.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => parseInt(m[1], 10));
}

function pdfRefAfter(dict: string, key: string): number | undefined {
  const match = dict.match(new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`));
  return match ? parseInt(match[1], 10) : undefined;
}

/** Extract the balanced << ... >> dictionary following a key, if inline. */
function pdfInlineDict(dict: string, key: string): string | undefined {
  const keyMatch = new RegExp(`/${key}\\s*<<`).exec(dict);
  if (!keyMatch) return undefined;
  let i = keyMatch.index + keyMatch[0].length;
  let depth = 1;
  while (i < dict.length && depth > 0) {
    if (dict.startsWith("<<", i)) { depth++; i += 2; }
    else if (dict.startsWith(">>", i)) { depth--; i += 2; }
    else i++;
  }
  return dict.slice(keyMatch.index, i);
}

function inflateCapped(data: Buffer, cap: number): Promise<Buffer> {
  const attempt = (fn: typeof inflate) =>
    new Promise<Buffer>((resolve, reject) => {
      fn(data, { maxOutputLength: cap + 1 }, (error, result) =>
        error ? reject(error) : resolve(result),
      );
    });
  // PDF FlateDecode is zlib-wrapped; some producers emit raw deflate.
  return attempt(inflate).catch(() => attempt(inflateRaw as typeof inflate));
}

function applyPdfPredictor(data: Buffer, dict: string): Buffer {
  const predictorMatch = dict.match(/\/Predictor\s+(\d+)/);
  const predictor = predictorMatch ? parseInt(predictorMatch[1], 10) : 1;
  if (predictor <= 1) return data;
  const columns = parseInt(dict.match(/\/Columns\s+(\d+)/)?.[1] ?? "1", 10);
  const colors = parseInt(dict.match(/\/Colors\s+(\d+)/)?.[1] ?? "1", 10);
  const bits = parseInt(dict.match(/\/BitsPerComponent\s+(\d+)/)?.[1] ?? "8", 10);
  const rowSize = Math.ceil((colors * columns * bits) / 8);
  const bytesPerPixel = Math.max(1, Math.ceil((colors * bits) / 8));
  if (rowSize <= 0) return data;

  if (predictor === 2) {
    // TIFF horizontal differencing (8-bit components only).
    if (bits !== 8) return data;
    const out = Buffer.from(data);
    for (let row = 0; row + rowSize <= out.length; row += rowSize) {
      for (let i = bytesPerPixel; i < rowSize; i++) {
        out[row + i] = (out[row + i] + out[row + i - bytesPerPixel]) & 0xff;
      }
    }
    return out;
  }
  if (predictor >= 10) {
    // PNG row filters: each row is prefixed with a filter byte.
    const stride = rowSize + 1;
    const rows = Math.floor(data.length / stride);
    const out = Buffer.alloc(rows * rowSize);
    for (let row = 0; row < rows; row++) {
      const filter = data[row * stride];
      const source = data.subarray(row * stride + 1, row * stride + 1 + rowSize);
      const target = out.subarray(row * rowSize, (row + 1) * rowSize);
      const prior = row > 0 ? out.subarray((row - 1) * rowSize, row * rowSize) : null;
      for (let i = 0; i < rowSize; i++) {
        const left = i >= bytesPerPixel ? target[i - bytesPerPixel] : 0;
        const up = prior ? prior[i] : 0;
        const upLeft = prior && i >= bytesPerPixel ? prior[i - bytesPerPixel] : 0;
        let value = source[i];
        if (filter === 1) value += left;
        else if (filter === 2) value += up;
        else if (filter === 3) value += Math.floor((left + up) / 2);
        else if (filter === 4) {
          const p = left + up - upLeft;
          const pa = Math.abs(p - left);
          const pb = Math.abs(p - up);
          const pc = Math.abs(p - upLeft);
          value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        }
        target[i] = value & 0xff;
      }
    }
    return out;
  }
  return data;
}

function decodeAscii85(data: Buffer): Buffer {
  const text = data.toString("latin1").replace(/\s+/g, "").replace(/^<~/, "");
  const end = text.indexOf("~>");
  const body = end >= 0 ? text.slice(0, end) : text;
  const out: number[] = [];
  let group: number[] = [];
  const flush = (count: number) => {
    while (group.length < 5) group.push(84);
    let value = 0;
    for (const digit of group) value = value * 85 + digit;
    const bytes = [
      (value >>> 24) & 0xff, (value >>> 16) & 0xff,
      (value >>> 8) & 0xff, value & 0xff,
    ];
    out.push(...bytes.slice(0, count));
    group = [];
  };
  for (const char of body) {
    if (char === "z" && group.length === 0) { out.push(0, 0, 0, 0); continue; }
    const digit = char.charCodeAt(0) - 33;
    if (digit < 0 || digit > 84) continue;
    group.push(digit);
    if (group.length === 5) flush(4);
  }
  if (group.length > 1) flush(group.length - 1);
  return Buffer.from(out);
}

function decodeRunLength(data: Buffer): Buffer {
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const length = data[i++];
    if (length === 128) break;
    if (length < 128) {
      const count = length + 1;
      for (let j = 0; j < count && i < data.length; j++) out.push(data[i++]);
    } else {
      const count = 257 - length;
      const byte = data[i++] ?? 0;
      for (let j = 0; j < count; j++) out.push(byte);
    }
  }
  return Buffer.from(out);
}

interface PdfStreamState {
  totalDecoded: number;
  warnings: string[];
  warnedFilters: Set<string>;
}

/** Decode one PDF stream according to its /Filter chain. Null = skipped. */
async function decodePdfStream(
  object: PdfObject,
  state: PdfStreamState,
): Promise<Buffer | null> {
  if (!object.stream) return null;
  const filterMatch = object.dict.match(/\/Filter\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/);
  const filters = filterMatch
    ? [...filterMatch[1].matchAll(/\/([A-Za-z0-9]+)/g)].map((m) => m[1])
    : [];
  let data: Buffer = object.stream;
  const cap = MATERIAL_PARSE_LIMITS.maxPdfStreamBytes;
  for (const filter of filters) {
    try {
      if (filter === "FlateDecode" || filter === "Fl") {
        data = applyPdfPredictor(await inflateCapped(data, cap), object.dict);
      } else if (filter === "ASCIIHexDecode" || filter === "AHx") {
        const hex = data.toString("latin1").replace(/[^0-9A-Fa-f]/g, "");
        data = Buffer.from(hex.length % 2 ? `${hex}0` : hex, "hex");
      } else if (filter === "ASCII85Decode" || filter === "A85") {
        data = decodeAscii85(data);
      } else if (filter === "RunLengthDecode" || filter === "RL") {
        data = decodeRunLength(data);
      } else {
        if (!state.warnedFilters.has(filter)) {
          state.warnedFilters.add(filter);
          state.warnings.push(`Skipped PDF streams using unsupported filter ${filter}.`);
        }
        return null;
      }
    } catch {
      state.warnings.push("A PDF stream could not be decoded and was skipped.");
      return null;
    }
    if (data.length > cap) {
      state.warnings.push("A PDF stream exceeded the decoded size limit and was skipped.");
      return null;
    }
  }
  state.totalDecoded += data.length;
  if (state.totalDecoded > MATERIAL_PARSE_LIMITS.maxPdfTotalStreamBytes) {
    state.warnings.push("PDF decoded stream total exceeded the limit; remaining streams were skipped.");
    return null;
  }
  return data;
}

type PdfOperand =
  | { kind: "string"; bytes: Buffer }
  | { kind: "name"; value: string }
  | { kind: "number"; value: number }
  | { kind: "array"; items: PdfOperand[] }
  | { kind: "other" };

/** Parse a PDF literal string starting at the '('; returns bytes + end. */
function parsePdfLiteralString(
  source: string,
  start: number,
): { bytes: Buffer; end: number } {
  const bytes: number[] = [];
  let depth = 1;
  let i = start + 1;
  while (i < source.length && depth > 0) {
    const char = source[i];
    if (char === "\\") {
      const next = source[i + 1];
      if (next === undefined) break;
      if (next === "n") { bytes.push(0x0a); i += 2; }
      else if (next === "r") { bytes.push(0x0d); i += 2; }
      else if (next === "t") { bytes.push(0x09); i += 2; }
      else if (next === "b") { bytes.push(0x08); i += 2; }
      else if (next === "f") { bytes.push(0x0c); i += 2; }
      else if (next === "(" || next === ")" || next === "\\") {
        bytes.push(next.charCodeAt(0)); i += 2;
      } else if (next >= "0" && next <= "7") {
        let octal = next;
        let j = i + 2;
        while (octal.length < 3 && source[j] >= "0" && source[j] <= "7") {
          octal += source[j++];
        }
        bytes.push(parseInt(octal, 8) & 0xff);
        i = j;
      } else if (next === "\r" || next === "\n") {
        // Line continuation: backslash-EOL contributes nothing.
        i += 2;
        if (next === "\r" && source[i] === "\n") i++;
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
        i += 2;
      }
      continue;
    }
    if (char === "(") depth++;
    else if (char === ")") {
      depth--;
      if (depth === 0) { i++; break; }
    }
    bytes.push(char.charCodeAt(0) & 0xff);
    i++;
  }
  return { bytes: Buffer.from(bytes), end: i };
}

function parsePdfHexString(
  source: string,
  start: number,
): { bytes: Buffer; end: number } {
  const close = source.indexOf(">", start + 1);
  const end = close >= 0 ? close + 1 : source.length;
  const hex = source.slice(start + 1, close >= 0 ? close : source.length)
    .replace(/[^0-9A-Fa-f]/g, "");
  return {
    bytes: Buffer.from(hex.length % 2 ? `${hex}0` : hex, "hex"),
    end,
  };
}

/**
 * Extract shown text from one content stream. `fontCMaps` maps resource
 * names (F1, TT2, ...) to that font's ToUnicode map when known.
 */
function pdfContentToText(
  content: string,
  fontCMaps: Map<string, CMap>,
  fallbackCMap: CMap | null,
): string {
  const chunks: string[] = [];
  const operands: PdfOperand[] = [];
  let currentFont: string | undefined;
  let lastTextY: number | undefined;

  const lastChar = (): string => {
    for (let i = chunks.length - 1; i >= 0; i--) {
      if (chunks[i].length) return chunks[i][chunks[i].length - 1];
    }
    return "";
  };
  const ensureNewline = () => {
    if (chunks.length && lastChar() !== "\n") chunks.push("\n");
  };
  const ensureSpace = () => {
    const last = lastChar();
    if (last && last !== " " && last !== "\n" && last !== "\t") chunks.push(" ");
  };
  const decode = (bytes: Buffer): string => {
    const cmap = (currentFont ? fontCMaps.get(currentFont) : undefined) ?? fallbackCMap;
    return cmap ? decodeWithCMap(bytes, cmap) : decodePdfStringBytes(bytes);
  };
  const showString = (operand: PdfOperand | undefined) => {
    if (operand?.kind === "string") chunks.push(decode(operand.bytes));
  };

  const handleOperator = (operator: string) => {
    const args = operands.splice(0, operands.length);
    switch (operator) {
      case "Tj":
        showString(args[args.length - 1]);
        break;
      case "TJ": {
        const array = args[args.length - 1];
        if (array?.kind === "array") {
          for (const item of array.items) {
            if (item.kind === "string") chunks.push(decode(item.bytes));
            else if (item.kind === "number" && item.value <= -120) ensureSpace();
          }
        }
        break;
      }
      case "'":
        ensureNewline();
        showString(args[args.length - 1]);
        break;
      case '"':
        ensureNewline();
        showString(args[args.length - 1]);
        break;
      case "Tf": {
        const name = args.find((arg) => arg.kind === "name");
        if (name?.kind === "name") currentFont = name.value;
        break;
      }
      case "Td":
      case "TD": {
        const numbers = args.filter((arg) => arg.kind === "number");
        const tx = numbers[0]?.kind === "number" ? numbers[0].value : 0;
        const ty = numbers[1]?.kind === "number" ? numbers[1].value : 0;
        if (Math.abs(ty) > 0.1) ensureNewline();
        else if (tx > 2) ensureSpace();
        break;
      }
      case "Tm": {
        const numbers = args.filter((arg) => arg.kind === "number");
        const y = numbers[5]?.kind === "number" ? numbers[5].value : undefined;
        if (y !== undefined && lastTextY !== undefined && Math.abs(y - lastTextY) > 1) {
          ensureNewline();
        }
        if (y !== undefined) lastTextY = y;
        break;
      }
      case "T*":
        ensureNewline();
        break;
      case "BT":
      case "ET":
        ensureNewline();
        break;
      default:
        break;
    }
  };

  let i = 0;
  const parseArray = (): PdfOperand => {
    const items: PdfOperand[] = [];
    i++; // consume '['
    while (i < content.length) {
      const char = content[i];
      if (char === "]") { i++; break; }
      if (/\s/.test(char)) { i++; continue; }
      if (char === "%") {
        while (i < content.length && content[i] !== "\n") i++;
        continue;
      }
      if (char === "(") {
        const parsed = parsePdfLiteralString(content, i);
        items.push({ kind: "string", bytes: parsed.bytes });
        i = parsed.end;
        continue;
      }
      if (char === "<" && content[i + 1] !== "<") {
        const parsed = parsePdfHexString(content, i);
        items.push({ kind: "string", bytes: parsed.bytes });
        i = parsed.end;
        continue;
      }
      if (char === "[") { items.push(parseArray()); continue; }
      const token = readPdfToken(content, i);
      i = token.end;
      if (token.operand) items.push(token.operand);
    }
    return { kind: "array", items };
  };

  while (i < content.length) {
    const char = content[i];
    if (/\s/.test(char)) { i++; continue; }
    if (char === "%") {
      while (i < content.length && content[i] !== "\n") i++;
      continue;
    }
    if (char === "(") {
      const parsed = parsePdfLiteralString(content, i);
      operands.push({ kind: "string", bytes: parsed.bytes });
      i = parsed.end;
      continue;
    }
    if (char === "<") {
      if (content[i + 1] === "<") {
        // Inline dictionary (marked content etc): skip it balanced.
        let depth = 0;
        while (i < content.length) {
          if (content.startsWith("<<", i)) { depth++; i += 2; }
          else if (content.startsWith(">>", i)) {
            depth--; i += 2;
            if (depth === 0) break;
          } else if (content[i] === "(") {
            i = parsePdfLiteralString(content, i).end;
          } else i++;
        }
        operands.push({ kind: "other" });
      } else {
        const parsed = parsePdfHexString(content, i);
        operands.push({ kind: "string", bytes: parsed.bytes });
        i = parsed.end;
      }
      continue;
    }
    if (char === "[") {
      operands.push(parseArray());
      continue;
    }
    if (char === "'" || char === '"') {
      handleOperator(char);
      i++;
      continue;
    }
    const token = readPdfToken(content, i);
    i = token.end;
    if (token.operator) handleOperator(token.operator);
    else if (token.operand) operands.push(token.operand);
  }

  return chunks.join("");
}

function readPdfToken(
  source: string,
  start: number,
): { operand?: PdfOperand; operator?: string; end: number } {
  let i = start;
  if (source[i] === "/") {
    i++;
    let name = "";
    while (i < source.length && !/[\s<>\[\]{}/%()]/.test(source[i])) {
      if (source[i] === "#" && /^[0-9A-Fa-f]{2}$/.test(source.slice(i + 1, i + 3))) {
        name += String.fromCharCode(parseInt(source.slice(i + 1, i + 3), 16));
        i += 3;
      } else {
        name += source[i++];
      }
    }
    return { operand: { kind: "name", value: name }, end: i };
  }
  let word = "";
  while (i < source.length && !/[\s<>\[\]{}/%()'" ]/.test(source[i])) {
    word += source[i++];
  }
  if (!word) return { end: start + 1 };
  if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
    return { operand: { kind: "number", value: parseFloat(word) }, end: i };
  }
  if (word === "true" || word === "false" || word === "null") {
    return { operand: { kind: "other" }, end: i };
  }
  return { operator: word, end: i };
}

/** Resource font name -> font object number, from a resources dict. */
function pdfFontResources(
  resourcesText: string,
  objects: Map<number, PdfObject>,
): Map<string, number> {
  const fonts = new Map<string, number>();
  const collect = (text: string) => {
    for (const match of text.matchAll(/\/([^\s<>\[\]{}/%()]+)\s+(\d+)\s+\d+\s+R/g)) {
      fonts.set(match[1], parseInt(match[2], 10));
    }
  };
  const inlineFont = pdfInlineDict(resourcesText, "Font");
  if (inlineFont) collect(inlineFont);
  const fontRef = pdfRefAfter(resourcesText, "Font");
  if (fontRef !== undefined) {
    const fontDict = objects.get(fontRef);
    if (fontDict) collect(fontDict.dict);
  }
  return fonts;
}

interface PdfPage {
  object: PdfObject;
  resourcesText: string;
}

function pdfPagesInOrder(
  objects: Map<number, PdfObject>,
  latin1: string,
): PdfPage[] {
  const pages: PdfPage[] = [];
  const visited = new Set<number>();

  const resourcesOf = (object: PdfObject, inherited: string): string => {
    const inline = pdfInlineDict(object.dict, "Resources");
    if (inline) return inline;
    const ref = pdfRefAfter(object.dict, "Resources");
    if (ref !== undefined) return objects.get(ref)?.dict ?? inherited;
    return inherited;
  };

  const walk = (num: number, inheritedResources: string) => {
    if (visited.has(num)) return;
    visited.add(num);
    const object = objects.get(num);
    if (!object) return;
    const resources = resourcesOf(object, inheritedResources);
    const isPage = /\/Type\s*\/Page(?![A-Za-z])/.test(object.dict);
    const kidsMatch = object.dict.match(/\/Kids\s*\[([^\]]*)\]/);
    if (isPage || !kidsMatch) {
      if (isPage || pdfRefAfter(object.dict, "Contents") !== undefined ||
          /\/Contents\s*\[/.test(object.dict)) {
        pages.push({ object, resourcesText: resources });
      }
      return;
    }
    for (const kid of pdfRefs(kidsMatch[1])) walk(kid, resources);
  };

  let rootPages: number | undefined;
  for (const object of objects.values()) {
    if (/\/Type\s*\/Catalog(?![A-Za-z])/.test(object.dict)) {
      rootPages = pdfRefAfter(object.dict, "Pages");
      if (rootPages !== undefined) break;
    }
  }
  if (rootPages !== undefined) walk(rootPages, "");

  if (pages.length === 0) {
    // No usable page tree (often compressed object streams): take page
    // objects in file order.
    void latin1;
    for (const object of objects.values()) {
      if (/\/Type\s*\/Page(?![A-Za-z])/.test(object.dict)) {
        pages.push({ object, resourcesText: resourcesOf(object, "") });
      }
    }
  }
  return pages;
}

function pdfTitle(
  objects: Map<number, PdfObject>,
  latin1: string,
  xmpTitle: string | undefined,
): string | undefined {
  const titleFromDict = (dict: string): string | undefined => {
    const at = dict.search(/\/Title(?![A-Za-z])/);
    if (at < 0) return undefined;
    let i = at + "/Title".length;
    while (i < dict.length && /\s/.test(dict[i])) i++;
    if (dict[i] === "(") {
      return cleanTitle(decodePdfStringBytes(parsePdfLiteralString(dict, i).bytes));
    }
    if (dict[i] === "<" && dict[i + 1] !== "<") {
      return cleanTitle(decodePdfStringBytes(parsePdfHexString(dict, i).bytes));
    }
    return undefined;
  };

  // Trailer /Info reference first, then any info-like object, then XMP.
  const infoRefs = [...latin1.matchAll(/\/Info\s+(\d+)\s+\d+\s+R/g)];
  if (infoRefs.length) {
    const info = objects.get(parseInt(infoRefs[infoRefs.length - 1][1], 10));
    const title = info ? titleFromDict(info.dict) : undefined;
    if (title) return title;
  }
  for (const object of objects.values()) {
    if (/\/(?:Author|Creator|Producer|CreationDate)(?![A-Za-z])/.test(object.dict)) {
      const title = titleFromDict(object.dict);
      if (title) return title;
    }
  }
  return cleanTitle(xmpTitle);
}

async function parsePdf(buf: Buffer): Promise<ParseResult> {
  const latin1 = buf.toString("latin1");
  const warnings: string[] = [];
  if (latin1.indexOf("%PDF-") > 0) {
    warnings.push("PDF header was not at the start of the file.");
  }
  if (/\/Encrypt(?![A-Za-z])/.test(latin1)) {
    warnings.push("This PDF declares encryption; text extraction may be incomplete.");
  }

  const objects = parsePdfObjects(buf, latin1);
  const state: PdfStreamState = { totalDecoded: 0, warnings, warnedFilters: new Set() };

  // Decode ToUnicode CMaps and remember which font uses which map.
  const cmapByObject = new Map<number, CMap>();
  const allCMaps: CMap[] = [];
  let xmpTitle: string | undefined;
  for (const object of objects.values()) {
    if (!object.stream) continue;
    const isMetadata = /\/Type\s*\/Metadata(?![A-Za-z])/.test(object.dict);
    const isImage = /\/Subtype\s*\/Image(?![A-Za-z])/.test(object.dict);
    const isFontFile = /\/FontFile[0-9]?(?![A-Za-z])/.test(object.dict) ||
      /\/Subtype\s*\/(?:Type1C|CIDFontType0C)(?![A-Za-z])/.test(object.dict);
    const isObjectStream = /\/Type\s*\/(?:ObjStm|XRef)(?![A-Za-z])/.test(object.dict);
    if (isImage || isFontFile || isObjectStream) continue;
    // Only pre-decode streams that look like CMaps or XMP metadata;
    // content streams are decoded in page order below. A CMap stream
    // is referenced by a font's /ToUnicode, collected first.
    if (!isMetadata) continue;
    const decoded = await decodePdfStream(object, state);
    if (decoded) {
      const xmp = decoded.toString("utf8");
      const li = xmp.match(/<dc:title>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i) ??
        xmp.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i);
      if (li) xmpTitle = stripXmlTags(li[1]);
    }
  }
  const cmapObjectNums = new Set<number>();
  for (const object of objects.values()) {
    const ref = pdfRefAfter(object.dict, "ToUnicode");
    if (ref !== undefined) cmapObjectNums.add(ref);
  }
  for (const num of cmapObjectNums) {
    const object = objects.get(num);
    if (!object?.stream) continue;
    const decoded = await decodePdfStream(object, state);
    if (!decoded) continue;
    const cmap = parseCMap(decoded.toString("latin1"));
    if (cmap) {
      cmapByObject.set(num, cmap);
      allCMaps.push(cmap);
    }
  }
  // A lone CMap in the file almost certainly belongs to the text font,
  // even when the font dictionary itself sits in an object stream.
  const fallbackCMap = allCMaps.length === 1 ? allCMaps[0] : null;

  const fontCMapsFor = (resourcesText: string): Map<string, CMap> => {
    const result = new Map<string, CMap>();
    for (const [name, fontNum] of pdfFontResources(resourcesText, objects)) {
      const font = objects.get(fontNum);
      const cmapRef = font ? pdfRefAfter(font.dict, "ToUnicode") : undefined;
      const cmap = cmapRef !== undefined ? cmapByObject.get(cmapRef) : undefined;
      if (cmap) result.set(name, cmap);
    }
    return result;
  };

  const pages = pdfPagesInOrder(objects, latin1);
  const pageTexts: string[] = [];
  for (const page of pages) {
    const contentRefs: number[] = [];
    const single = pdfRefAfter(page.object.dict, "Contents");
    if (single !== undefined) contentRefs.push(single);
    const arrayMatch = page.object.dict.match(/\/Contents\s*\[([^\]]*)\]/);
    if (arrayMatch) contentRefs.push(...pdfRefs(arrayMatch[1]));
    const fontCMaps = fontCMapsFor(page.resourcesText);
    const parts: string[] = [];
    for (const ref of contentRefs) {
      const object = objects.get(ref);
      if (!object?.stream) continue;
      const decoded = await decodePdfStream(object, state);
      if (!decoded) continue;
      parts.push(pdfContentToText(decoded.toString("latin1"), fontCMaps, fallbackCMap));
    }
    pageTexts.push(parts.join("\n"));
  }

  let text = normalizeText(pageTexts.filter((page) => page.trim()).join("\n\n"));

  if (countWords(text) === 0) {
    // Fallback: every decodable stream that is not an image, font file,
    // metadata, object stream or CMap, in file order. This rescues PDFs
    // whose page tree lives in compressed object streams.
    const globalFontCMaps = new Map<string, CMap>();
    for (const object of objects.values()) {
      for (const [name, cmap] of fontCMapsFor(object.dict)) {
        if (!globalFontCMaps.has(name)) globalFontCMaps.set(name, cmap);
      }
    }
    const parts: string[] = [];
    for (const object of objects.values()) {
      if (!object.stream || cmapObjectNums.has(object.num)) continue;
      if (/\/Subtype\s*\/Image(?![A-Za-z])/.test(object.dict)) continue;
      if (/\/Type\s*\/(?:Metadata|ObjStm|XRef)(?![A-Za-z])/.test(object.dict)) continue;
      if (/\/FontFile[0-9]?(?![A-Za-z])/.test(object.dict)) continue;
      const decoded = await decodePdfStream(object, state);
      if (!decoded) continue;
      const content = decoded.toString("latin1");
      if (!/(?:Tj|TJ|'|")/.test(content)) continue;
      if (/beginbf(?:char|range)/.test(content)) continue;
      const extracted = pdfContentToText(content, globalFontCMaps, fallbackCMap);
      if (extracted.trim()) parts.push(extracted);
    }
    const fallbackText = normalizeText(parts.join("\n\n"));
    if (countWords(fallbackText) > 0) {
      text = fallbackText;
      warnings.push("PDF page tree was not readable; text was extracted from content streams in file order.");
    }
  }

  const rawPageCount = [...latin1.matchAll(/\/Type\s*\/Page(?![A-Za-z])/g)].length;
  let pageCount = pages.length > 0 ? pages.length : rawPageCount;
  if (pageCount === 0) {
    const counts = [...latin1.matchAll(/\/Type\s*\/Pages(?![A-Za-z])[\s\S]{0,200}?\/Count\s+(\d+)/g)]
      .map((m) => parseInt(m[1], 10));
    if (counts.length) pageCount = Math.max(...counts);
  }

  const words = countWords(text);
  const needsOcr = words < 20 || (pageCount > 0 && words / pageCount < 5);
  if (needsOcr) {
    warnings.push(
      words === 0
        ? "No extractable text found in this PDF; it looks scanned and needs text recognition (OCR)."
        : "Very little extractable text found in this PDF; it looks scanned and needs text recognition (OCR).",
    );
  }

  return {
    format: "pdf",
    text,
    title: pdfTitle(objects, latin1, xmpTitle),
    needsOcr,
    pageCountEstimate: pageCount > 0 ? pageCount : undefined,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Plain text                                                          */
/* ------------------------------------------------------------------ */

function decodeTextBytes(buf: Buffer): string | null {
  if (buf.length === 0) return null;
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(3));
    } catch {
      return null;
    }
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return decodeUtf16(buf.subarray(2), true);
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return decodeUtf16(buf.subarray(2), false);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return null;
  }
}

/** Mostly-printable check: no NULs, at most 2% other control characters. */
function looksLikeText(buf: Buffer): boolean {
  const decoded = decodeTextBytes(buf);
  if (decoded === null || decoded.length === 0) return false;
  let controls = 0;
  for (const char of decoded) {
    const code = char.codePointAt(0)!;
    if (code === 0) return false;
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d && code !== 0x0c) ||
        (code >= 0x7f && code <= 0x9f) ||
        code === 0xfffd) {
      controls++;
    }
  }
  return controls / decoded.length <= 0.02;
}

function parseText(buf: Buffer): ParseResult {
  const decoded = decodeTextBytes(buf);
  if (decoded === null) {
    throw new MaterialParseError("Text file is not valid UTF-8.");
  }
  const text = normalizeText(decoded);
  return {
    format: "text",
    text,
    needsOcr: false,
    pageCountEstimate: estimatePages(text),
    warnings: [],
  };
}

/* ------------------------------------------------------------------ */
/* Sniffing and entry point                                            */
/* ------------------------------------------------------------------ */

const BINARY_MAGICS: Array<{ bytes: number[]; offset?: number }> = [
  { bytes: [0x4d, 0x5a] }, // MZ executable / DLL
  { bytes: [0x7f, 0x45, 0x4c, 0x46] }, // ELF
  { bytes: [0xfe, 0xed, 0xfa, 0xce] }, // Mach-O 32
  { bytes: [0xfe, 0xed, 0xfa, 0xcf] }, // Mach-O 64
  { bytes: [0xce, 0xfa, 0xed, 0xfe] },
  { bytes: [0xcf, 0xfa, 0xed, 0xfe] },
  { bytes: [0xca, 0xfe, 0xba, 0xbe] }, // Java class / Mach-O fat
  { bytes: [0x89, 0x50, 0x4e, 0x47] }, // PNG
  { bytes: [0xff, 0xd8, 0xff] }, // JPEG
  { bytes: [0x47, 0x49, 0x46, 0x38] }, // GIF
  { bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF (WebP/WAV/AVI)
  { bytes: [0x1f, 0x8b] }, // gzip
  { bytes: [0xfd, 0x37, 0x7a, 0x58, 0x5a] }, // xz
  { bytes: [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c] }, // 7z
  { bytes: [0x52, 0x61, 0x72, 0x21] }, // Rar!
  { bytes: [0xd0, 0xcf, 0x11, 0xe0] }, // OLE compound (legacy .doc/.xls)
  { bytes: [0x00, 0x61, 0x73, 0x6d] }, // WebAssembly
  { bytes: [0x49, 0x44, 0x33] }, // MP3 ID3
  { bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 }, // MP4/MOV ftyp box
  { bytes: [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65] }, // SQLite
];

function hasBinaryMagic(buf: Buffer): boolean {
  // UTF-16 text starts with a BOM that overlaps some magics; let the
  // text check judge those instead.
  const isUtf16Bom = buf.length >= 2 &&
    ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff));
  if (isUtf16Bom) return false;
  return BINARY_MAGICS.some(({ bytes, offset = 0 }) =>
    bytes.every((byte, i) => buf[offset + i] === byte),
  );
}

function isZipMagic(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b &&
    ((buf[2] === 0x03 && buf[3] === 0x04) || // local file header
     (buf[2] === 0x05 && buf[3] === 0x06) || // empty archive
     (buf[2] === 0x07 && buf[3] === 0x08)); // spanned archive
}

function sniffZipFormat(buf: Buffer): MaterialFormat | null {
  let archive: ZipArchive;
  try {
    // Sniffing reads names only; size guards run in parseMaterial.
    archive = parseZipArchive(buf, null);
  } catch {
    return null;
  }
  const mimetype = archive.byName.get("mimetype");
  if (mimetype) {
    const data = extractZipEntrySyncCapped(buf, mimetype, 1024);
    if (data && data.toString("utf8").trim() === "application/epub+zip") {
      return "epub";
    }
  }
  if (archive.byName.has("META-INF/container.xml")) return "epub";
  if (archive.byName.has("word/document.xml")) return "docx";
  return null;
}

/**
 * Identify a material from its bytes. Filename and MIME type are hints
 * only and never override the content: an executable renamed to
 * `book.pdf` returns null, as do unknown binaries and ZIP archives
 * that are neither EPUB nor DOCX.
 */
export function sniffMaterialFormat(
  bytes: BytesInput,
  filename?: string,
  mime?: string,
): MaterialFormat | null {
  void filename;
  void mime;
  const buf = toBuffer(bytes);
  if (buf.length === 0) return null;
  if (hasBinaryMagic(buf)) return null;

  // PDF headers may sit after a short junk prefix per the spec.
  const headerWindow = buf.subarray(0, Math.min(buf.length, 1024)).toString("latin1");
  if (headerWindow.includes("%PDF-")) return "pdf";

  if (isZipMagic(buf)) return sniffZipFormat(buf);

  if (looksLikeText(buf)) return "text";
  return null;
}

/**
 * Parse an uploaded material into plain text with paragraph breaks.
 * Throws MaterialParseError for unsupported, corrupt or guarded-out
 * files. The caller enforces the overall upload size; container
 * guards (entries, uncompressed totals, compression ratio, traversal
 * paths) are enforced here.
 */
export async function parseMaterial(
  bytes: BytesInput,
  opts?: ParseMaterialOptions,
): Promise<ParseResult> {
  const buf = toBuffer(bytes);
  const format = sniffMaterialFormat(buf, opts?.filename, opts?.mimeType ?? opts?.mime ?? opts?.contentType);
  if (format === null) {
    throw new MaterialParseError(
      "That file type is not supported here. Upload a PDF, EPUB, DOCX or plain text file.",
    );
  }
  switch (format) {
    case "pdf":
      return parsePdf(buf);
    case "epub":
      return parseEpub(buf, opts);
    case "docx":
      return parseDocx(buf, opts);
    case "text":
      return parseText(buf);
  }
}
