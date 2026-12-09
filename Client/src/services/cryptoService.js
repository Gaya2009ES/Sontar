import { API_CONFIG } from '../config/api.js';

// ==========================================
// UTILIDADES DE CONVERSIÓN
// ==========================================

export function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export function base64ToBuffer(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ==========================================
// 1. CIFRADO SIMÉTRICO LOCAL (ALMACENAMIENTO EN DISCO)
// Se utiliza la contraseña del login para cifrar/descifrar
// los mensajes almacenados en la base de datos SQLite local.
// ==========================================

/**
 * Deriva una clave AES-GCM de 256 bits a partir de la contraseña del usuario mediante PBKDF2
 */
export async function deriveStorageKey(password, userIdentifier) {
  const enc = new TextEncoder();
  const passwordBuffer = enc.encode(password);

  // Clave base de PBKDF2
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    'PBKDF2',
    false,
    ['deriveKey']
  );

  // Sal determinista por usuario (normalizada en minúsculas para consistencia absoluta entre sesiones)
  const normalizedId = String(userIdentifier || 'sontar_user').trim().toLowerCase();
  const salt = await window.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`sontar_salt_${normalizedId}`)
  );

  // Derivación de clave AES-GCM de 256 bits (100.000 iteraciones PBKDF2 estándar NIST)
  return await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    true, // Permite exportar la clave para persistir sesión al recargar la página
    ['encrypt', 'decrypt']
  );
}

/**
 * Deriva un verificador Zero-Knowledge (auth_proof) independiente de storageKey.
 * Usa un dominio de sal completamente distinto ('sontar_auth_verifier_v1_') para que
 * el servidor nunca conozca ni pueda reconstruir la contraseña ni la clave local storageKey.
 */
export async function deriveAuthVerifier(password, userIdentifier) {
  const enc = new TextEncoder();
  const passwordBuffer = enc.encode(password);

  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const normalizedId = String(userIdentifier || 'sontar_user').trim().toLowerCase();
  const authSalt = await window.crypto.subtle.digest(
    'SHA-256',
    enc.encode(`sontar_auth_verifier_v1_${normalizedId}`)
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: authSalt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );

  return bufferToBase64(derivedBits);
}

/**
 * Guarda la sesión del usuario (datos y clave simétrica) para que no se pierda al recargar la página
 */
export async function saveUserSession(userData, storageKey) {
  try {
    const rawKey = await window.crypto.subtle.exportKey('raw', storageKey);
    const rawKeyBase64 = bufferToBase64(rawKey);
    const userJson = JSON.stringify(userData);

    sessionStorage.setItem('sontar_user', userJson);
    sessionStorage.setItem('sontar_storage_key', rawKeyBase64);

    localStorage.setItem('sontar_user', userJson);
    localStorage.setItem('sontar_storage_key', rawKeyBase64);
  } catch (err) {
    console.error('Error al guardar sesión en storage:', err);
  }
}

/**
 * Restaura la sesión activa al recargar la página
 */
export async function restoreUserSession() {
  try {
    const userStr = sessionStorage.getItem('sontar_user') || localStorage.getItem('sontar_user');
    const keyBase64 = sessionStorage.getItem('sontar_storage_key') || localStorage.getItem('sontar_storage_key');

    if (!userStr || !keyBase64) return null;

    const userData = JSON.parse(userStr);
    if (!userData?.token) {
      clearUserSession();
      return null;
    }
    const rawKey = base64ToBuffer(keyBase64);

    const storageKey = await window.crypto.subtle.importKey(
      'raw',
      rawKey,
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt']
    );

    return { userData, storageKey };
  } catch (err) {
    console.error('Error al restaurar sesión desde storage:', err);
    return null;
  }
}

/**
 * Limpia la sesión completa al pulsar "Salir"
 */
export function clearUserSession() {
  try {
    sessionStorage.removeItem('sontar_user');
    sessionStorage.removeItem('sontar_storage_key');
    localStorage.removeItem('sontar_user');
    localStorage.removeItem('sontar_storage_key');
  } catch (err) {
    console.error('Error al limpiar sesión:', err);
  }
}

/**
 * Cifra un texto para guardarlo en la base de datos local de SQLite
 */
export async function encryptLocalStorage(plaintext, storageKey) {
  const enc = new TextEncoder();
  const iv = window.crypto.getRandomValues(new Uint8Array(12)); // IV de 96 bits para AES-GCM

  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    storageKey,
    enc.encode(plaintext)
  );

  return {
    ciphertext: bufferToBase64(ciphertextBuffer),
    iv: bufferToBase64(iv),
  };
}

/**
 * Descifra un mensaje leído de SQLite usando la clave de almacenamiento local
 */
