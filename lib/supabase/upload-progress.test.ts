import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

import { fetchWithUploadProgress, onUploadProgress } from "./upload-progress.ts";

const SIGNED = "https://x.supabase.co/storage/v1/object/upload/sign/docs/co/con/doc-1/a%20b.pdf?token=t";

class FakeXhr {
  static last: FakeXhr;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown;
  status = 200;
  statusText = "OK";
  responseText = '{"Key":"k"}';
  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    Object.assign(this, { method, url });
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  getResponseHeader() {
    return "application/json";
  }
  send(body: unknown) {
    this.body = body;
  }
}

const realFetch = globalThis.fetch;
let fetched: unknown[][] = [];
beforeEach(() => {
  fetched = [];
  globalThis.fetch = (async (...args: unknown[]) => {
    fetched.push(args);
    return new Response("{}");
  }) as typeof fetch;
  (globalThis as Record<string, unknown>).XMLHttpRequest = FakeXhr;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete (globalThis as Record<string, unknown>).XMLHttpRequest;
});

const upload = () => ({ method: "PUT", headers: { "x-upsert": "false", authorization: "Bearer k" }, body: new FormData() });

test("a watched signed upload sends the same request and reports its bytes", async () => {
  const seen: unknown[] = [];
  const stop = onUploadProgress((...a) => seen.push(a));
  const init = upload();
  const promise = fetchWithUploadProgress(SIGNED, init);
  const xhr = FakeXhr.last;
  assert.deepEqual([xhr.method, xhr.url, xhr.body], ["PUT", SIGNED, init.body]);
  assert.deepEqual(xhr.headers, { "x-upsert": "false", authorization: "Bearer k" });
  xhr.upload.onprogress!({ lengthComputable: true, loaded: 5, total: 10 });
  assert.deepEqual(seen, [["docs/co/con/doc-1/a b.pdf", 5, 10]]);
  xhr.onload!();
  const res = await promise;
  assert.equal(res.ok, true);
  assert.deepEqual(await res.json(), { Key: "k" });
  stop();
  assert.equal(fetched.length, 0);
});

test("a refused upload comes back as the refusal, a dropped one as fetch's own error", async () => {
  const stop = onUploadProgress(() => {});
  const refused = fetchWithUploadProgress(SIGNED, upload());
  Object.assign(FakeXhr.last, { status: 403, responseText: '{"message":"no"}' });
  FakeXhr.last.onload!();
  assert.equal((await refused).status, 403);
  const dropped = fetchWithUploadProgress(SIGNED, upload());
  FakeXhr.last.onerror!();
  await assert.rejects(dropped, TypeError);
  stop();
});

test("everything else goes to fetch untouched", async () => {
  await fetchWithUploadProgress(SIGNED, upload()); // nobody watching
  const stop = onUploadProgress(() => {});
  await fetchWithUploadProgress("https://x.supabase.co/auth/v1/token", { method: "POST" });
  await fetchWithUploadProgress(SIGNED, { method: "GET" });
  stop();
  assert.equal(fetched.length, 3);
});
