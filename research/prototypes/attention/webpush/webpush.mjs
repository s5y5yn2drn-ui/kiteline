// Web Push without a dependency: RFC 8291 (aes128gcm) + RFC 8292 (VAPID), Node crypto only.
import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from "node:crypto";

const b64 = (buffer) => Buffer.from(buffer).toString("base64url");
const raw = (text) => Buffer.from(text, "base64url");
const hkdf = (salt, key, info, length) => Buffer.from(hkdfSync("sha256", key, salt, info, length));

export function vapidKeys() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = privateKey.export({ format: "jwk" });

  return { jwk, publicKey: b64(Buffer.concat([Buffer.from([4]), raw(jwk.x), raw(jwk.y)])) };
}

export function encrypt(subscription, plaintext, { salt = randomBytes(16), senderPrivate } = {}) {
  const sender = createECDH("prime256v1");

  if (senderPrivate) {
    sender.setPrivateKey(senderPrivate);
  } else {
    sender.generateKeys();
  }

  const receiver = raw(subscription.keys.p256dh);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), receiver, sender.getPublicKey()]);
  const ikm = hkdf(raw(subscription.keys.auth), sender.computeSecret(receiver), info, 32);
  const key = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0"), 12);
  const cipher = createCipheriv("aes-128-gcm", key, nonce);
  const body = Buffer.concat([cipher.update(plaintext), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);

  size.writeUInt32BE(4096);

  return Buffer.concat([salt, size, Buffer.from([65]), sender.getPublicKey(), body]);
}

export function authorization(endpoint, { jwk, publicKey }, subject, now = Date.now()) {
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject };
  const body = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify(claims))}`;
  const key = createPrivateKey({ key: jwk, format: "jwk" });
  const signature = sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" });

  return `vapid t=${body}.${b64(signature)}, k=${publicKey}`;
}

/** 404 and 410 mean the subscription is gone and must be forgotten. */
export async function push(subscription, payload, vapid, { subject, topic, ttl = 3600, urgency = "high" }) {
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      authorization: authorization(subscription.endpoint, vapid, subject),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: String(ttl),
      urgency,
      ...(topic ? { topic } : {}),
    },
    body: encrypt(subscription, Buffer.from(JSON.stringify(payload))),
  });

  return response.status;
}
