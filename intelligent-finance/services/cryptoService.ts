// Helper to convert buffer to Base64 string
const bufferToBase64 = (buffer: ArrayBuffer): string => {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
};

// Helper to convert Base64 string to buffer
const base64ToBuffer = (b64: string): Uint8Array => {
    const byteString = atob(b64);
    const byteArray = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
        byteArray[i] = byteString.charCodeAt(i);
    }
    return byteArray;
};

// Derives a key from a password using PBKDF2
const getKey = async (password: string, salt: Uint8Array): Promise<CryptoKey> => {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt,
            iterations: 100000,
            hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
    );
};

interface EncryptedPayload {
    salt: string; // Base64
    iv: string;   // Base64
    data: string; // Base64
}

/**
 * Encrypts a string with a password.
 * @param dataString The string to encrypt.
 * @param password The password to use for encryption.
 * @returns A JSON string of the encrypted payload.
 */
export const encrypt = async (dataString: string, password: string): Promise<string> => {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await getKey(password, salt);
    const enc = new TextEncoder();

    const encryptedContent = await window.crypto.subtle.encrypt(
        {
            name: 'AES-GCM',
            iv: iv
        },
        key,
        enc.encode(dataString)
    );

    const payload: EncryptedPayload = {
        salt: bufferToBase64(salt),
        iv: bufferToBase64(iv),
        data: bufferToBase64(encryptedContent)
    };

    return JSON.stringify(payload);
};

/**
 * Decrypts an encrypted payload string with a password.
 * @param encryptedPayloadString JSON string of the encrypted payload.
 * @param password The password to use for decryption.
 * @returns The original decrypted string.
 */
export const decrypt = async (encryptedPayloadString: string, password: string): Promise<string> => {
    try {
        const payload: EncryptedPayload = JSON.parse(encryptedPayloadString);
        const salt = base64ToBuffer(payload.salt);
        const iv = base64ToBuffer(payload.iv);
        const data = base64ToBuffer(payload.data);
        const key = await getKey(password, salt);
        const dec = new TextDecoder();

        const decryptedContent = await window.crypto.subtle.decrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            key,
            data
        );

        return dec.decode(decryptedContent);
    } catch (e) {
        console.error("Decryption failed:", e);
        throw new Error("Decryption failed. Please check your password and file integrity.");
    }
};