export async function decryptLocalStorage(ciphertextBase64, ivBase64, storageKey) {
  try {
    const ciphertext = base64ToBuffer(ciphertextBase64);
    const iv = base64ToBuffer(ivBase64);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      storageKey,
      ciphertext
    );

    const dec = new TextDecoder();
    return dec.decode(decryptedBuffer);
  } catch (error) {
    console.error('Error al descifrar mensaje local:', error);
    return '[Error al descifrar mensaje con la contraseña actual]';
  }
}

// ==========================================
// 2. CIFRADO EXTREMO A EXTREMO (E2EE) EN TRÁNSITO
// Se utiliza ECDH (Curva elíptica P-256) para intercambio de clave
// y AES-GCM para el cifrado del mensaje en tránsito.
// ==========================================

/**
 * Carga el par de claves ECDH del usuario o genera uno nuevo si no existe.
 * La clave privada se guarda en local cifrada simétricamente con storageKey.
 */
export async function loadOrGenerateE2EKeys(userId, storageKey, authToken) {
  const privStorageKeyName = `sontar_e2e_priv_${userId}`;
  const pubStorageKeyName = `sontar_e2e_pub_${userId}`;

  const savedEncPriv = localStorage.getItem(privStorageKeyName);
  const savedPubJwk = localStorage.getItem(pubStorageKeyName);

  if (savedEncPriv && savedPubJwk) {
    try {
      const parsed = JSON.parse(savedEncPriv);
      const privJwkStr = await decryptLocalStorage(parsed.ciphertext, parsed.iv, storageKey);
      const privJwk = JSON.parse(privJwkStr);

      const privateKey = await window.crypto.subtle.importKey(
        'jwk',
        privJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        ['deriveKey']
      );

      return {
        publicKeyJwk: JSON.parse(savedPubJwk),
        privateKey,
      };
    } catch (err) {
      console.warn('No se pudo descifrar la clave privada existente, regenerando...', err);
    }
  }

  // Generar nuevo par de claves ECDH (P-256)
  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );

  const publicKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);

  // Cifrar la clave privada con storageKey antes de persistirla
  const encryptedPriv = await encryptLocalStorage(JSON.stringify(privateKeyJwk), storageKey);
  localStorage.setItem(privStorageKeyName, JSON.stringify(encryptedPriv));
  localStorage.setItem(pubStorageKeyName, JSON.stringify(publicKeyJwk));

  // Publicar la clave pública en el backend autenticado con JWT
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }
    await fetch(`${API_CONFIG.BASE_URL}/public-key`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        user_id: userId,
        public_key: JSON.stringify(publicKeyJwk),
      }),
    });
  } catch (apiErr) {
    console.error('Error al subir clave pública al backend:', apiErr);
  }

  return {
    publicKeyJwk,
    privateKey: keyPair.privateKey,
  };
}

/**
 * Obtiene la clave pública de un contacto desde el backend
 */
const publicKeyCache = new Map();

export async function fetchContactPublicKey(contactUserId) {
  if (publicKeyCache.has(contactUserId)) {
    return publicKeyCache.get(contactUserId);
  }

  try {
    const res = await fetch(`${API_CONFIG.BASE_URL}/public-key/${encodeURIComponent(contactUserId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.data?.public_key) {
        const jwk = typeof data.data.public_key === 'string'
          ? JSON.parse(data.data.public_key)
          : data.data.public_key;
        publicKeyCache.set(contactUserId, jwk);
        return jwk;
      }
    }
  } catch (err) {
    console.error(`Error al obtener clave pública de ${contactUserId}:`, err);
  }
  return null;
}

/**
 * Cifra un mensaje con E2EE para un destinatario
 */
export async function encryptE2EMessage(plaintext, recipientPublicKeyJwk, senderPrivateKey, senderPublicKeyJwk) {
  // 1. Importar la clave pública del destinatario
  const recipientKey = await window.crypto.subtle.importKey(
    'jwk',
    recipientPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  // 2. Derivar la clave secreta compartida AES-GCM entre el emisor y el receptor
  const sharedKey = await window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: recipientKey },
    senderPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  // 3. Cifrar con AES-GCM
  const enc = new TextEncoder();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    enc.encode(plaintext)
  );

  return {
    ciphertext: bufferToBase64(ciphertextBuffer),
    iv: bufferToBase64(iv),
    senderPublicKey: senderPublicKeyJwk,
  };
}

/**
 * Descifra un mensaje E2EE recibido de un remitente
 */
export async function decryptE2EMessage(ciphertextBase64, ivBase64, senderPublicKeyJwk, recipientPrivateKey) {
  // 1. Importar la clave pública del remitente
  const senderKey = await window.crypto.subtle.importKey(
    'jwk',
    senderPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  // 2. Derivar la misma clave compartida AES-GCM
  const sharedKey = await window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: senderKey },
    recipientPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  // 3. Descifrar con AES-GCM
  const ciphertext = base64ToBuffer(ciphertextBase64);
  const iv = base64ToBuffer(ivBase64);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    ciphertext
  );

  const dec = new TextDecoder();
  return dec.decode(decryptedBuffer);
}
