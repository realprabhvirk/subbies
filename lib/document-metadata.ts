/**
 * Strips EXIF, XMP and similar metadata (GPS, camera, owner, timestamps)
 * from contractor document images before they're registered (audit finding
 * 6). PDFs are untouched.
 *
 * Contractor documents are certificates and licences: legibility matters
 * more than file size, so JPEG and PNG are stripped LOSSLESSLY by dropping
 * the metadata segments/chunks, not by re-encoding. The one exception is a
 * JPEG whose EXIF says it's rotated: dropping EXIF would also drop that
 * instruction and show the scan sideways, so that file is rotated and
 * re-encoded at high quality (sharp drops all metadata on output).
 *
 * HEIC can't be decoded here (sharp's bundled libheif has no HEVC decoder),
 * so its Exif and XMP items are overwritten with zeros in place. The file
 * layout is unchanged and every viewer still opens it; the metadata bytes
 * are simply gone. An HEIC this parser can't read is refused (the
 * contractor is asked for a JPG, PNG or PDF), never stored with its GPS.
 *
 * Pure apart from sharp (only for the rotated-JPEG case), so it runs under
 * plain `node --test`.
 */
import sharp from "sharp";

export type StripResult =
  | { ok: true; bytes: Uint8Array; changed: boolean }
  | { ok: false; reason: "unreadable" };

// --- JPEG -------------------------------------------------------------------------

/** APPn markers kept: APP0 (JFIF), APP2 (ICC colour profile), APP14 (Adobe colour transform). */
const KEEP_APP = new Set([0xe0, 0xe2, 0xee]);

function exifOrientation(seg: Uint8Array): number | null {
  // seg = the APP1 payload after the 2-byte length: "Exif\0\0" + TIFF.
  if (seg.length < 14 || String.fromCharCode(...seg.subarray(0, 4)) !== "Exif") return null;
  const t = seg.subarray(6);
  const le = t[0] === 0x49 && t[1] === 0x49;
  if (!le && !(t[0] === 0x4d && t[1] === 0x4d)) return null;
  const u16 = (o: number) => (o + 2 > t.length ? -1 : le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]);
  const u32 = (o: number) =>
    o + 4 > t.length ? -1 : le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24)) >>> 0 : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0;
  const ifd = u32(4);
  if (ifd < 0) return null;
  const count = u16(ifd);
  for (let i = 0; i >= 0 && i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (u16(entry) === 0x0112) {
      const v = u16(entry + 8);
      return v >= 1 && v <= 8 ? v : null;
    }
  }
  return null;
}

/** Drops every APPn segment except JFIF/ICC/Adobe, and comments. Returns null if it isn't a well-formed JPEG header. */
export function stripJpegSegments(buf: Uint8Array): { bytes: Uint8Array; orientation: number | null; removed: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const out: Uint8Array[] = [buf.subarray(0, 2)];
  let orientation: number | null = null;
  let removed = 0;
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) { i += 1; continue; } // fill byte
    // Start of scan: everything from here (entropy-coded data, EOI) is kept as is.
    if (marker === 0xda) { out.push(buf.subarray(i)); break; }
    if (marker === 0xd9) { out.push(buf.subarray(i)); break; }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    if (len < 2 || i + 2 + len > buf.length) return null;
    const segEnd = i + 2 + len;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    if ((isApp && !KEEP_APP.has(marker)) || marker === 0xfe) {
      if (marker === 0xe1 && orientation === null) orientation = exifOrientation(buf.subarray(i + 4, segEnd));
      removed += 1;
    } else {
      out.push(buf.subarray(i, segEnd));
    }
    i = segEnd;
  }
  const total = out.reduce((n, p) => n + p.length, 0);
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const p of out) { bytes.set(p, o); o += p.length; }
  return { bytes, orientation, removed };
}

