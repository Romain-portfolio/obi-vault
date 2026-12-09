import { describe, expect, it } from 'vitest';

import { decrypt, encrypt, generateNonce } from './cipher';
import { textToBytes } from './encoding';
import { KEY_LENGTH } from './kdf';

async function generateTestKey() {
    return crypto.subtle.generateKey({ name: 'AES-GCM', length: KEY_LENGTH * 8 }, false, [
        'encrypt',
        'decrypt',
    ]);
}

function setup() {
    const bytes = textToBytes('Hello World !');
    const nonce = generateNonce();
    const aad = crypto.getRandomValues(new Uint8Array(16));
    return { bytes, nonce, aad };
}

describe('Encrypt/Decrypt vault content', () => {
    it('round-trips "Hello World !"', async () => {
        const { bytes, nonce, aad } = setup();
        const key = await generateTestKey();
        expect(await decrypt(await encrypt(bytes, key, nonce, aad), key, nonce, aad)).toStrictEqual(
            bytes,
        );
    });
    it('fails to decrypt with a different key', async () => {
        const { bytes, nonce, aad } = setup();
        const key1 = await generateTestKey();
        const key2 = await generateTestKey();

        const encryptedData = await encrypt(bytes, key1, nonce, aad);
        await expect(decrypt(encryptedData, key2, nonce, aad)).rejects.toThrow();
    });
    it('fails to decrypt with modified encrypted data', async () => {
        const { bytes, nonce, aad } = setup();
        const key = await generateTestKey();

        const encryptedData = await encrypt(bytes, key, nonce, aad);
        encryptedData[0] ^= 1;
        await expect(decrypt(encryptedData, key, nonce, aad)).rejects.toThrow();
    });
    it('fails to decrypt with modified nonce', async () => {
        const { bytes, nonce, aad } = setup();
        const key = await generateTestKey();

        const encryptedData = await encrypt(bytes, key, nonce, aad);
        nonce[0] ^= 1;
        await expect(decrypt(encryptedData, key, nonce, aad)).rejects.toThrow();
    });
    it('fails to decrypt with modified additional data', async () => {
        const { bytes, nonce, aad } = setup();
        const key = await generateTestKey();

        const encryptedData = await encrypt(bytes, key, nonce, aad);
        aad[0] ^= 1;
        await expect(decrypt(encryptedData, key, nonce, aad)).rejects.toThrow();
    });
    it('returns different ciphertexts for different nonces', async () => {
        const { bytes, nonce, aad } = setup();
        const key = await generateTestKey();
        const nonce2 = generateNonce();

        const encryptedData = await encrypt(bytes, key, nonce, aad);
        const encryptedData2 = await encrypt(bytes, key, nonce2, aad);
        expect(encryptedData).not.toStrictEqual(encryptedData2);
    });
});
