import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '../errors/errors';
import { type VaultContent } from '../vault/vaultFile';
import { createVault, lockVault, updateVault } from '../vault/vaultSession';
import {
    addLoginEntry,
    deleteLoginEntry,
    duplicateLoginEntry,
    getPassword,
    listLoginEntries,
    modifyLoginEntry,
} from './api';

let mockVaultFileText = '';

function withoutPassword<T extends { password: string }>(entry: T): Omit<T, 'password'> {
    const { password: _password, ...loginEntryWithoutPassword } = entry;
    return loginEntryWithoutPassword;
}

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
const newLoginEntry = {
    name: 'newEntry',
    user: 'newEntry',
    password: 'newEntry',
    note: 'newEntry',
};
const vaultContent: VaultContent = {
    loginEntries: [firstLoginEntry, secondLoginEntry],
};

vi.mock(import('../vault/vaultStorage'), () => ({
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

vi.mock(import('../vault/crypto/kdf'), async (importOriginal) => {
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

describe('Passwords API', () => {
    beforeEach(async () => {
        lockVault();
        mockVaultFileText = '';
        vi.clearAllMocks();
        await createVault('password');
        await updateVault(() => structuredClone(vaultContent));
    });
    it('lists login entries', async () => {
        const firstLoginEntryWithoutPassword = withoutPassword(firstLoginEntry);
        const secondLoginEntryWithoutPassword = withoutPassword(secondLoginEntry);
        const loginEntries = [firstLoginEntryWithoutPassword, secondLoginEntryWithoutPassword];

        await expect(listLoginEntries()).resolves.toStrictEqual(loginEntries);
    });
    it('returns login entries without passwords', async () => {
        const loginEntries = await listLoginEntries();
        expect(loginEntries[0]).not.toHaveProperty('password');
        expect(loginEntries[1]).not.toHaveProperty('password');
    });
    it('adds login entry', async () => {
        const newLoginEntryWithoutPassword = withoutPassword(newLoginEntry);
        await addLoginEntry(newLoginEntry);
        const loginEntries = await listLoginEntries();
        expect(loginEntries).toHaveLength(3);
        expect(loginEntries[0]).toMatchObject(newLoginEntryWithoutPassword);
        expect(loginEntries[0].id).toBeTypeOf('string');
        expect(loginEntries[0].id.length).toBeGreaterThan(0);
        expect(loginEntries[0].id).not.toStrictEqual(loginEntries[1].id);
        expect(loginEntries[0].id).not.toStrictEqual(loginEntries[2].id);
        await expect(getPassword(loginEntries[0].id)).resolves.toStrictEqual(
            newLoginEntry.password,
        );
    });
    it('modifies login entry', async () => {
        const newLoginEntryWithoutPassword = withoutPassword(newLoginEntry);
        const secondLoginEntryWithoutPassword = withoutPassword(secondLoginEntry);
        await modifyLoginEntry(firstLoginEntry.id, newLoginEntry);
        const loginEntries = await listLoginEntries();
        expect(loginEntries[0].id).toStrictEqual(firstLoginEntry.id);
        expect(loginEntries[0]).toMatchObject(newLoginEntryWithoutPassword);
        await expect(getPassword(loginEntries[0].id)).resolves.toStrictEqual(
            newLoginEntry.password,
        );
        expect(loginEntries[1]).toMatchObject(secondLoginEntryWithoutPassword);
    });
    it('deletes login entry', async () => {
        const secondLoginEntryWithoutPassword = withoutPassword(secondLoginEntry);
        await deleteLoginEntry(firstLoginEntry.id);
        const loginEntries = await listLoginEntries();
        const deletedEntry = loginEntries.find(
            (loginEntry) => loginEntry.id === firstLoginEntry.id,
        );
        expect(loginEntries).toHaveLength(1);
        expect(loginEntries[0]).toMatchObject(secondLoginEntryWithoutPassword);
        expect(deletedEntry).toBeUndefined();
    });
    it('duplicates login entry', async () => {
        await duplicateLoginEntry(firstLoginEntry.id);
        const loginEntries = await listLoginEntries();
        const dupLoginEntryIndex = loginEntries.findIndex(
            (loginEntry) => loginEntry.name === firstLoginEntry.name + ' (copie)',
        );
        expect(dupLoginEntryIndex).toBe(1);
        expect(loginEntries).toHaveLength(3);
        expect(loginEntries[0].id).not.toBe(loginEntries[dupLoginEntryIndex].id);
        expect(loginEntries[0].note).toBe(loginEntries[dupLoginEntryIndex].note);
        expect(loginEntries[0].user).toBe(loginEntries[dupLoginEntryIndex].user);
        await expect(getPassword(loginEntries[dupLoginEntryIndex].id)).resolves.toStrictEqual(
            firstLoginEntry.password,
        );
    });
    it('gets a password', async () => {
        await expect(getPassword(firstLoginEntry.id)).resolves.toStrictEqual(
            firstLoginEntry.password,
        );
    });
    it('throws ENTRY_NOT_FOUND on modify, delete, duplicate and get password with bad id', async () => {
        const badId = 'impossibleId';
        await expect(modifyLoginEntry(badId, newLoginEntry)).rejects.toThrow(
            new AppError('ENTRY_NOT_FOUND'),
        );
        await expect(deleteLoginEntry(badId)).rejects.toThrow(new AppError('ENTRY_NOT_FOUND'));
        await expect(duplicateLoginEntry(badId)).rejects.toThrow(new AppError('ENTRY_NOT_FOUND'));
        await expect(getPassword(badId)).rejects.toThrow(new AppError('ENTRY_NOT_FOUND'));
    });
});
