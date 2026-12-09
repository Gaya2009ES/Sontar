import { API_CONFIG } from '../config/api.js';
import { deriveAuthVerifier } from './cryptoService.js';

/**
 * Servicio Zero-Knowledge para iniciar sesión contra restApi_definitiva.
 * La contraseña en texto plano nunca abandona el cliente: se deriva un verificador
 * criptográfico independiente (auth_proof) y se envía por POST /api/login.
 */
export async function loginUser({ user, password }) {
  const username = user.trim();

  try {
    const authProof = await deriveAuthVerifier(password, username);
    const postUrl = `${API_CONFIG.BASE_URL}${API_CONFIG.LOGIN_ENDPOINT}`;

    const response = await fetch(postUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        user_name_req: username,
        auth_proof: authProof,
      }),
    });

    const resJson = await response.json().catch(() => ({}));

    if (!response.ok || resJson.status >= 400) {
      throw new Error(resJson.message || `Error del servidor (${response.status})`);
    }

    const userData = resJson.data;
    if (!userData || !userData.token) {
      throw new Error('Respuesta de autenticación inválida del servidor.');
    }

    return {
      id: userData.id,
      user: userData.user_name || username,
      name: userData.user_name || username,
      userId: userData.user_id || username,
      token: userData.token,
    };
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error(
        `No se pudo conectar con el backend en ${API_CONFIG.BASE_URL}. Asegúrate de que restApi_definitiva esté iniciado con 'npm run dev' en el puerto 5001.`
      );
    }
    throw error;
  }
}

/**
 * Servicio Zero-Knowledge para registrar un usuario en restApi_definitiva.
 * Envía únicamente el verificador derivado en el cliente:
 * { user_name_req, user_id_req, auth_proof }
 */
export async function registerUser({ user, password, userId }) {
  const url = `${API_CONFIG.BASE_URL}${API_CONFIG.REGISTER_ENDPOINT}`;
  const cleanUser = user.trim();
  const finalUserId = userId?.trim() || cleanUser;

  try {
    const authProof = await deriveAuthVerifier(password, cleanUser);

    const payload = {
      user_name_req: cleanUser,
      user_id_req: finalUserId,
      auth_proof: authProof,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.status >= 400) {
      const errorMsg = data.message || data.error || `Error ${response.status}: No se pudo completar el registro`;
      throw new Error(errorMsg);
    }

    return data;
  } catch (error) {
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new Error(
        `No se pudo conectar con el backend en ${API_CONFIG.BASE_URL}. Asegúrate de que restApi_definitiva esté iniciado en el puerto 5001.`
      );
    }
    throw error;
  }
}
