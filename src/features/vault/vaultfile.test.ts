import { describe, expect, it } from 'vitest';

import { AppError } from '../errors/errors';
import { base64ToBytes, bytesToBase64 } from './crypto/encoding';
import { deriveKey } from './crypto/kdf';
import {
    type VaultContent,
    type VaultFile,
    decryptVault,
    encryptVault,
    textToVaultFile,
} from './vaultFile';

async function setup() {
    const emptyVaultContent: VaultContent = { loginEntries: [] };
    const mockVaultFile: VaultFile = {
        version: 1,
        kdf: {
            algorithm: 'argon2id',
            settings: {
                iterations: 1,
                parallelism: 1,
                memorySize: 8,
            },
            salt: 'kkS8xylMqDu2JGJd++AaUA==',
        },
        cipher: {
            algorithm: 'AES-GCM',
            nonce: 'vQvPnByNduM0MDzA',
        },
        encryptedData: 'mef0oDWW6+ry+PMsGBu9lIVtk1n0SG1JxNIqtdSDn/uEsnw=',
    };
    const password = 'mockpassword';
    const salt = base64ToBytes(mockVaultFile.kdf.salt);
    const key = await deriveKey(password, salt, mockVaultFile.kdf.settings);

    return { emptyVaultContent, mockVaultFile, salt, key };
}

