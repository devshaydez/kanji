import { describe, expect, it } from "vitest";
import { deflateRawSync, deflateSync } from "node:zlib";
import {
  MATERIAL_PARSE_LIMITS,
  parseMaterial,
  sniffMaterialFormat,
} from "../lib/material-parse";

/* Minimal ZIP builder (stored or raw-deflate entries) for fixtures. */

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
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipFixtureEntry {
  name: string;
  data: string | Buffer;
  method?: 0 | 8;
  declaredUncompressedSize?: number;
}

function buildZip(entries: ZipFixtureEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const method = entry.method ?? 0;
    const stored = method === 8 ? deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const declaredUncompressed = entry.declaredUncompressedSize ?? raw.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(declaredUncompressed, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, stored);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(stored.length, 20);
    central.writeUInt32LE(declaredUncompressed, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + stored.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function docxFixture(method: 0 | 8 = 0, extra: ZipFixtureEntry[] = []): Buffer {
  return buildZip([
    { name: "[Content_Types].xml", data: "<Types/>" },
    {
      name: "word/document.xml",
      method,
      data:
        `<?xml version="1.0"?><w:document xmlns:w="urn:w"><w:body>` +
        `<w:p><w:r><w:t>Hello &amp; welcome</w:t></w:r><w:r><w:tab/></w:r>` +
        `<w:r><w:t>reader</w:t></w:r></w:p>` +
        `<w:p><w:r><w:t>First line</w:t><w:br/>` +
        `<w:t>second line &#8217;quoted&#x2019;</w:t></w:r>` +
        `<w:instrText>PAGE</w:instrText>` +
        `<w:del><w:r><w:delText>deleted words</w:delText></w:r></w:del></w:p>` +
        `</w:body></w:document>`,
    },
    {
      name: "docProps/core.xml",
      data: `<cp:coreProperties xmlns:cp="urn:cp" xmlns:dc="urn:dc">` +
        `<dc:title>My &amp; Docx Title</dc:title></cp:coreProperties>`,
    },
    ...extra,
  ]);
}

function epubFixture(): Buffer {
  return buildZip([
    { name: "mimetype", data: "application/epub+zip" },
    {
      name: "META-INF/container.xml",
      data: `<?xml version="1.0"?><container><rootfiles>` +
        `<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>` +
        `</rootfiles></container>`,
    },
    {
      name: "OEBPS/content.opf",
      method: 8,
      data:
        `<?xml version="1.0"?><package><metadata xmlns:dc="urn:dc">` +
        `<dc:title>The &amp; Test Book</dc:title></metadata>` +
        `<manifest>` +
        `<item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>` +
        `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>` +
        `<item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>` +
        `</manifest>` +
        `<spine><itemref idref="nav"/><itemref idref="ch1"/><itemref idref="ch2"/></spine>` +
        `</package>`,
    },
    {
      name: "OEBPS/nav.xhtml",
      data: `<html><body><p>Contents listing</p></body></html>`,
    },
    {
      name: "OEBPS/ch1.xhtml",
      method: 8,
      data:
        `<html><head><title>Ignored head title</title>` +
        `<script>var secret = "script text";</script></head><body>` +
        `<h1>Chapter One</h1>` +
        `<p>Fish &amp; chips &lt;tag&gt; it&#8217;s fine &#x2014; really&nbsp;fine &copy; 2026</p>` +
        `</body></html>`,
    },
    {
      name: "OEBPS/ch2.xhtml",
      method: 8,
      data: `<html><body><h1>Chapter Two</h1><p>The story continues here.</p></body></html>`,
    },
  ]);
}

/* Minimal PDF builder: numbered objects, streams with real lengths. */

function pdfObject(num: number, dict: string, stream?: Buffer): Buffer {
  const head = Buffer.from(`${num} 0 obj\n${dict}\n`, "latin1");
  if (!stream) return Buffer.concat([head, Buffer.from("endobj\n", "latin1")]);
  return Buffer.concat([
    head,
    Buffer.from("stream\n", "latin1"),
    stream,
    Buffer.from("\nendstream\nendobj\n", "latin1"),
  ]);
}

function buildPdf(objects: Buffer[], infoObject?: number): Buffer {
  const trailer = infoObject
    ? `trailer\n<< /Root 1 0 R /Info ${infoObject} 0 R >>\n%%EOF\n`
    : `trailer\n<< /Root 1 0 R >>\n%%EOF\n`;
  return Buffer.concat([
    Buffer.from("%PDF-1.4\n", "latin1"),
    ...objects,
    Buffer.from(trailer, "latin1"),
  ]);
}

function textPdfFixture(): Buffer {
  const content = deflateSync(Buffer.from(
    `BT /F1 24 Tf 72 720 Td ` +
    `(The quick brown fox jumps over the lazy dog) Tj T* ` +
    `[(Pack my box with) -250 (five dozen liquor jugs today)] TJ T* ` +
    `(Sphinx of black quartz \\(judge\\) my vow \\050now\\051) Tj ` +
    `(And then the reader kept reading every single page) ' T* ` +
    `<FEFF00480065006C006C006F> Tj T* ` +
    `1 2 (Final words for the quote operator test) " ET`,
    "latin1",
  ));
  return buildPdf([
    pdfObject(1, "<< /Type /Catalog /Pages 2 0 R >>"),
    pdfObject(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    pdfObject(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
    pdfObject(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    pdfObject(5, `<< /Length ${content.length} /Filter /FlateDecode >>`, content),
    pdfObject(6, "<< /Title (My Test Book) /Author (A. Writer) >>"),
  ], 6);
}

function scannedPdfFixture(): Buffer {
  const content = deflateSync(Buffer.from("q 612 0 0 792 0 0 cm /Im1 Do Q", "latin1"));
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
  return buildPdf([
    pdfObject(1, "<< /Type /Catalog /Pages 2 0 R >>"),
    pdfObject(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    pdfObject(3, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
      "/Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>"),
    pdfObject(4, `<< /Type /XObject /Subtype /Image /Width 2 /Height 2 ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>`, image),
    pdfObject(5, `<< /Length ${content.length} /Filter /FlateDecode >>`, content),
  ]);
}

describe("sniffMaterialFormat", () => {
  it("sniffs by magic bytes, not by filename or mime", () => {
    expect(sniffMaterialFormat(textPdfFixture(), "notes.txt", "text/plain")).toBe("pdf");
    expect(sniffMaterialFormat(docxFixture(), "book.epub", "application/epub+zip")).toBe("docx");
    expect(sniffMaterialFormat(epubFixture(), "book.docx")).toBe("epub");
    expect(sniffMaterialFormat(Buffer.from("just some words\n"), "book.pdf", "application/pdf")).toBe("text");
  });

  it("returns null for executables and unknown binaries renamed as books", () => {
    const exe = Buffer.concat([Buffer.from("MZ", "latin1"), Buffer.alloc(200)]);
    expect(sniffMaterialFormat(exe, "book.pdf", "application/pdf")).toBeNull();
    expect(sniffMaterialFormat(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1]), "book.epub")).toBeNull();
    expect(sniffMaterialFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), "book.txt")).toBeNull();
    expect(sniffMaterialFormat(Buffer.alloc(0), "book.txt")).toBeNull();
    expect(sniffMaterialFormat(Buffer.from([0, 1, 2, 3, 250, 251, 252, 0, 9]), "book.txt")).toBeNull();
  });

  it("returns null for ZIP archives that are neither EPUB nor DOCX", () => {
    const zip = buildZip([{ name: "readme.txt", data: "hello" }]);
    expect(sniffMaterialFormat(zip, "book.epub")).toBeNull();
    const traversalOnly = buildZip([{ name: "../word/document.xml", data: "<w:document/>" }]);
    expect(sniffMaterialFormat(traversalOnly, "book.docx")).toBeNull();
  });
});

describe("parseMaterial text", () => {
  it("decodes UTF-8, strips the BOM and preserves paragraphs", async () => {
    const bytes = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from("First paragraph here.\r\nStill first.\r\n\r\n\r\nSecond paragraph.\r\n", "utf8"),
    ]);
    const result = await parseMaterial(bytes, { filename: "notes.txt", mimeType: "text/plain" });
    expect(result.format).toBe("text");
    expect(result.text).toBe("First paragraph here.\nStill first.\n\nSecond paragraph.");
    expect(result.needsOcr).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it("also accepts UTF-16 text with a BOM", async () => {
    const bytes = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from("Hello wide world\n\nSecond paragraph", "utf16le"),
    ]);
    expect(sniffMaterialFormat(bytes, "notes.txt")).toBe("text");
    const result = await parseMaterial(bytes);
    expect(result.text).toBe("Hello wide world\n\nSecond paragraph");
  });
});

