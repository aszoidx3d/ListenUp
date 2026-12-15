// browser port of electron/crypto.ts (WASM signer without node:crypto / Buffer)
import { SIGNER_WASM_BASE64 } from "../../electron/signer";

interface WasmSignerExports {
  listenup_alloc: (len: number) => number;
  listenup_dealloc: (ptr: number, len: number) => void;
  listenup_get_result_ptr: () => number;
  listenup_get_result_len: () => number;
  listenup_sign_cover_url: (ptr: number, len: number) => number;
  listenup_sign_request: (
    mp: number,
    ml: number,
    pp: number,
    pl: number,
    bp: number,
    bl: number,
    ts: bigint,
    np: number,
    nl: number,
  ) => number;
  listenup_sign_monitor_request: (
    mp: number,
    ml: number,
    pp: number,
    pl: number,
    bp: number,
    bl: number,
    ts: bigint,
    np: number,
    nl: number,
  ) => number;
  listenup_sign_raw_payload: (ptr: number, len: number) => number;
  memory: WebAssembly.Memory;
}

export interface SignInput {
  method: string;
  path: string;
  body?: string | null;
  timestamp?: number;
}
export interface Signed {
  signature: string;
  timestamp: number;
  nonce: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

let serverTimeOffsetMs = 0;
let instance: Promise<WasmSignerExports> | null = null;

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// sync compile is blocked on the main thread for modules >4KB, so go async
function load(): Promise<WasmSignerExports> {
  instance ??= WebAssembly.instantiate(b64ToBytes(SIGNER_WASM_BASE64), {}).then(
    (r) => r.instance.exports as unknown as WasmSignerExports,
  );
  return instance;
}

function put(w: WasmSignerExports, bytes: Uint8Array) {
  const ptr = w.listenup_alloc(bytes.length);
  new Uint8Array(w.memory.buffer, ptr, bytes.length).set(bytes);
  return {
    ptr,
    len: bytes.length,
    free: () => w.listenup_dealloc(ptr, bytes.length),
  };
}

function result(w: WasmSignerExports): string {
  const ptr = w.listenup_get_result_ptr();
  const len = w.listenup_get_result_len();
  if (!ptr || len === 0) return "";
  return dec.decode(new Uint8Array(w.memory.buffer, ptr, len).slice());
}

function nonce(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function syncServerTime(v: string | number): number {
  const ms = typeof v === "number" ? v : Date.parse(v);
  if (!Number.isNaN(ms) && ms > 0) serverTimeOffsetMs = ms - Date.now();
  return serverTimeOffsetMs;
}
export const getServerTimeOffset = () => serverTimeOffsetMs;
const adjusted = () => Math.floor((Date.now() + serverTimeOffsetMs) / 1000);

async function signWith(
  fn: "listenup_sign_request" | "listenup_sign_monitor_request",
  input: SignInput,
): Promise<Signed> {
  const w = await load();
  const timestamp = input.timestamp ?? adjusted();
  const n = nonce();
  const m = put(w, enc.encode(input.method));
  const p = put(w, enc.encode(input.path));
  const b = put(w, enc.encode(input.body ?? ""));
  const nb = put(w, enc.encode(n));
  try {
    const code = w[fn](
      m.ptr,
      m.len,
      p.ptr,
      p.len,
      b.ptr,
      b.len,
      BigInt(timestamp),
      nb.ptr,
      nb.len,
    );
    if (code !== 0) throw new Error(`wasm ${fn} failed with code ${code}`);
    return { signature: result(w), timestamp, nonce: n };
  } finally {
    m.free();
    p.free();
    b.free();
    nb.free();
  }
}

export const signRequest = (i: SignInput) => signWith("listenup_sign_request", i);
export const signMonitorRequest = (i: SignInput) =>
  signWith("listenup_sign_monitor_request", i);

export async function signCoverUrl(payload: string): Promise<string> {
  const w = await load();
  const p = put(w, enc.encode(payload));
  try {
    const code = w.listenup_sign_cover_url(p.ptr, p.len);
    if (code !== 0)
      throw new Error(`wasm sign_cover_url failed with code ${code}`);
    return result(w);
  } finally {
    p.free();
  }
}

export async function signRawPayload(
  payload: number[] | Uint8Array,
): Promise<string> {
  const w = await load();
  const p = put(w, Uint8Array.from(payload));
  try {
    const code = w.listenup_sign_raw_payload(p.ptr, p.len);
    if (code !== 0)
      throw new Error(`wasm sign_raw_payload failed with code ${code}`);
    return result(w);
  } finally {
    p.free();
  }
}
