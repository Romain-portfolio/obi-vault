import { AppError } from '../errors/errors';
import { decrypt, encrypt, generateNonce } from './crypto/cipher';
import { NONCE_LENGTH } from './crypto/cipher';
import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './crypto/encoding';
import { ARGON2_MAX_VALUES, type Argon2Settings, SALT_LENGTH } from './crypto/kdf';
import { type LoginEntryWithPassword } from './types';

type KdfSection = {
    algorithm: 'argon2id';
    settings: Argon2Settings;
    salt: string;
};

type CipherSection = {
    algorithm: 'AES-GCM';
    nonce: string;
};

export type VaultFile = {
    version: number;
    kdf: KdfSection;
    cipher: CipherSection;
    encryptedData: string;
};

export type VaultContent = {
    loginEntries: LoginEntryWithPassword[];
};

const VAULT_FORMAT_VERSION = 1;

function headerToBytes(vaultFile: VaultFile) {
    const kdf = vaultFile.kdf;
    const cipher = vaultFile.cipher;
    const headerText = JSON.stringify({
        version: vaultFile.version,
        kdf: {
            algorithm: kdf.algorithm,
            settings: {
                parallelism: kdf.settings.parallelism,
                iterations: kdf.settings.iterations,
                memorySize: kdf.settings.memorySize,
            },
            salt: kdf.salt,
        },
        cipher: {
            algorithm: cipher.algorithm,
            nonce: cipher.nonce,
        },
    });
    return textToBytes(headerText);
}

function isBase64(value: string) {
    return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/.test(
        value,
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isVaultContent(vaultContent: unknown): vaultContent is VaultContent {
    return (
        isRecord(vaultContent) &&
        Array.isArray(vaultContent.loginEntries) &&
        vaultContent.loginEntries.every(
            (loginEntry) =>
                isRecord(loginEntry) &&
                typeof loginEntry.id === 'string' &&
                typeof loginEntry.name === 'string' &&
                typeof loginEntry.user === 'string' &&
                typeof loginEntry.password === 'string' &&
                typeof loginEntry.note === 'string',
        )
    );
}

function isVaultFile(vaultFile: unknown): vaultFile is VaultFile {
    if (
        !isRecord(vaultFile) ||
        !isRecord(vaultFile.kdf) ||
        !isRecord(vaultFile.kdf.settings) ||
        !isRecord(vaultFile.cipher)
    )
        return false;
    return (
        typeof vaultFile.version === 'number' &&
        typeof vaultFile.kdf.algorithm === 'string' &&
        typeof vaultFile.kdf.settings.iterations === 'number' &&
        typeof vaultFile.kdf.settings.memorySize === 'number' &&
        typeof vaultFile.kdf.settings.parallelism === 'number' &&
        typeof vaultFile.kdf.salt === 'string' &&
        typeof vaultFile.cipher.algorithm === 'string' &&
        typeof vaultFile.cipher.nonce === 'string' &&
        typeof vaultFile.encryptedData === 'string'
    );
}

export function checkVaultFileFormat(vaultFile: unknown): vaultFile is VaultFile {
    if (!isVaultFile(vaultFile)) {
        return false;
    }
    const kdfSettings = vaultFile.kdf.settings;
    if (
        kdfSettings.iterations < 1 ||
        kdfSettings.iterations > ARGON2_MAX_VALUES.iterations ||
        !Number.isInteger(kdfSettings.iterations) ||
        kdfSettings.memorySize < 1 ||
        kdfSettings.memorySize > ARGON2_MAX_VALUES.memorySize ||
        !Number.isInteger(kdfSettings.memorySize) ||
        kdfSettings.parallelism < 1 ||
        kdfSettings.parallelism > ARGON2_MAX_VALUES.parallelism ||
        !Number.isInteger(kdfSettings.parallelism)
    ) {
        return false;
    }
    if (!isBase64(vaultFile.kdf.salt) || !isBase64(vaultFile.cipher.nonce)) return false;
    const decodedSalt = base64ToBytes(vaultFile.kdf.salt);
    const decodedNonce = base64ToBytes(vaultFile.cipher.nonce);
    if (decodedSalt.length !== SALT_LENGTH || decodedNonce.length !== NONCE_LENGTH) return false;
    return true;
}

export function vaultFileToText(vaultFile: VaultFile) {
    try {
        const vaultFileText = JSON.stringify(vaultFile);
        return vaultFileText;
    } catch {
        throw new AppError('CORRUPTED_VAULT');
    }
}

export function textToVaultFile(vaultFileText: string) {
    try {
        const vaultFile: unknown = JSON.parse(vaultFileText);
        if (!checkVaultFileFormat(vaultFile)) throw new AppError('CORRUPTED_VAULT');
        return vaultFile;
    } catch {
        throw new AppError('CORRUPTED_VAULT');
    }
}

export async function encryptVault(
    vaultContent: VaultContent,
    key: CryptoKey,
    salt: Uint8Array<ArrayBuffer>,
    argon2Settings: Argon2Settings,
) {
    const nonce = generateNonce();
    const contentText = JSON.stringify(vaultContent);
    const contentBytes = textToBytes(contentText);
    const vaultFile: VaultFile = {
        version: VAULT_FORMAT_VERSION,
        kdf: {
            algorithm: 'argon2id',
            settings: argon2Settings,
            salt: bytesToBase64(salt),
        },
        cipher: {
            algorithm: 'AES-GCM',
            nonce: bytesToBase64(nonce),
        },
        encryptedData: '',
    };
    const encryptedData = await encrypt(contentBytes, key, nonce, headerToBytes(vaultFile));
    vaultFile.encryptedData = bytesToBase64(encryptedData);
    return vaultFile;
}

export async function decryptVault(vaultFile: VaultFile, key: CryptoKey) {
    if (vaultFile.version !== VAULT_FORMAT_VERSION) {
        throw new AppError('UNSUPPORTED_VAULT_VERSION');
    }
    if (vaultFile.kdf.algorithm !== 'argon2id' || vaultFile.cipher.algorithm !== 'AES-GCM') {
        throw new AppError('UNSUPPORTED_ALGORITHM');
    }

    const encryptedData = base64ToBytes(vaultFile.encryptedData);
    const nonce = base64ToBytes(vaultFile.cipher.nonce);
    const additionalData = headerToBytes(vaultFile);
    let contentBytes: Uint8Array<ArrayBuffer>;
    try {
        contentBytes = await decrypt(encryptedData, key, nonce, additionalData);
    } catch {
        throw new AppError('WRONG_PASSWORD');
    }
    const contentText = bytesToText(contentBytes);
    try {
        const vaultContent: unknown = JSON.parse(contentText);
        if (!isVaultContent(vaultContent)) throw new AppError('CORRUPTED_VAULT');
        return vaultContent;
    } catch {
        throw new AppError('CORRUPTED_VAULT');
    }
}