describe("parseMaterial docx", () => {
  it("extracts paragraphs, tabs, breaks and entities from stored entries", async () => {
    const result = await parseMaterial(docxFixture(), { filename: "book.docx" });
    expect(result.format).toBe("docx");
    expect(result.title).toBe("My & Docx Title");
    expect(result.text).toBe(
      "Hello & welcome\treader\n\nFirst line\nsecond line ’quoted’",
    );
    expect(result.text).not.toContain("deleted words");
    expect(result.text).not.toContain("PAGE");
    expect(result.needsOcr).toBe(false);
  });

  it("extracts deflated entries too", async () => {
    const result = await parseMaterial(docxFixture(8));
    expect(result.text).toContain("Hello & welcome");
  });

  it("ignores path traversal entries with a warning", async () => {
    const result = await parseMaterial(
      docxFixture(0, [{ name: "../../evil.txt", data: "evil" }]),
    );
    expect(result.text).toContain("Hello & welcome");
    expect(result.warnings.some((warning) => warning.includes("unsafe path"))).toBe(true);
  });
});

describe("parseMaterial epub", () => {
  it("follows container, OPF and spine order, skipping nav and scripts", async () => {
    const result = await parseMaterial(epubFixture(), { filename: "book.epub" });
    expect(result.format).toBe("epub");
    expect(result.title).toBe("The & Test Book");
    expect(result.text.indexOf("Chapter One")).toBeLessThan(result.text.indexOf("Chapter Two"));
    expect(result.text).not.toContain("Contents listing");
    expect(result.text).not.toContain("script text");
    expect(result.text).not.toContain("Ignored head title");
    expect(result.needsOcr).toBe(false);
  });

  it("decodes named, decimal and hex entities", async () => {
    const result = await parseMaterial(epubFixture());
    expect(result.text).toContain("Fish & chips <tag> it’s fine — really fine © 2026");
  });
});

