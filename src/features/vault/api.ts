import * as session from './vaultSession';
import { vaultFileExists } from './vaultStorage';

export async function unlockVault(password: string) {
    return session.unlockVault(password);
}

export async function lockVault() {
    session.lockVault();
}

export async function createVault(password: string) {
    return session.createVault(password);
}

export async function isVaultCreated() {
    return vaultFileExists();
}
