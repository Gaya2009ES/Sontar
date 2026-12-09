import pool from "../config/db.js";

export const createUserService = async (user_name, user_id, passwordHash) => {
    const result = await pool.query(
        "INSERT INTO users (user_name, user_id, password) VALUES ($1, $2, $3) RETURNING id, user_name, user_id, created_at;",
        [user_name, user_id, passwordHash]
    );
    return result.rows[0];
};

export const updateUserService = async (id, user_name) => {
    const result = await pool.query(
        "UPDATE users SET user_name=$1 WHERE id=$2 RETURNING id, user_name, user_id, public_key, created_at;",
        [user_name, id]
    );
    return result.rows[0];
};

export const deleteUserService = async (id) => {
    const result = await pool.query(
        "DELETE FROM users WHERE id = $1 RETURNING id, user_name, user_id;",
        [id]
    );
    return result.rows[0];
};

// Uso interno exclusivo del controlador de login para verificar el hash scrypt del verificador ZK
export const loginService = async (user_name) => {
    const result = await pool.query(
        "SELECT id, user_name, user_id, password FROM users WHERE LOWER(user_name) = LOWER($1);",
        [user_name]
    );
    return result.rows[0] || null;
};

export const getContactService = async (user_id) => {
    const result = await pool.query(
        "SELECT id, user_name, user_id, public_key FROM users WHERE user_id = $1;",
        [user_id]
    );
    return result.rows[0] || null;
};

export const checkUserService = async (user_name) => {
    const result = await pool.query(
        "SELECT EXISTS (SELECT 1 FROM users WHERE LOWER(user_name) = LOWER($1));",
        [user_name]
    );
    return result.rows[0] || null;
};

export const getIdService = async (user_name) => {
    const result = await pool.query(
        "SELECT user_id FROM users WHERE LOWER(user_name) = LOWER($1);",
        [user_name]
    );
    return result.rows[0] || null;
};

export const savePublicKeyService = async (user_id, public_key) => {
    const result = await pool.query(
        "UPDATE users SET public_key = $1 WHERE user_id = $2 RETURNING user_id, public_key;",
        [public_key, user_id]
    );
    return result.rows[0] || null;
};

export const getPublicKeyService = async (user_id) => {
    const result = await pool.query(
        "SELECT user_id, public_key FROM users WHERE user_id = $1;",
        [user_id]
    );
    return result.rows[0] || null;
};

export const savePendingMessageService = async (to_user_id, from_user_id, encrypted_payload) => {
    const result = await pool.query(
        "INSERT INTO pending_messages (to_user_id, from_user_id, encrypted_payload) VALUES ($1, $2, $3) RETURNING id;",
        [to_user_id, from_user_id, encrypted_payload]
    );
    return result.rows[0];
};

export const getPendingMessagesService = async (to_user_id) => {
    const result = await pool.query(
        "SELECT id, to_user_id, from_user_id, encrypted_payload, created_at FROM pending_messages WHERE to_user_id = $1 ORDER BY id ASC;",
        [to_user_id]
    );
    return result.rows;
};

export const deletePendingMessagesService = async (to_user_id) => {
    await pool.query(
        "DELETE FROM pending_messages WHERE to_user_id = $1;",
        [to_user_id]
    );
};