describe("parseMaterial pdf", () => {
  it("extracts FlateDecode Tj/TJ/' text, escapes, hex strings and title", async () => {
    const result = await parseMaterial(textPdfFixture(), { filename: "book.pdf" });
    expect(result.format).toBe("pdf");
    expect(result.title).toBe("My Test Book");
    expect(result.pageCountEstimate).toBe(1);
    expect(result.needsOcr).toBe(false);
    expect(result.text).toContain("The quick brown fox jumps over the lazy dog");
    expect(result.text).toContain("Pack my box with five dozen liquor jugs today");
    expect(result.text).toContain("Sphinx of black quartz (judge) my vow (now)");
    expect(result.text).toContain("And then the reader kept reading every single page");
    expect(result.text).toContain("Hello");
    expect(result.text).toContain("Final words for the quote operator test");
  });

  it("flags a scanned image-only PDF as needsOcr", async () => {
    const result = await parseMaterial(scannedPdfFixture());
    expect(result.format).toBe("pdf");
    expect(result.text).toBe("");
    expect(result.pageCountEstimate).toBe(1);
    expect(result.needsOcr).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("OCR"))).toBe(true);
  });

  it("decodes through a ToUnicode CMap (bfchar and bfrange)", async () => {
    const cmap = Buffer.from(
      `/CIDInit /ProcSet findresource begin 12 dict begin begincmap ` +
      `1 begincodespacerange <00> <FF> endcodespacerange ` +
      `3 beginbfchar <01> <0041> <02> <0062> <03> <0063> endbfchar ` +
      `1 beginbfrange <10> <12> <0078> endbfrange endcmap end end`,
      "latin1",
    );
    const content = deflateSync(Buffer.from(
      "BT /F1 24 Tf 72 720 Td <010203> Tj T* <101112> Tj ET", "latin1",
    ));
    const pdf = buildPdf([
      pdfObject(1, "<< /Type /Catalog /Pages 2 0 R >>"),
      pdfObject(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
      pdfObject(3, "<< /Type /Page /Parent 2 0 R " +
        "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
      pdfObject(4, "<< /Type /Font /Subtype /Type0 /BaseFont /Fake " +
        "/Encoding /Identity-H /ToUnicode 6 0 R >>"),
      pdfObject(5, `<< /Length ${content.length} /Filter /FlateDecode >>`, content),
      pdfObject(6, `<< /Length ${cmap.length} >>`, cmap),
    ]);
    const result = await parseMaterial(pdf);
    expect(result.text).toContain("Abc");
    expect(result.text).toContain("xyz");
  });
});

describe("parseMaterial guards", () => {
  it("rejects a zip bomb declaring a huge uncompressed entry", async () => {
    const bomb = buildZip([
      { name: "word/document.xml", data: "<w:document/>", declaredUncompressedSize: 60 * 1024 * 1024 },
    ]);
    expect(sniffMaterialFormat(bomb)).toBe("docx");
    await expect(parseMaterial(bomb)).rejects.toThrow(/per-entry limit/);
  });

  it("rejects a suspicious compression ratio under the size caps", async () => {
    const bomb = buildZip([
      { name: "word/document.xml", data: "<w:document/>", declaredUncompressedSize: 2 * 1024 * 1024 },
    ]);
    await expect(parseMaterial(bomb)).rejects.toThrow(/compression ratio/);
  });

  it("rejects archives over the entry count limit", async () => {
    await expect(parseMaterial(docxFixture(), { maxEntries: 1 })).rejects.toThrow(/entry limit/);
    expect(MATERIAL_PARSE_LIMITS.maxEntries).toBe(2000);
    expect(MATERIAL_PARSE_LIMITS.maxTotalUncompressedBytes).toBe(50 * 1024 * 1024);
    expect(MATERIAL_PARSE_LIMITS.maxEntryUncompressedBytes).toBe(20 * 1024 * 1024);
  });

  it("rejects unsupported files with a plain message", async () => {
    const exe = Buffer.concat([Buffer.from("MZ", "latin1"), Buffer.alloc(64)]);
    await expect(parseMaterial(exe, { filename: "book.pdf" })).rejects.toThrow(/not supported/);
  });
});
