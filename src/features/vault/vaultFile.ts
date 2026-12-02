import {
    rename,
    mkdir,
    readTextFile,
    writeTextFile,
    exists,
    BaseDirectory,
} from '@tauri-apps/plugin-fs';

import { ARGON2_MAX_VALUES, deriveKey, SALT_LENGTH, type Argon2Settings } from './crypto/kdf';
import { base64ToBytes, bytesToBase64, textToBytes, bytesToText } from './crypto/encoding';
import { decrypt, encrypt, generateNonce, NONCE_LENGTH } from './crypto/cipher';
import { type LoginEntryWithPassword } from './types';
import { AppError } from '../errors/errors';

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
    const vaultContent: VaultContent = JSON.parse(contentText);
    return vaultContent;
}

const FILE_NAME = 'obi.vault';
const TEMP_FILE_NAME = 'obi.vault.temp';

function isBase64(value: string) {
    return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/.test(
        value,
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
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

async function vaultDirectoryExists() {
    return await exists('', {
        baseDir: BaseDirectory.AppData,
    });
}

export async function vaultFileExists() {
    return await exists(FILE_NAME, {
        baseDir: BaseDirectory.AppData,
    });
}

async function createVaultDirectory() {
    await mkdir('', { baseDir: BaseDirectory.AppData, recursive: true });
}

async function renameFile(fileName: string, newFileName: string) {
    await rename(fileName, newFileName, {
        oldPathBaseDir: BaseDirectory.AppData,
        newPathBaseDir: BaseDirectory.AppData,
    });
}

export async function writeVault(vaultFile: VaultFile) {
    const vaultFileText = JSON.stringify(vaultFile);
    await createVaultDirectory();
    await writeTextFile(TEMP_FILE_NAME, vaultFileText, { baseDir: BaseDirectory.AppData });
    await renameFile(TEMP_FILE_NAME, FILE_NAME);
}

export async function readVault(): Promise<VaultFile> {
    let file;
    try {
        file = await readTextFile(FILE_NAME, {
            baseDir: BaseDirectory.AppData,
        });
    } catch {
        throw new AppError('VAULT_NOT_FOUND');
    }
    try {
        const vaultFile: unknown = JSON.parse(file);
        if (!checkVaultFileFormat(vaultFile)) throw new AppError('CORRUPTED_VAULT');
        return vaultFile;
    } catch {
        throw new AppError('CORRUPTED_VAULT');
    }
}

export async function fileTest() {
    const mockVault: VaultFile = {
        version: 1,
        kdf: {
            algorithm: 'argon2id',
            settings: { parallelism: 1, iterations: 3, memorySize: 65536 },
            salt: 'PV2zzykMf7llbzO6A7elog==',
        },
        cipher: { algorithm: 'AES-GCM', nonce: '4v8frge1tRBrUgwB' },
        encryptedData:
            'h2MSTyj1MwJjf495G9RResqWpyZzdJU4Z4ZRvTlzZQ8ClCcMFFJRBF+MpeNr3rfrYvrd23EuzpLlh1uogf60A5oYgaTaGfR7J0zoTRYLyuc1X4kZJdUoQWYWZLCdUfQwFwqv+5uJvFiqcZ7+/lWsohHhLRzvEXY/jLOT0+3vOofTqzchS8FFsAPor2QJrltOqNqzCq/TIYT5Cdz9hjiFEj8IuXye5yGBGaEG8z6oxaq2EA2ayZ9Ld/NULnADQFesOzQ8gznj5aoLakebrxH23w5xLkA5oEQL4oPSKIPp/6iGjn4zTUoAI8iuB8UhqvsVkFrMeeCIN94ybisS6nwi7iM+Br+Y3GvfpaWOCv5Df+8DtyAyGGvl7Z3Hxau3Bv+1lI5V8fdDN7X86CZ7yMoZvl9k84U1TDn8RTT8MajQlvaGzr5f+C56Agv1s2T7DnjMewWqRiVua0g+iYB1nLkrLkpxjAbs4c/rkQkfyR64G0cAqtwopd5UH7uDeEPWp2R+PS9SdpUusVTSDCvysWr2ua03GdNpxb/KgZoeFMgq6tt4hKFJJxD1l11Kz3SmzPzn3x80kZdhV3Uk4apnDhObArVTeu/dZ/Z80m4oBk2VoFH+3irTik4NLoRUnZyN6GlVR3bDSpPYzYoV7Zh1IihOhVwq51KrIj3DULdEPzBNj2X/IRocqBcxiVEyfSdooZtxsvwHYbOjo5NTm3eBj3K01aHl5Ef592JuuIkdm+rxWc61bHXczHi3sWSmx/vCSh+UqDjW6u5hd+cMnvU/4XcDPW8KDPD90lnVZ7G6m/DfXLVibUXk8AWVe46kzTPVRa3UwfBQT254bZCEba9VIffsoekiWjV0X5+hnBWbIl+jxlbLX6YVydLm5A6RdUH+4SXmz+A8TUY+mjpc0Qyn2jNaxSCgarmfBbSxycytzHBrkP+hlw2kJ5vAMcT+tZ3dnSu0qyzgitd2efnl/tbZ1RvrJb5VS3ttSmXqWiOf0FMxyykryayqZVysEkS65Qli6z2DHGYb1sOZIRLpmy4m446P2B4BrzHyMNza4q8vscOLO38HMJ723iSmoAFT9+QSsQ==',
    };
    const exist = await vaultFileExists();
    const existVault = await vaultDirectoryExists();
    if (!existVault) {
        console.log('createDir');
        await createVaultDirectory();
    } else if (!exist) {
        console.log('create');
        await writeVault(mockVault);
    } else {
        console.log('read');
        const file = await readVault();
        const key = await deriveKey('test', base64ToBytes(file.kdf.salt), file.kdf.settings);
        console.log(await decryptVault(file, key));
    }
}
