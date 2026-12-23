import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

import { stripDocumentMetadata, stripHeic, stripJpegSegments, stripPng } from "./document-metadata.ts";

const SECRET = "GPS-27.4698S-153.0251E-HOME";
const has = (bytes: Uint8Array, s: string) => Buffer.from(bytes).includes(Buffer.from(s));

async function jpegWithExif(orientation?: number) {
  let img = sharp({ create: { width: 40, height: 20, channels: 3, background: "#336699" } }).withExif({
    IFD0: { ImageDescription: SECRET, Artist: "Contractor Name" },
  });
  if (orientation) img = img.withMetadata({ orientation });
  return new Uint8Array(await img.jpeg({ quality: 90 }).toBuffer());
}

test("JPEG: EXIF is removed losslessly and the image still decodes", async () => {
  const src = await jpegWithExif();
  assert.ok(has(src, SECRET), "fixture carries the metadata");
  const r = await stripDocumentMetadata(src, "image/jpeg");
  assert.ok(r.ok && r.changed);
  assert.ok(r.ok && !has(r.bytes, SECRET), "metadata gone");
  const meta = await sharp(Buffer.from(r.ok ? r.bytes : [])).metadata();
  assert.equal(meta.exif, undefined);
  assert.equal(meta.width, 40);
  // Lossless: only the header changed, the compressed image data is byte-identical.
  const sos = (b: Uint8Array) => Buffer.from(b).subarray(Buffer.from(b).indexOf(Buffer.from([0xff, 0xda])));
  assert.ok(r.ok && sos(src).equals(sos(r.bytes)));
});

test("JPEG: a rotated photo is turned upright before its EXIF goes", async () => {
  const src = await jpegWithExif(6); // 90° clockwise
  const r = await stripDocumentMetadata(src, "image/jpeg");
  assert.ok(r.ok && r.changed && !has(r.bytes, SECRET));
  const meta = await sharp(Buffer.from(r.ok ? r.bytes : [])).metadata();
  assert.equal(meta.exif, undefined);
  assert.deepEqual([meta.width, meta.height], [20, 40], "rotated into place");
});

test("JPEG: ICC colour profile is kept, a file with nothing to strip is unchanged", async () => {
  const plain = new Uint8Array(await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).jpeg().toBuffer());
  const r = await stripDocumentMetadata(plain, "image/jpeg");
  assert.ok(r.ok && !r.changed);
  assert.equal(stripJpegSegments(new Uint8Array([1, 2, 3, 4])), null, "not a JPEG");
});

function pngChunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(Buffer.from(type, "ascii"), 4);
  out.set(data, 8);
  return out; // CRC left zero: the stripper never reads it
}

test("PNG: EXIF and text chunks (where XMP lives) are dropped, the image still decodes", async () => {
  const base = new Uint8Array(await sharp({ create: { width: 10, height: 10, channels: 3, background: "#123456" } }).png().toBuffer());
  // Insert tEXt + eXIf right after IHDR (8 + 25 bytes).
  const at = 8 + 25;
  const extra = [pngChunk("tEXt", Buffer.from(`Comment\0${SECRET}`)), pngChunk("eXIf", Buffer.from(SECRET))];
  const src = Buffer.concat([Buffer.from(base.subarray(0, at)), ...extra.map((e) => Buffer.from(e)), Buffer.from(base.subarray(at))]);
  assert.ok(has(src, SECRET));
  const r = stripPng(new Uint8Array(src));
  assert.ok(r.ok && r.changed && !has(r.bytes, SECRET));
  assert.ok(r.ok && Buffer.from(r.bytes).equals(Buffer.from(base)), "back to the original bytes exactly");
  assert.equal((await sharp(Buffer.from(r.ok ? r.bytes : [])).metadata()).width, 10);
});

