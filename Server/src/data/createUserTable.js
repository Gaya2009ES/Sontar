import pool from "../config/db.js";

export const createUserTable = async () => {
    const queryText = `
    CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    user_name  VARCHAR(100) UNIQUE NOT NULL,
    user_id VARCHAR(100) UNIQUE NOT NULL,
    password TEXT NOT NULL,
    public_key TEXT,
    created_at TIMESTAMP DEFAULT NOW()
)
    `;
    try {
        await pool.query(queryText);
        await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS public_key TEXT;");
        // Asegura longitud suficiente para almacenar hashes scrypt$salt$hash
        await pool.query("ALTER TABLE users ALTER COLUMN password TYPE TEXT;");
        console.log("User table created if not exists");
    } catch (error) {
        console.log("Error creating users table: ", error);
    }
}
