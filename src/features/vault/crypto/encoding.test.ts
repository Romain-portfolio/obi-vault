import { describe, expect, it } from 'vitest';

import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './encoding';

const BASE64_TEST_CASES = [
    { bytes: new Uint8Array(0), base64: '' },
    { bytes: new Uint8Array([102]), base64: 'Zg==' },
    { bytes: new Uint8Array([102, 111]), base64: 'Zm8=' },
    { bytes: new Uint8Array([102, 111, 111]), base64: 'Zm9v' },
];

const TEXT_TEST_CASES = ['', 'Hello World !', 'èéêëēėę', '🔓🐕'];

describe('Encoding Base64', () => {
    it.each(BASE64_TEST_CASES)(
        'encodes known bytes $bytes to the expected Base64 $base64',
        ({ bytes, base64 }) => {
            expect(bytesToBase64(bytes)).toBe(base64);
        },
    );
    it.each(BASE64_TEST_CASES)(
        'decodes known Base64 $base64 to the expected bytes $bytes',
        ({ bytes, base64 }) => {
            expect(base64ToBytes(base64)).toStrictEqual(bytes);
        },
    );
    it('round-trips a large array (100 000 bytes)', () => {
        const bytes = new Uint8Array(100_000);
        for (let i = 0; i < bytes.length; i++) {
            bytes[i] = i % 256;
        }
        expect(base64ToBytes(bytesToBase64(bytes))).toStrictEqual(bytes);
    });
    it('round-trips min and max byte values', () => {
        const bytes = new Uint8Array([255, 0]);
        expect(base64ToBytes(bytesToBase64(bytes))).toStrictEqual(bytes);
    });
});

describe('Encoding text', () => {
    it.each(TEXT_TEST_CASES)('round-trips the text "%s"', (text) => {
        expect(bytesToText(textToBytes(text))).toBe(text);
    });
});
