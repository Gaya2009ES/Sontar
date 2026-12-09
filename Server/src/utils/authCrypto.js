import crypto from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";

const scryptAsync = promisify(crypto.scrypt);

const HASH_PREFIX = "scrypt";
const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

export function getJwtSecret() {
    const secret = process.env.SECRET_KEY_JWT;
    if (!secret || !secret.trim()) {
        throw new Error("SECRET_KEY_JWT no está configurado en las variables de entorno.");
    }
    return secret;
}

/**
 * Genera un hash criptográfico con sal aleatoria por usuario sobre el verificador Zero-Knowledge
 * enviado por el cliente. Nunca almacena secretos ni verificadores en texto plano.
 */
export async function hashAuthProof(authProof) {
    if (typeof authProof !== "string" || authProof.trim().length < 16) {
        throw new Error("El verificador de autenticación no tiene un formato válido.");
    }

    const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
    const derivedKey = await scryptAsync(authProof, salt, KEY_LENGTH, SCRYPT_OPTIONS);
    return `${HASH_PREFIX}$${salt}$${derivedKey.toString("hex")}`;
}

/**
 * Verifica un verificador de autenticación en tiempo constante frente al hash almacenado.
 * Rechaza cualquier registro antiguo en texto plano que no use el formato scrypt$.
 */
export async function verifyAuthProof(authProof, storedHash) {
    if (typeof authProof !== "string" || typeof storedHash !== "string") {
        return false;
    }

    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== HASH_PREFIX) {
        return false;
    }

    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) {
        return false;
    }

    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedKey = await scryptAsync(authProof, salt, expectedBuf.length, SCRYPT_OPTIONS);

    if (expectedBuf.length !== derivedKey.length) {
        return false;
    }

    return crypto.timingSafeEqual(expectedBuf, derivedKey);
}

export function signAuthToken(user) {
    const payload = {
        id: user.id,
        user_id: user.user_id,
        user_name: user.user_name,
    };

    return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifyAuthToken(token) {
    return jwt.verify(token, getJwtSecret());
}
