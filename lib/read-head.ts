/**
 * The first `bytes` of a response body. Stops reading once it has them, even
 * if the server ignored the byte range and is sending the whole file.
 */
export async function readHead(body: ReadableStream<Uint8Array>, bytes: number): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < bytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  // Not awaited: Next keeps a second copy of every response it fetches, and a
  // cancel only settles once both copies are cancelled. Waiting for it left
  // contractors' uploads stuck on the last step.
  void reader.cancel().catch(() => {});

  const head = new Uint8Array(Math.min(total, bytes));
  let offset = 0;
  for (const c of chunks) {
    const take = Math.min(c.length, head.length - offset);
    head.set(c.subarray(0, take), offset);
    offset += take;
    if (offset >= head.length) break;
  }
  return head;
}