export async function stripJpeg(buf: Uint8Array): Promise<StripResult> {
  const stripped = stripJpegSegments(buf);
  if (!stripped) return { ok: false, reason: "unreadable" };
  if (stripped.orientation !== null && stripped.orientation !== 1) {
    try {
      const rotated = await sharp(buf, { failOn: "error", limitInputPixels: 100_000_000 }).rotate().jpeg({ quality: 92, mozjpeg: true }).toBuffer();
      return { ok: true, bytes: new Uint8Array(rotated), changed: true };
    } catch {
      return { ok: false, reason: "unreadable" };
    }
  }
  return { ok: true, bytes: stripped.bytes, changed: stripped.removed > 0 };
}

// --- PNG --------------------------------------------------------------------------

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Text and EXIF chunks (XMP lives in iTXt), plus the modification time. */
const DROP_PNG_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

export function stripPng(buf: Uint8Array): StripResult {
  if (buf.length < 8 || PNG_SIGNATURE.some((b, k) => buf[k] !== b)) return { ok: false, reason: "unreadable" };
  const out: Uint8Array[] = [buf.subarray(0, 8)];
  let i = 8;
  let changed = false;
  while (i + 12 <= buf.length) {
    const len = ((buf[i] << 24) | (buf[i + 1] << 16) | (buf[i + 2] << 8) | buf[i + 3]) >>> 0;
    const type = String.fromCharCode(buf[i + 4], buf[i + 5], buf[i + 6], buf[i + 7]);
    const end = i + 12 + len;
    if (end > buf.length) return { ok: false, reason: "unreadable" };
    if (DROP_PNG_CHUNKS.has(type)) changed = true;
    else out.push(buf.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  if (!changed) return { ok: true, bytes: buf, changed: false };
  const total = out.reduce((n, p) => n + p.length, 0);
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const p of out) { bytes.set(p, o); o += p.length; }
  return { ok: true, bytes, changed: true };
}

// --- HEIC (ISO base media file format) ---------------------------------------------------

interface Box { type: string; start: number; payload: number; end: number }

function readBoxes(buf: Uint8Array, from: number, to: number): Box[] | null {
  const boxes: Box[] = [];
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let i = from;
  while (i + 8 <= to) {
    let size = view.getUint32(i);
    const type = String.fromCharCode(buf[i + 4], buf[i + 5], buf[i + 6], buf[i + 7]);
    let header = 8;
    if (size === 1) {
      if (i + 16 > to) return null;
      const big = view.getBigUint64(i + 8);
      if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
      size = Number(big);
      header = 16;
    } else if (size === 0) {
      size = to - i;
    }
    if (size < header || i + size > to) return null;
    boxes.push({ type, start: i, payload: i + header, end: i + size });
    i += size;
  }
  return boxes;
}

/** Item ids whose content is metadata: Exif items, and mime items carrying XMP. */
function metadataItemIds(buf: Uint8Array, iinf: Box): Set<number> | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const version = buf[iinf.payload];
  let p = iinf.payload + 4;
  p += version === 0 ? 2 : 4; // entry_count
  const entries = readBoxes(buf, p, iinf.end);
  if (!entries) return null;
  const ids = new Set<number>();
  for (const e of entries) {
    if (e.type !== "infe") continue;
    const v = buf[e.payload];
    if (v < 2) continue; // v0/v1 have no item_type; HEIC uses v2+
    let q = e.payload + 4;
    const id = v === 2 ? view.getUint16(q) : view.getUint32(q);
    q += v === 2 ? 2 : 4;
    q += 2; // item_protection_index
    const itemType = String.fromCharCode(buf[q], buf[q + 1], buf[q + 2], buf[q + 3]);
    q += 4;
    if (itemType === "Exif") ids.add(id);
    if (itemType === "mime") {
      // item_name\0 content_type\0
      let nameEnd = q;
      while (nameEnd < e.end && buf[nameEnd] !== 0) nameEnd++;
      let ctEnd = nameEnd + 1;
      while (ctEnd < e.end && buf[ctEnd] !== 0) ctEnd++;
      const contentType = String.fromCharCode(...buf.subarray(nameEnd + 1, ctEnd)).toLowerCase();
      if (contentType.includes("xml") || contentType.includes("xmp")) ids.add(id);
    }
  }
  return ids;
}

