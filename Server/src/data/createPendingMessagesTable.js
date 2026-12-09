import pool from "../config/db.js";

export const createPendingMessagesTable = async () => {
    const queryText = `
    CREATE TABLE IF NOT EXISTS pending_messages (
        id SERIAL PRIMARY KEY,
        to_user_id VARCHAR(100) NOT NULL,
        from_user_id VARCHAR(100) NOT NULL,
        encrypted_payload TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
    );
    `;
    try {
        await pool.query(queryText);
        console.log("Pending messages table created if not exists");
    } catch (error) {
        console.log("Error creating pending messages table: ", error);
    }
};
