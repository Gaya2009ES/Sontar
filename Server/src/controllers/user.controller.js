import {
    createUserService,
    deleteUserService,
    updateUserService,
    loginService,
    getContactService,
    checkUserService,
    getIdService,
    savePublicKeyService,
    getPublicKeyService,
} from "../models/userModule.js";
import { hashAuthProof, verifyAuthProof, signAuthToken } from "../utils/authCrypto.js";

const DUMMY_SCRYPT_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

// Standarized response function
const handleResponse = (res, status, message, data = null) => {
    res.status(status).json({
        status,
        message,
        data,
    });
};

export const createUser = async (req, res, next) => {
    const { user_name_req, user_id_req, auth_proof, password_req } = req.body || {};

    if (password_req !== undefined && !auth_proof) {
        return handleResponse(
            res,
            400,
            "Arquitectura Zero-Knowledge: no envíes la contraseña en texto plano; envía 'auth_proof' derivado en el cliente."
        );
    }

    const cleanUsername = typeof user_name_req === "string" ? user_name_req.trim() : "";
    const cleanUserId = typeof user_id_req === "string" && user_id_req.trim()
        ? user_id_req.trim()
        : cleanUsername;

    if (cleanUsername.length < 3) {
        return handleResponse(res, 400, "El nombre de usuario debe tener al menos 3 caracteres.");
    }

    if (typeof auth_proof !== "string" || auth_proof.trim().length < 16) {
        return handleResponse(res, 400, "Se requiere un verificador 'auth_proof' válido.");
    }

    try {
        const existing = await checkUserService(cleanUsername);
        if (existing?.exists) {
            return handleResponse(res, 409, "El nombre de usuario ya está registrado.");
        }

        const authProofHash = await hashAuthProof(auth_proof);
        const newUser = await createUserService(cleanUsername, cleanUserId, authProofHash);
        handleResponse(res, 201, "User created successfully", newUser);
    } catch (error) {
        if (error.code === "23505") {
            return handleResponse(res, 409, "El usuario o ID de usuario ya existe.");
        }
        next(error);
    }
};

export const updateUser = async (req, res, next) => {
    const { user_name_req } = req.body || {};
    const authenticatedId = req.user?.id;

    if (!authenticatedId) {
        return handleResponse(res, 401, "Usuario no autenticado");
    }

    if (typeof user_name_req !== "string" || user_name_req.trim().length < 3) {
        return handleResponse(res, 400, "El nombre de usuario debe tener al menos 3 caracteres.");
    }

    try {
        const updatedUser = await updateUserService(authenticatedId, user_name_req.trim());
        if (!updatedUser) return handleResponse(res, 404, "User not found");
        handleResponse(res, 200, "User updated successfully", updatedUser);
    } catch (error) {
        next(error);
    }
};

export const deleteUser = async (req, res, next) => {
    try {
        const deletedUser = await deleteUserService(req.user.id);
        if (!deletedUser) return handleResponse(res, 404, "User not found");
        handleResponse(res, 200, "User deleted successfully", deletedUser);
    } catch (error) {
        next(error);
    }
};

export const login = async (req, res, next) => {
    const { user_name_req, auth_proof, password_req } = req.body || {};

    if (password_req !== undefined && !auth_proof) {
        return handleResponse(
            res,
            400,
            "Arquitectura Zero-Knowledge: no envíes la contraseña en texto plano; envía 'auth_proof' derivado en el cliente."
        );
    }

    const cleanUsername = typeof user_name_req === "string" ? user_name_req.trim() : "";
    if (!cleanUsername || typeof auth_proof !== "string" || !auth_proof.trim()) {
        return handleResponse(res, 400, "Se requiere user_name_req y auth_proof.");
    }

    try {
        const user = await loginService(cleanUsername);
        const storedHash = user?.password || DUMMY_SCRYPT_HASH;
        const proofMatches = await verifyAuthProof(auth_proof, storedHash);

        if (!user || !proofMatches) {
            return handleResponse(res, 401, "Credenciales inválidas");
        }

        const token = signAuthToken(user);

        // Nunca se devuelve la columna 'password' ni el hash almacenado
        handleResponse(res, 200, "Login successful", {
            id: user.id,
            user_name: user.user_name,
            user_id: user.user_id,
            token,
        });
    } catch (error) {
        next(error);
    }
};

export const getContact = async (req, res, next) => {
    const { user_id_req } = req.params;

    try {
        const found_user = await getContactService(user_id_req);
        if (!found_user) return handleResponse(res, 404, "User not found");
        handleResponse(res, 200, "User fetched successfully", found_user);
    } catch (error) {
        next(error);
    }
};

export const checkUser = async (req, res, next) => {
    const { user_name_req } = req.params;

    try {
        const looked_user = await checkUserService(user_name_req);
        handleResponse(res, 200, "User looked successfully", looked_user);
    } catch (error) {
        next(error);
    }
};

export const getId = async (req, res, next) => {
    const { user_name_req } = req.params;
    try {
        const userId = await getIdService(user_name_req);
        handleResponse(res, 200, "User looked successfully", userId);
    } catch (error) {
        next(error);
    }
};

export const savePublicKey = async (req, res, next) => {
    const { user_id, public_key } = req.body || {};
    const authenticatedUserId = req.user?.user_id;

    if (!authenticatedUserId) {
        return handleResponse(res, 401, "Usuario no autenticado");
    }

    if (user_id && user_id !== authenticatedUserId) {
        return handleResponse(res, 403, "No puedes modificar la clave pública de otro usuario.");
    }

    if (typeof public_key !== "string" || !public_key.trim()) {
        return handleResponse(res, 400, "Se requiere una clave pública válida.");
    }

    try {
        const result = await savePublicKeyService(authenticatedUserId, public_key);
        if (!result) return handleResponse(res, 404, "User not found");
        handleResponse(res, 200, "Public key saved successfully", result);
    } catch (error) {
        next(error);
    }
};

export const getPublicKey = async (req, res, next) => {
    const { user_id_req } = req.params;
    try {
        const result = await getPublicKeyService(user_id_req);
        if (!result || !result.public_key) return handleResponse(res, 404, "Public key not found");
        handleResponse(res, 200, "Public key fetched successfully", result);
    } catch (error) {
        next(error);
    }
};
