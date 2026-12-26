import { test } from "node:test";
import assert from "node:assert/strict";

import { readHead } from "./read-head.ts";

/*
  Next keeps a second, unread copy of every response it fetches, and cancelling
  one copy never settles until the other is cancelled too. Awaiting that cancel
  hung contractor uploads over 1 KB, so these read a response copied that way.
*/
for (const size of [10, 1024, 900_000]) {
  test(`reads the head of a ${size} byte body that has an unread copy`, async () => {
    const res = new Response(new Uint8Array(size).fill(65), { status: 206 });
    const copy = res.clone();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const head = await Promise.race([
      readHead(res.body!, 1024),
      new Promise<null>((r) => (timer = setTimeout(() => r(null), 1000))),
    ]);
    clearTimeout(timer);
    assert.ok(head, "hung waiting for the cancel");
    assert.equal(head.length, Math.min(size, 1024));
    assert.ok(head.every((b) => b === 65));
    assert.ok(copy);
  });
}
