// Who the host of a party is, without a server vouching for them. The host's phone makes a key pair; the party code is a
// fingerprint of the public half, and everything the host says is signed with the private half, which never leaves the
// phone. A guest checks both, so someone who knows the code can join but can't play the host. (Tested in party.check.ts.)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L: easy to read out loud
const LENGTH = 6;
// A code this short could be matched by trying about a billion keys, so each try is made slow (about 0.1 s, a lifetime in all)
const WORK = 250_000;
const EC = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const text = (s: string) => new TextEncoder().encode(s);

export type HostKey = { code: string; pub: string; secret: CryptoKey };

const codeCache = new Map<string, Promise<string>>();

export function codeOf(pub: string): Promise<string> {
  let hit = codeCache.get(pub);
  if (!hit) {
    hit = (async () => {
      const base = await crypto.subtle.importKey("raw", bytes(pub), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: text("mimo-party"), iterations: WORK }, base, 64);
      let n = new DataView(bits).getBigUint64(0);
      let code = "";
      for (let i = 0; i < LENGTH; i++) {
        code += ALPHABET[Number(n % BigInt(ALPHABET.length))];
        n /= BigInt(ALPHABET.length);
      }
      return code;
    })().catch((e) => {
      codeCache.delete(pub);
      throw e;
    });
    codeCache.set(pub, hit);
  }
  return hit;
}

/** A new party's key, and the form of it that can be kept so a reload stays the same host. */
export async function newHost(): Promise<{ key: HostKey; saved: JsonWebKey }> {
  const pair = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  const pub = b64(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { key: { code: await codeOf(pub), pub, secret: pair.privateKey }, saved: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}
export async function sameHost(saved: JsonWebKey): Promise<HostKey> {
  const secret = await crypto.subtle.importKey("jwk", saved, EC, true, ["sign"]);
  const open = await crypto.subtle.importKey("jwk", { kty: saved.kty, crv: saved.crv, x: saved.x, y: saved.y }, EC, true, ["verify"]);
  const pub = b64(await crypto.subtle.exportKey("raw", open));
  return { code: await codeOf(pub), pub, secret };
}

export type Signed = { m: string; s: string };
/** n only goes up, so an old message can't be sent again to undo a newer one. */
export async function sign(key: HostKey, event: string, n: number, payload: unknown): Promise<Signed> {
  const m = JSON.stringify([key.code, event, n, payload]);
  return { m, s: b64(await crypto.subtle.sign(SIGN, key.secret, text(m))) };
}

/** Checks what claims to come from the host. Gives the payload, or null if it doesn't. */
export async function listener(code: string, pub: string) {
  const key = await crypto.subtle.importKey("raw", bytes(pub), EC, false, ["verify"]);
  const last: Record<string, number> = {};
  return async (event: string, msg: unknown): Promise<unknown> => {
    try {
      const { m, s } = msg as Signed;
      if (!(await crypto.subtle.verify(SIGN, key, bytes(s), text(m)))) return null;
      const [c, e, n, payload] = JSON.parse(m) as [string, string, number, unknown];
      if (c !== code || e !== event || !(n > (last[e] ?? 0))) return null;
      last[e] = n;
      return payload;
    } catch {
      return null; // not signed at all, or nonsense
    }
  };
}
