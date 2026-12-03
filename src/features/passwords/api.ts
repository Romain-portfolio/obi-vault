import { type LoginEntry, type NewLoginEntry, type LoginEntryWithPassword } from './types';
import { getVaultContent, updateVault } from '../vault/vaultSession';
import { AppError } from '../errors/errors';

function removePasswordFromEntry(entry: LoginEntryWithPassword): LoginEntry {
    const { password: _password, ...newEntry } = entry;
    return newEntry;
}

function getLoginEntryByIdOrThrow(entryId: string): LoginEntryWithPassword {
    const loginEntries = getVaultContent().loginEntries;
    const retrievedLoginEntry = loginEntries.find((loginEntry) => loginEntry.id === entryId);
    if (!retrievedLoginEntry) throw new AppError('ENTRY_NOT_FOUND');
    return retrievedLoginEntry;
}

function createNewLoginEntry(loginEntry: NewLoginEntry): LoginEntryWithPassword {
    return { ...loginEntry, id: crypto.randomUUID() };
}

export async function listLoginEntries(): Promise<LoginEntry[]> {
    const loginEntriesWithPassword = getVaultContent().loginEntries;

    return loginEntriesWithPassword.map((loginEntry) => removePasswordFromEntry(loginEntry));
}

export async function addLoginEntry(loginEntry: NewLoginEntry): Promise<void> {
    await updateVault((prev) => {
        const newLoginEntryWithPassword = createNewLoginEntry(loginEntry);
        return { ...prev, loginEntries: [newLoginEntryWithPassword, ...prev.loginEntries] };
    });
}

export async function modifyLoginEntry(
    loginEntryToModifyId: string,
    newLoginEntry: NewLoginEntry,
): Promise<void> {
    await updateVault((prev) => {
        const newLoginEntries = [...prev.loginEntries];
        const loginEntryIndex = newLoginEntries.findIndex(
            (loginEntry) => loginEntry.id === loginEntryToModifyId,
        );
        if (loginEntryIndex === -1) throw new AppError('ENTRY_NOT_FOUND');
        newLoginEntries[loginEntryIndex] = { ...newLoginEntry, id: loginEntryToModifyId };
        return { ...prev, loginEntries: newLoginEntries };
    });
}

export async function deleteLoginEntry(loginEntryId: string): Promise<void> {
    getLoginEntryByIdOrThrow(loginEntryId);
    await updateVault((prev) => {
        const newLoginEntries = prev.loginEntries.filter(
            (loginEntry) => loginEntry.id !== loginEntryId,
        );
        return { ...prev, loginEntries: newLoginEntries };
    });
}

export async function duplicateLoginEntry(loginEntryId: string): Promise<void> {
    await updateVault((prev) => {
        const newLoginEntries = [...prev.loginEntries];
        const foundIndex = newLoginEntries.findIndex(
            (loginEntry) => loginEntryId === loginEntry.id,
        );
        if (foundIndex === -1) throw new AppError('ENTRY_NOT_FOUND');
        const insertIndex = foundIndex + 1;
        const { id: _id, ...dupLoginEntryWithoutId } = newLoginEntries[foundIndex];
        const dupLoginEntry = {
            ...createNewLoginEntry(dupLoginEntryWithoutId),
            name: `${dupLoginEntryWithoutId.name} (copie)`,
        };
        newLoginEntries.splice(insertIndex, 0, dupLoginEntry);
        return { ...prev, loginEntries: newLoginEntries };
    });
}

export async function getPassword(loginEntryId: string): Promise<string> {
    const retrievedLoginEntry = getLoginEntryByIdOrThrow(loginEntryId);
    return retrievedLoginEntry.password;
}