describe('Vault file decryption', () => {
    it('decrypts the reference vault', async () => {
        const { emptyVaultContent, mockVaultFile, key } = await setup();
        await expect(decryptVault(mockVaultFile, key)).resolves.toStrictEqual(emptyVaultContent);
    });
    it('round-trips vault content with entries', async () => {
        const { mockVaultFile, key, salt } = await setup();
        const vaultContent: VaultContent = {
            loginEntries: [
                { id: '11111111', name: 'test1', user: 'test1', password: 'èéêëē', note: 'test1' },
                { id: '22222222', name: 'test2', user: 'test2', password: '🔐🐕😡', note: '' },
            ],
        };
        const encryptedMockVault = await encryptVault(
            vaultContent,
            key,
            salt,
            mockVaultFile.kdf.settings,
        );
        await expect(decryptVault(encryptedMockVault, key)).resolves.toStrictEqual(vaultContent);
    });
    it('throws CORRUPTED_VAULT with a wrong vault content', async () => {
        const { mockVaultFile, salt, key } = await setup();
        const wrongVaultContent = { wrongField: 'wrongField' } as unknown as VaultContent; // intentional double cast for testing purposes
        const encryptedMockVault = await encryptVault(
            wrongVaultContent,
            key,
            salt,
            mockVaultFile.kdf.settings,
        );
        await expect(decryptVault(encryptedMockVault, key)).rejects.toThrow(
            new AppError('CORRUPTED_VAULT'),
        );
    });
    it('throws WRONG_PASSWORD with a wrong password', async () => {
        const { mockVaultFile, salt } = await setup();
        const password = 'wrongPassword';
        const key = await deriveKey(password, salt, mockVaultFile.kdf.settings);
        await expect(decryptVault(mockVaultFile, key)).rejects.toThrow(
            new AppError('WRONG_PASSWORD'),
        );
    });
    it('throws WRONG_PASSWORD with modified encrypted content', async () => {
        const { mockVaultFile, key } = await setup();
        mockVaultFile.encryptedData = 'wIvZXE7o96c+jRpufJym5jBh2bI47WjixhCPsTSCF9XxtPU=';
        await expect(decryptVault(mockVaultFile, key)).rejects.toThrow(
            new AppError('WRONG_PASSWORD'),
        );
    });
    it('throws WRONG_PASSWORD with modified kdf settings', async () => {
        const { mockVaultFile, key } = await setup();
        mockVaultFile.kdf.settings = {
            iterations: 2,
            parallelism: 2,
            memorySize: 8,
        };
        await expect(decryptVault(mockVaultFile, key)).rejects.toThrow(
            new AppError('WRONG_PASSWORD'),
        );
    });
    it('throws UNSUPPORTED_VAULT_VERSION with a wrong version', async () => {
        const { mockVaultFile, key } = await setup();
        mockVaultFile.version = 2;
        await expect(decryptVault(mockVaultFile, key)).rejects.toThrow(
            new AppError('UNSUPPORTED_VAULT_VERSION'),
        );
    });
    it('throws UNSUPPORTED_ALGORITHM with wrong kdf algorithm', async () => {
        const { key, mockVaultFile } = await setup();
        const invalidVaultFile = {
            ...mockVaultFile,
            kdf: { ...mockVaultFile.kdf, algorithm: 'SHA-256' },
        };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        const vaultFile = textToVaultFile(mockVaultFileText);
        await expect(decryptVault(vaultFile, key)).rejects.toThrow(
            new AppError('UNSUPPORTED_ALGORITHM'),
        );
    });
    it('throws UNSUPPORTED_ALGORITHM with wrong cipher algorithm', async () => {
        const { key, mockVaultFile } = await setup();
        const invalidVaultFile = {
            ...mockVaultFile,
            cipher: { ...mockVaultFile.cipher, algorithm: 'RSA-OAEP' },
        };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        const vaultFile = textToVaultFile(mockVaultFileText);
        await expect(decryptVault(vaultFile, key)).rejects.toThrow(
            new AppError('UNSUPPORTED_ALGORITHM'),
        );
    });
});
describe('Text to vault file', () => {
    it('parses text into a vault file', async () => {
        const { mockVaultFile } = await setup();
        const mockVaultFileText =
            '{"version":1,"kdf":{"algorithm":"argon2id","settings":{"parallelism":1,"iterations":1,"memorySize":8},"salt":"kkS8xylMqDu2JGJd++AaUA=="},"cipher":{"algorithm":"AES-GCM","nonce":"vQvPnByNduM0MDzA"},"encryptedData":"mef0oDWW6+ry+PMsGBu9lIVtk1n0SG1JxNIqtdSDn/uEsnw="}';
        expect(textToVaultFile(mockVaultFileText)).toStrictEqual(mockVaultFile);
    });
    it('throws CORRUPTED_VAULT with a missing field', async () => {
        const { mockVaultFile } = await setup();
        const { version: _version, ...vaultFileWithoutVersion } = mockVaultFile;
        const mockVaultFileText = JSON.stringify(vaultFileWithoutVersion);
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
    it('throws CORRUPTED_VAULT with a field of the wrong type', async () => {
        const { mockVaultFile } = await setup();
        const invalidVaultFile = { ...mockVaultFile, kdf: { ...mockVaultFile.kdf, salt: 1 } };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
    it('throws CORRUPTED_VAULT with out of bound kdf settings', async () => {
        const { mockVaultFile } = await setup();
        const invalidVaultFile = {
            ...mockVaultFile,
            kdf: {
                ...mockVaultFile.kdf,
                settings: { ...mockVaultFile.kdf.settings, iterations: -1 },
            },
        };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
    it('throws CORRUPTED_VAULT with wrong size salt', async () => {
        const { mockVaultFile } = await setup();
        const badSalt = bytesToBase64(crypto.getRandomValues(new Uint8Array(24)));
        const invalidVaultFile = { ...mockVaultFile, kdf: { ...mockVaultFile.kdf, salt: badSalt } };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
    it('throws CORRUPTED_VAULT with invalid Base64', async () => {
        const { mockVaultFile } = await setup();
        const badNonce = 'invalidBase64!!!';
        const invalidVaultFile = {
            ...mockVaultFile,
            cipher: { ...mockVaultFile.cipher, nonce: badNonce },
        };
        const mockVaultFileText = JSON.stringify(invalidVaultFile);
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
    it('throws CORRUPTED_VAULT with non JSON text', () => {
        const mockVaultFileText = 'non JSON text';
        expect(() => {
            textToVaultFile(mockVaultFileText);
        }).toThrow(new AppError('CORRUPTED_VAULT'));
    });
});
