import test from "node:test";
import assert from "node:assert/strict";

import { sniffDocumentKind, signatureMatchesDeclared } from "./document-signature.ts";

const bytes = (...b: number[]) => new Uint8Array(b);
const text = (s: string) => new TextEncoder().encode(s);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d);
const HEIC = new Uint8Array([0, 0, 0, 0x18, ...text("ftypheic"), 0, 0, 0, 0]);
const PDF = text("%PDF-1.7\n");

test("real files are recognised by their bytes", () => {
  assert.equal(sniffDocumentKind(PDF), "pdf");
  assert.equal(sniffDocumentKind(JPEG), "jpeg");
  assert.equal(sniffDocumentKind(PNG), "png");
  assert.equal(sniffDocumentKind(HEIC), "heic");
  assert.equal(sniffDocumentKind(new Uint8Array([0, 0, 0, 0x18, ...text("ftypmif1"), 0, 0, 0, 0])), "heic");
});

test("a PDF header after a little leading junk is still a PDF; past 1 KB it isn't", () => {
  assert.equal(sniffDocumentKind(new Uint8Array([...new Uint8Array(100), ...PDF])), "pdf");
  assert.equal(sniffDocumentKind(new Uint8Array([...new Uint8Array(1100), ...PDF])), null);
});

test("HTML, SVG, scripts, executables, zips and empty files are not documents", () => {
  for (const s of ["<html><script>alert(1)</script>", "<svg onload=alert(1)>", "#!/bin/sh\nrm -rf /", "MZ\x90\x00\x03", "PK\x03\x04", ""]) {
    assert.equal(sniffDocumentKind(text(s)), null, JSON.stringify(s));
  }
  assert.equal(sniffDocumentKind(new Uint8Array([0, 0, 0, 0x18, ...text("ftypisom"), 0, 0, 0, 0])), null, "MP4 is not HEIC");
});

test("the bytes must match the declared type", () => {
  assert.equal(signatureMatchesDeclared(PDF, "application/pdf"), true);
  assert.equal(signatureMatchesDeclared(JPEG, "image/jpeg"), true);
  assert.equal(signatureMatchesDeclared(HEIC, "image/heif"), true, "HEIC and HEIF are one family");
  assert.equal(signatureMatchesDeclared(PNG, "application/pdf"), false);
  assert.equal(signatureMatchesDeclared(text("<html>"), "application/pdf"), false);
  assert.equal(signatureMatchesDeclared(PDF, null), true, "no recorded type: the bytes decide");
  assert.equal(signatureMatchesDeclared(null, "application/pdf"), false, "unreadable fails closed");
  assert.equal(signatureMatchesDeclared(new Uint8Array(), "application/pdf"), false);
});
