import {
    BaseDirectory,
    exists,
    mkdir,
    readTextFile,
    rename,
    writeTextFile,
} from '@tauri-apps/plugin-fs';

import { AppError } from '../errors/errors';

const FILE_NAME = 'obi.vault';
const TEMP_FILE_NAME = 'obi.vault.temp';

export async function vaultDirectoryExists() {
    return await exists('', {
        baseDir: BaseDirectory.AppData,
    });
}

export async function vaultFileExists() {
    return await exists(FILE_NAME, {
        baseDir: BaseDirectory.AppData,
    });
}

export async function createVaultDirectory() {
    await mkdir('', { baseDir: BaseDirectory.AppData, recursive: true });
}

async function renameFile(fileName: string, newFileName: string) {
    await rename(fileName, newFileName, {
        oldPathBaseDir: BaseDirectory.AppData,
        newPathBaseDir: BaseDirectory.AppData,
    });
}

export async function readVault() {
    try {
        const file = await readTextFile(FILE_NAME, {
            baseDir: BaseDirectory.AppData,
        });
        return file;
    } catch {
        throw new AppError('VAULT_NOT_FOUND');
    }
}

export async function writeVault(vaultFileText: string) {
    await createVaultDirectory();
    await writeTextFile(TEMP_FILE_NAME, vaultFileText, { baseDir: BaseDirectory.AppData });
    await renameFile(TEMP_FILE_NAME, FILE_NAME);
}
