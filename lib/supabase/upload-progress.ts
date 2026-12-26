/**
 * Upload progress for files sent with a signed upload URL.
 *
 * supabase-js uploads with fetch, which can't report how much has been sent.
 * The browser client is given `fetchWithUploadProgress` instead of plain
 * fetch: for a signed upload that someone is listening to, it sends the very
 * same request (method, URL, headers, body, all built by the library) with
 * XMLHttpRequest, which can. Every other request goes to fetch untouched.
 */
type Listener = (path: string, loaded: number, total: number) => void;

const listeners = new Set<Listener>();

/** Called with the storage path and bytes sent so far. Returns the unsubscribe. */
export function onUploadProgress(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const SIGNED_UPLOAD = "/object/upload/sign/";

export const fetchWithUploadProgress: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : null;
  if (
    !listeners.size ||
    !url?.includes(SIGNED_UPLOAD) ||
    init?.method !== "PUT" ||
    !(init.body instanceof FormData) ||
    init.signal ||
    typeof XMLHttpRequest === "undefined"
  ) {
    return fetch(input, init);
  }
  const body = init.body;
  const path = decodeURIComponent(new URL(url).pathname.split(SIGNED_UPLOAD)[1] ?? "");
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    new Headers(init.headers).forEach((value, name) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) listeners.forEach((l) => l(path, e.loaded, e.total));
    };
    xhr.onload = () =>
      resolve(
        new Response(xhr.responseText, {
          status: xhr.status,
          statusText: xhr.statusText,
          headers: { "content-type": xhr.getResponseHeader("content-type") ?? "application/json" },
        }),
      );
    // What fetch itself throws, so the library's error handling is unchanged.
    xhr.onerror = xhr.onabort = xhr.ontimeout = () => reject(new TypeError("Failed to fetch"));
    xhr.send(body);
  });
};
