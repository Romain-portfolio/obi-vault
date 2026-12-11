import { describe, expect, it } from 'vitest';

import { decrypt, encrypt, generateNonce } from './cipher';
import { textToBytes } from './encoding';
import { type Argon2Settings, SALT_LENGTH, deriveKey, generateSalt } from './kdf';

function setup() {
    const bytes = textToBytes('Hello World !');
    const nonce = generateNonce();
    const aad = crypto.getRandomValues(new Uint8Array(16));
    const salt = generateSalt();
    const password = 'password';
    const settings: Argon2Settings = {
        parallelism: 1,
        iterations: 1,
        memorySize: 8,
    };
    return { bytes, nonce, aad, salt, password, settings };
}

describe('Derive key', () => {
    it('derives the same key from the same password and salt', async () => {
        const { bytes, nonce, aad, salt, password, settings } = setup();
        const key1 = await deriveKey(password, salt, settings);
        const key2 = await deriveKey(password, salt, settings);
        const encryptedData = await encrypt(bytes, key1, nonce, aad);
        await expect(decrypt(encryptedData, key2, nonce, aad)).resolves.toStrictEqual(bytes);
    });
    it('derives a different key from a different password', async () => {
        const { bytes, nonce, aad, salt, password, settings } = setup();
        const password2 = 'password2';
        const key1 = await deriveKey(password, salt, settings);
        const key2 = await deriveKey(password2, salt, settings);
        const encryptedData = await encrypt(bytes, key1, nonce, aad);
        await expect(decrypt(encryptedData, key2, nonce, aad)).rejects.toThrow();
    });
    it('derives a different key from a different salt', async () => {
        const { bytes, nonce, aad, salt, password, settings } = setup();
        const salt2 = generateSalt();
        const key1 = await deriveKey(password, salt, settings);
        const key2 = await deriveKey(password, salt2, settings);
        const encryptedData = await encrypt(bytes, key1, nonce, aad);
        await expect(decrypt(encryptedData, key2, nonce, aad)).rejects.toThrow();
    });
});

describe('Generate Salt', () => {
    it('generates a salt of SALT_LENGTH bytes', () => {
        const salt = generateSalt();
        expect(salt).toHaveLength(SALT_LENGTH);
    });
    it('generates a different salt on each call', () => {
        const salt1 = generateSalt();
        const salt2 = generateSalt();
        expect(salt1).not.toStrictEqual(salt2);
    });
});
