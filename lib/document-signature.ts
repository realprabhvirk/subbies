/**
 * What a contractor's uploaded document really is, from its first bytes.
 *
 * The browser PUTs the file straight to Storage with a Content-Type it
 * chooses, and Storage records that header as the object's mimetype. So the
 * declared type proves nothing: an HTML page or an executable sent as
 * "application/pdf" is stored and later opened by the company reviewing it.
 * submitStagedDocuments reads the head of each stored object and refuses any
 * file whose bytes aren't the kind it claims to be.
 *
 * Pure: no I/O, so it runs under plain `node --test`.
 */

/** How many leading bytes the check needs. PDF readers allow the header anywhere in the first 1 KB. */
export const SIGNATURE_HEAD_BYTES = 1024;

export type DocumentKind = "pdf" | "jpeg" | "png" | "heic";

const KIND_BY_MIME: Record<string, DocumentKind> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpeg",
  "image/png": "png",
  // HEIC and HEIF are one container family; phones label them either way.
  "image/heic": "heic",
  "image/heif": "heic",
};

const HEIF_BRANDS = /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1|heif)$/;

const ascii = (buf: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...buf.subarray(from, Math.min(to, buf.length)));

/** The document kind the bytes actually are, or null for anything else. */
export function sniffDocumentKind(head: Uint8Array): DocumentKind | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (
    head.length >= 8 &&
    head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 &&
    head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a
  ) {
    return "png";
  }
  if (head.length >= 12 && ascii(head, 4, 8) === "ftyp" && HEIF_BRANDS.test(ascii(head, 8, 12))) return "heic";
  // "%PDF-" within the first 1 KB (some scanners put a few bytes before it).
  const window = head.subarray(0, SIGNATURE_HEAD_BYTES);
  for (let i = 0; i + 5 <= window.length; i++) {
    if (
      window[i] === 0x25 && window[i + 1] === 0x50 && window[i + 2] === 0x44 &&
      window[i + 3] === 0x46 && window[i + 4] === 0x2d
    ) {
      return "pdf";
    }
  }
  return null;
}

/**
 * True when the bytes are an accepted document AND the same kind as the
 * declared mimetype (when Storage recorded one). A null head (couldn't read
 * the object) is never a match: the caller fails closed.
 */
export function signatureMatchesDeclared(head: Uint8Array | null, declaredMime: string | null): boolean {
  if (!head || head.length === 0) return false;
  const actual = sniffDocumentKind(head);
  if (!actual) return false;
  if (declaredMime === null) return true;
  return KIND_BY_MIME[declaredMime] === actual;
}
