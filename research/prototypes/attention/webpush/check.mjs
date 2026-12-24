import { createPublicKey, verify, createECDH, hkdfSync, createDecipheriv, randomBytes } from "node:crypto";
import { authorization, encrypt, vapidKeys } from "./webpush.mjs";
const raw = (t) => Buffer.from(t, "base64url");
// RFC 8291 Appendix A
const sub = { keys: { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" } };
const got = encrypt(sub, Buffer.from("When I grow up, I want to be a watermelon"), { salt: raw("DGv6ra1nlYgDCS1FRnbzlw"), senderPrivate: raw("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw") }).toString("base64url");
const want = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN";
console.log("RFC 8291 vector", got === want ? "OK" : "MISMATCH");
const v = vapidKeys(); const a = authorization("https://push.example/x", v, "https://kiteline.invalid");
const [, t] = /t=([^,]+)/.exec(a); const [h, c, s] = t.split(".");
console.log("VAPID signature", verify("sha256", Buffer.from(h + "." + c), { key: createPublicKey({ key: { kty: "EC", crv: "P-256", x: v.jwk.x, y: v.jwk.y }, format: "jwk" }), dsaEncoding: "ieee-p1363" }, raw(s)) ? "OK" : "BAD", "header bytes", a.length);
