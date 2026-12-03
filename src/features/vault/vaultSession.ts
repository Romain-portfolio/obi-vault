import { AppError } from '../errors/errors';
import { base64ToBytes } from './crypto/encoding';
import {
    type Argon2Settings,
    DEFAULT_ARGON2_SETTINGS,
    deriveKey,
    generateSalt,
} from './crypto/kdf';
import {
    type VaultContent,
    decryptVault,
    encryptVault,
    textToVaultFile,
    vaultFileToText,
} from './vaultFile';
import { readVault, vaultFileExists, writeVault } from './vaultStorage';

let key: CryptoKey | null = null;
let content: VaultContent | null = null;
let salt: Uint8Array<ArrayBuffer> | null = null;
let kdfSettings: Argon2Settings | null = null;
let queue: Promise<void> = Promise.resolve();

export async function createVault(password: string) {
    if (await vaultFileExists()) throw new AppError('VAULT_ALREADY_EXISTS');
    const emptyContent: VaultContent = { loginEntries: [] };
    const newSalt = generateSalt();
    const newKey = await deriveKey(password, newSalt, DEFAULT_ARGON2_SETTINGS);
    const firstVaultFile = await encryptVault(
        emptyContent,
        newKey,
        newSalt,
        DEFAULT_ARGON2_SETTINGS,
    );
    const firstVaultFileText = vaultFileToText(firstVaultFile);
    await writeVault(firstVaultFileText);
    key = newKey;
    content = emptyContent;
    salt = newSalt;
    kdfSettings = DEFAULT_ARGON2_SETTINGS;
}

export async function unlockVault(password: string) {
    if (!password) throw new AppError('WRONG_PASSWORD');
    const textFile = await readVault();
    const file = textToVaultFile(textFile);
    const newSalt = base64ToBytes(file.kdf.salt);
    const newKey = await deriveKey(password, newSalt, file.kdf.settings);
    const newContent = await decryptVault(file, newKey);
    key = newKey;
    content = newContent;
    salt = newSalt;
    kdfSettings = file.kdf.settings;
}

export function lockVault() {
    key = null;
    content = null;
    salt = null;
    kdfSettings = null;
}

export function getVaultContent() {
    if (!key || !content || !salt || !kdfSettings) throw new AppError('VAULT_LOCKED');
    return structuredClone(content);
}

export async function updateVault(updater: (vaultContent: VaultContent) => VaultContent) {
    const operation = queue.then(async () => {
        if (!key || !content || !salt || !kdfSettings) throw new AppError('VAULT_LOCKED');
        const initialKey = key;
        const initialSalt = salt;
        const initialKdfSettings = kdfSettings;
        const updatedContent = updater(structuredClone(content));
        const newVaultFile = await encryptVault(
            updatedContent,
            initialKey,
            initialSalt,
            initialKdfSettings,
        );
        const newVaultFileText = vaultFileToText(newVaultFile);
        await writeVault(newVaultFileText);
        if (initialKey === key) content = updatedContent;
    });
    queue = operation.catch(() => {});
    return operation;
}
