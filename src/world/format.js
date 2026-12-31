/** Goes up when the tiles change in a way older code cannot read. The branch that holds them has the number in its name. */
export const VERSION = 2;
// The file format of a finished tile: a JSON header, then arrays, all gzipped.
// Lengths are kept in steps of 1/256 m (4 mm), which a 200 m tile fits in 16 bits.
const TYPES = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array };

export function pack(meta, arrays) {
  const head = { ...meta, arrays: {} };
  let at = 0;
  for (const [k, a] of Object.entries(arrays)) {
    const type = Object.keys(TYPES).find(t => a instanceof TYPES[t]);
    at = Math.ceil(at / 4) * 4;
    head.arrays[k] = [type, at, a.length];
    at += a.byteLength;
  }
  const json = new TextEncoder().encode(JSON.stringify(head)),
    start = Math.ceil((4 + json.length) / 4) * 4,
    out = new Uint8Array(start + at);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  for (const [k, a] of Object.entries(arrays))
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), start + head.arrays[k][1]);
  return out;
}

export function unpack(buffer) {
  const n = new DataView(buffer).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))),
    start = Math.ceil((4 + n) / 4) * 4,
    a = {};
  for (const [k, [type, at, length]] of Object.entries(head.arrays))
    a[k] = new TYPES[type](buffer.slice(start + at, start + at + length * TYPES[type].BYTES_PER_ELEMENT));
  return { ...head, arrays: a };
}

/** Fetches a gzipped file and unpacks it, unless the server already did. */
export async function fetchPacked(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const buffer = await r.arrayBuffer(),
    m = new Uint8Array(buffer, 0, 2);
  if (m[0] != 0x1f || m[1] != 0x8b) return buffer;
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
