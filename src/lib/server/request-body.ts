import "server-only";

export class BodyTooLargeError extends Error {}

async function limitedBytes(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new BodyTooLargeError();
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing request body.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) { await reader.cancel(); throw new BodyTooLargeError(); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function limitedFormData(request: Request, maxBytes: number) {
  const contentType = request.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) throw new Error("Expected multipart form data.");
  const bytes = await limitedBytes(request, maxBytes);
  return new Response(bytes, { headers: { "content-type": contentType } }).formData();
}

export async function limitedJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const bytes = await limitedBytes(request, maxBytes);
  return JSON.parse(new TextDecoder().decode(bytes));
}