/** File byte ranges of the given items, from iloc (construction methods 0 = file, 1 = idat). */
function itemRanges(buf: Uint8Array, iloc: Box, ids: Set<number>, idat: Box | undefined): [number, number][] | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const version = buf[iloc.payload];
  let p = iloc.payload + 4;
  const offsetSize = buf[p] >> 4;
  const lengthSize = buf[p] & 0x0f;
  const baseOffsetSize = buf[p + 1] >> 4;
  const indexSize = version === 1 || version === 2 ? buf[p + 1] & 0x0f : 0;
  p += 2;
  const readN = (n: number): number | null => {
    if (p + n > iloc.end) return null;
    let v = 0;
    if (n === 0) return 0;
    if (n === 4) v = view.getUint32(p);
    else if (n === 8) { const big = view.getBigUint64(p); if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null; v = Number(big); }
    else if (n === 2) v = view.getUint16(p);
    else return null;
    p += n;
    return v;
  };
  const count = version < 2 ? readN(2) : readN(4);
  if (count === null) return null;
  const ranges: [number, number][] = [];
  for (let k = 0; k < count; k++) {
    const id = version < 2 ? readN(2) : readN(4);
    if (id === null) return null;
    let method = 0;
    if (version === 1 || version === 2) {
      const m = readN(2);
      if (m === null) return null;
      method = m & 0x0f;
    }
    if (readN(2) === null) return null; // data_reference_index
    const base = readN(baseOffsetSize);
    const extents = readN(2);
    if (base === null || extents === null) return null;
    for (let x = 0; x < extents; x++) {
      if (indexSize > 0 && readN(indexSize) === null) return null;
      const off = readN(offsetSize);
      const len = readN(lengthSize);
      if (off === null || len === null) return null;
      if (!ids.has(id)) continue;
      let start: number;
      if (method === 0) start = base + off;
      else if (method === 1 && idat) start = idat.payload + base + off;
      else return null; // item references (method 2) aren't used for metadata in practice
      const end = len === 0 ? (method === 1 && idat ? idat.end : buf.length) : start + len;
      if (start < 0 || end > buf.length || start > end) return null;
      ranges.push([start, end]);
    }
  }
  return ranges;
}

export function stripHeic(buf: Uint8Array): StripResult {
  const top = readBoxes(buf, 0, buf.length);
  if (!top || top[0]?.type !== "ftyp") return { ok: false, reason: "unreadable" };
  const meta = top.find((b) => b.type === "meta");
  if (!meta) return { ok: true, bytes: buf, changed: false };
  const children = readBoxes(buf, meta.payload + 4, meta.end); // meta is a full box
  if (!children) return { ok: false, reason: "unreadable" };
  const iinf = children.find((b) => b.type === "iinf");
  const iloc = children.find((b) => b.type === "iloc");
  if (!iinf) return { ok: true, bytes: buf, changed: false };
  const ids = metadataItemIds(buf, iinf);
  if (!ids) return { ok: false, reason: "unreadable" };
  if (ids.size === 0) return { ok: true, bytes: buf, changed: false };
  if (!iloc) return { ok: false, reason: "unreadable" };
  const ranges = itemRanges(buf, iloc, ids, children.find((b) => b.type === "idat"));
  if (!ranges) return { ok: false, reason: "unreadable" };
  const bytes = new Uint8Array(buf);
  for (const [start, end] of ranges) bytes.fill(0, start, end);
  return { ok: true, bytes, changed: ranges.length > 0 };
}

// --- entry point --------------------------------------------------------------------------

/** Strips metadata by declared type. PDFs and anything else pass through unchanged. */
export async function stripDocumentMetadata(buf: Uint8Array, mime: string | null): Promise<StripResult> {
  switch (mime) {
    case "image/jpeg":
      return stripJpeg(buf);
    case "image/png":
      return stripPng(buf);
    case "image/heic":
    case "image/heif":
      return stripHeic(buf);
    default:
      return { ok: true, bytes: buf, changed: false };
  }
}
