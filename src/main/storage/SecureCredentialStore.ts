import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);

export type SecretKeyName =
  | 'geminiApiKey'
  | 'moodlePassword'
  | 'moodleToken'
  | 'moodleCookie'
  | 'generalMoodleToken';

interface ElectronSafeStorage {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

function tryGetElectronSafeStorage(): ElectronSafeStorage | null {
  try {
    const electron = nodeRequire('electron') as { safeStorage?: ElectronSafeStorage };
    if (electron?.safeStorage && electron.safeStorage.isEncryptionAvailable()) {
      return electron.safeStorage;
    }
  } catch {
    // Running outside Electron (e.g., Vitest unit tests)
  }
  return null;
}

/**
 * Encrypts sensitive user credentials (Gemini API key, Moodle tokens/passwords)
 * using Electron's safeStorage (Windows DPAPI) when inside Electron, with a
 * machine-scoped AES-256-GCM fallback in pure Node test environments.
 */
export class SecureCredentialStore {
  private cache: Record<string, string> = {};

  constructor(private readonly vaultPath: string) {
    this.loadFromDisk();
  }

  private deriveFallbackKey(): Buffer {
    const seed = `${process.env.COMPUTERNAME ?? 'localhost'}:${process.env.USERNAME ?? 'student'}:ustodate-dpapi-fallback`;
    return createHash('sha256').update(seed).digest();
  }

  private encryptValue(plain: string): string {
    const safeStorage = tryGetElectronSafeStorage();
    if (safeStorage) {
      return `dpapi:${safeStorage.encryptString(plain).toString('base64')}`;
    }
    const key = this.deriveFallbackKey();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `aes:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  private decryptValue(encoded: string): string | undefined {
    try {
      if (encoded.startsWith('dpapi:')) {
        const safeStorage = tryGetElectronSafeStorage();
        if (!safeStorage) return undefined;
        const buf = Buffer.from(encoded.slice('dpapi:'.length), 'base64');
        return safeStorage.decryptString(buf);
      }
      if (encoded.startsWith('aes:')) {
        const parts = encoded.slice('aes:'.length).split(':');
        if (parts.length !== 3) return undefined;
        const [ivB64, tagB64, dataB64] = parts;
        const key = this.deriveFallbackKey();
        const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        const plain = Buffer.concat([
          decipher.update(Buffer.from(dataB64, 'base64')),
          decipher.final(),
        ]);
        return plain.toString('utf8');
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  private loadFromDisk(): void {
    if (!existsSync(this.vaultPath)) {
      this.cache = {};
      return;
    }
    try {
      const raw = readFileSync(this.vaultPath, 'utf8');
      this.cache = JSON.parse(raw) as Record<string, string>;
    } catch {
      this.cache = {};
    }
  }

  private saveToDisk(): void {
    mkdirSync(dirname(this.vaultPath), { recursive: true });
    writeFileSync(this.vaultPath, JSON.stringify(this.cache, null, 2), 'utf8');
  }

  setSecret(key: SecretKeyName, value: string | undefined): void {
    if (!value || value.trim() === '') {
      delete this.cache[key];
    } else {
      this.cache[key] = this.encryptValue(value.trim());
    }
    this.saveToDisk();
  }

  getSecret(key: SecretKeyName): string | undefined {
    const encoded = this.cache[key];
    if (!encoded) return undefined;
    return this.decryptValue(encoded);
  }

  hasSecret(key: SecretKeyName): boolean {
    const val = this.getSecret(key);
    return Boolean(val && val.length > 0);
  }

  deleteSecrets(keys: SecretKeyName[]): void {
    let changed = false;
    for (const k of keys) {
      if (k in this.cache) {
        delete this.cache[k];
        changed = true;
      }
    }
    if (changed) {
      this.saveToDisk();
    }
  }
}
