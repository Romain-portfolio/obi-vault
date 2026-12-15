import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '../errors/errors';
import { type VaultContent } from './vaultFile';
import { createVault, getVaultContent, lockVault, unlockVault, updateVault } from './vaultSession';
import { readVault, writeVault } from './vaultStorage';

let mockVaultFileText = '';

const firstLoginEntry = {
    id: '11111111',
    name: 'test1',
    user: 'test1',
    password: 'èéêëē',
    note: 'test1',
};
const secondLoginEntry = {
    id: '22222222',
    name: 'test2',
    user: 'test2',
    password: '🔐🐕😡',
    note: '',
};
const vaultContent: VaultContent = {
    loginEntries: [firstLoginEntry, secondLoginEntry],
};

vi.mock(import('./vaultStorage'), () => ({
    readVault: vi.fn(async () => {
        return mockVaultFileText;
    }),
    writeVault: vi.fn(async (vaultFileText: string) => {
        mockVaultFileText = vaultFileText;
    }),
    vaultFileExists: vi.fn(async () => {
        return mockVaultFileText !== '';
    }),
}));

vi.mock(import('./crypto/kdf'), async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        DEFAULT_ARGON2_SETTINGS: {
            parallelism: 1,
            iterations: 1,
            memorySize: 8,
        },
    };
});

describe('Vault session routine', () => {
    beforeEach(() => {
        lockVault();
        mockVaultFileText = '';
        vi.clearAllMocks();
    });
    it('creates a vault with no content', async () => {
        const emptyContent: VaultContent = { loginEntries: [] };
        await createVault('mockPassword');
        const content = getVaultContent();
        expect(content).toStrictEqual(emptyContent);
    });
    it('persists updated content across lock and unlock', async () => {
        const password = 'password';
        await createVault(password);
        await updateVault(() => vaultContent);
        lockVault();
        await unlockVault(password);
        expect(getVaultContent()).toStrictEqual(vaultContent);
    });
    it('applies concurrent updates in order', async () => {
        await createVault('password');

        const update1 = updateVault((prev) => ({
            ...prev,
            loginEntries: [...prev.loginEntries, firstLoginEntry],
        }));
        const update2 = updateVault((prev) => ({
            ...prev,
            loginEntries: [...prev.loginEntries, secondLoginEntry],
        }));
        await Promise.all([update1, update2]);
        expect(getVaultContent()).toStrictEqual(vaultContent);
    });
    it("throws writing error and doesn't update content when writeVault fails during updateVault", async () => {
        const emptyContent: VaultContent = { loginEntries: [] };
        await createVault('password');
        vi.mocked(writeVault).mockRejectedValueOnce(new Error('disk full'));
        await expect(updateVault(() => vaultContent)).rejects.toThrow(new Error('disk full'));
        expect(getVaultContent()).toStrictEqual(emptyContent);
        await updateVault(() => vaultContent);
        expect(getVaultContent()).toStrictEqual(vaultContent);
    });
    it('throws WRONG_PASSWORD when unlocking with wrong password', async () => {
        await createVault('mockPassword');
        lockVault();
        await expect(unlockVault('wrongpassword')).rejects.toThrow(new AppError('WRONG_PASSWORD'));
        expect(() => {
            getVaultContent();
        }).toThrow(new AppError('VAULT_LOCKED'));
    });
    it('throws WRONG_PASSWORD when unlocking with empty password', async () => {
        await createVault('mockPassword');
        lockVault();
        await expect(unlockVault('')).rejects.toThrow(new AppError('WRONG_PASSWORD'));
        expect(readVault).not.toHaveBeenCalled();
        expect(() => {
            getVaultContent();
        }).toThrow(new AppError('VAULT_LOCKED'));
    });
    it('throws VAULT_ALREADY_EXISTS on creating vault if vault already exists', async () => {
        await createVault('mockPassword');
        await expect(createVault('mockPassword')).rejects.toThrow(
            new AppError('VAULT_ALREADY_EXISTS'),
        );
    });
    it('throws VAULT_LOCKED on getVaultContent when vault is locked', () => {
        expect(() => {
            getVaultContent();
        }).toThrow(new AppError('VAULT_LOCKED'));
    });
    it('throws VAULT_LOCKED on updateVault when vault is locked', async () => {
        await expect(updateVault((prev) => prev)).rejects.toThrow(new AppError('VAULT_LOCKED'));
    });
});