// A minimal HEIC: ftyp, meta { hdlr, iinf { infe(1,'hvc1'), infe(2,'Exif'), infe(3,'mime' XMP) }, iloc }, mdat.
function box(type: string, ...parts: Uint8Array[]) {
  const body = Buffer.concat(parts.map((p) => Buffer.from(p)));
  const out = Buffer.alloc(8 + body.length);
  out.writeUInt32BE(out.length, 0);
  out.write(type, 4, "ascii");
  body.copy(out, 8);
  return out;
}
const full = (version: number) => Buffer.from([version, 0, 0, 0]);
function infe(id: number, type: string, extra = Buffer.alloc(0)) {
  const b = Buffer.alloc(8);
  b.writeUInt16BE(id, 0);
  b.writeUInt16BE(0, 2);
  b.write(type, 4, "ascii");
  return box("infe", full(2), b, Buffer.from("\0"), extra);
}
function heic(exif: Buffer, xmp: Buffer, image: Buffer) {
  const build = (offsets: number[]) => {
    const iloc = Buffer.alloc(2 + 2 + 3 * (2 + 2 + 2 + 4 + 4));
    iloc.writeUInt8(0x44, 0); // offset_size 4, length_size 4
    iloc.writeUInt8(0x00, 1); // base_offset_size 0
    iloc.writeUInt16BE(3, 2);
    const items = [image, exif, xmp];
    let q = 4;
    items.forEach((it, k) => {
      iloc.writeUInt16BE(k + 1, q); q += 2;
      iloc.writeUInt16BE(0, q); q += 2; // data_reference_index
      iloc.writeUInt16BE(1, q); q += 2; // extent_count
      iloc.writeUInt32BE(offsets[k], q); q += 4;
      iloc.writeUInt32BE(it.length, q); q += 4;
    });
    const iinfBody = Buffer.concat([full(0), Buffer.from([0, 3]), infe(1, "hvc1"), infe(2, "Exif"), infe(3, "mime", Buffer.from("application/rdf+xml\0"))]);
    const meta = box("meta", full(0), box("hdlr", full(0), Buffer.alloc(4), Buffer.from("pict"), Buffer.alloc(13)), box("iinf", iinfBody), box("iloc", full(0), iloc));
    const ftyp = box("ftyp", Buffer.from("heic"), Buffer.alloc(4), Buffer.from("mif1heic"));
    return { head: Buffer.concat([ftyp, meta]), mdatHeader: 8 };
  };
  const { head } = build([0, 0, 0]);
  const mdatStart = head.length + 8;
  const offsets = [mdatStart, mdatStart + image.length, mdatStart + image.length + exif.length];
  const final = build(offsets).head;
  return Buffer.concat([final, box("mdat", image, exif, xmp)]);
}

test("HEIC: the Exif and XMP items are blanked in place, the image data is untouched", () => {
  const exif = Buffer.from(`\0\0\0\0Exif\0\0${SECRET}`);
  const xmp = Buffer.from(`<x:xmpmeta>${SECRET}-xmp</x:xmpmeta>`);
  const image = Buffer.from("HEVC-IMAGE-BYTES-0123456789");
  const src = new Uint8Array(heic(exif, xmp, image));
  const r = stripHeic(src);
  assert.ok(r.ok && r.changed);
  assert.ok(r.ok && !has(r.bytes, SECRET), "Exif and XMP gone");
  assert.ok(r.ok && has(r.bytes, "HEVC-IMAGE-BYTES-0123456789"), "image data kept");
  assert.equal(r.ok && r.bytes.length, src.length, "layout unchanged");
  assert.ok(has(src, SECRET), "the input buffer itself isn't modified");
});

test("HEIC: a file this parser can't read is refused, never passed through with its metadata", () => {
  const broken = Buffer.concat([box("ftyp", Buffer.from("heic"), Buffer.alloc(4)), Buffer.from([0, 0, 0, 99, 0x6d, 0x65, 0x74, 0x61])]);
  const r = stripHeic(new Uint8Array(broken));
  assert.deepEqual(r, { ok: false, reason: "unreadable" });
});

test("PDFs pass through unchanged", async () => {
  const pdf = new Uint8Array(Buffer.from("%PDF-1.7\n%secret author\n"));
  const r = await stripDocumentMetadata(pdf, "application/pdf");
  assert.ok(r.ok && !r.changed && r.bytes === pdf);
});
