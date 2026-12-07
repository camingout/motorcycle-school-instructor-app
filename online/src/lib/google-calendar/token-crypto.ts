import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;
const VERSION_PREFIX = "v";

export type EncryptedGoogleToken = string;

function decodeKey(encodedKey: string, version: string): Buffer {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== KEY_LENGTH || key.toString("base64") !== encodedKey) {
    throw new Error(`Google token encryption key ${version} must be canonical base64 for exactly 32 bytes`);
  }
  return key;
}

export function getGoogleTokenEncryptionKey(version = "1"): Buffer {
  if (!/^\\d+$/.test(version)) {
    throw new Error("Unsupported Google token encryption key version");
  }
  const envName = `GOOGLE_TOKEN_ENCRYPTION_KEY_V${version}`;
  const encodedKey = process.env[envName];
  if (!encodedKey) {
    throw new Error(`${envName} is not configured`);
  }
  return decodeKey(encodedKey, version);
}

/** Encrypts a server-side Google credential or verifier with optional row-binding AAD. */
export function encryptGoogleSecret(
  plaintext: string,
  key: Buffer,
  version = "1",
  associatedData?: string,
): EncryptedGoogleToken {
  if (!plaintext) throw new Error("Google secret must not be empty");
  if (key.length !== KEY_LENGTH) throw new Error("Google token encryption key must be 32 bytes");
  if (!/^\\d+$/.test(version)) throw new Error("Unsupported Google token encryption key version");

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  if (associatedData !== undefined) cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    `${VERSION_PREFIX}${version}`,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

/** Decrypts only when both the ciphertext authentication tag and optional AAD match. */
export function decryptGoogleSecret(
  encryptedSecret: EncryptedGoogleToken,
  keyResolver: (version: string) => Buffer = (version) => getGoogleTokenEncryptionKey(version),
  associatedData?: string,
): string {
  const [versionLabel, ivEncoded, tagEncoded, ciphertextEncoded, ...extra] = encryptedSecret.split(".");
  const version = versionLabel?.startsWith(VERSION_PREFIX)
    ? versionLabel.slice(VERSION_PREFIX.length)
    : "";

  if (
    extra.length > 0 ||
    !/^\\d+$/.test(version) ||
    !ivEncoded ||
    !tagEncoded ||
    !ciphertextEncoded
  ) {
    throw new Error("Malformed encrypted Google secret");
  }

  const iv = Buffer.from(ivEncoded, "base64url");
  const tag = Buffer.from(tagEncoded, "base64url");
  const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
  if (iv.length !== IV_LENGTH || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Malformed encrypted Google secret");
  }

  const decipher = createDecipheriv(ALGORITHM, keyResolver(version), iv);
  if (associatedData !== undefined) decipher.setAAD(Buffer.from(associatedData, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

export function encryptGoogleRefreshToken(
  refreshToken: string,
  key: Buffer,
  version = "1",
): EncryptedGoogleToken {
  return encryptGoogleSecret(refreshToken, key, version);
}

export function decryptGoogleRefreshToken(
  encryptedToken: EncryptedGoogleToken,
  keyResolver: (version: string) => Buffer = (version) => getGoogleTokenEncryptionKey(version),
): string {
  return decryptGoogleSecret(encryptedToken, keyResolver);
}
