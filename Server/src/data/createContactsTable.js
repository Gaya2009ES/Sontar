import pool from "../config/db.js";

export const createContactsTable = async () => {
    const queryText = `
    CREATE TABLE IF NOT EXISTS contacts (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        numero_contacto VARCHAR(20) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        CONSTRAINT fk_user
            FOREIGN KEY (user_id) 
            REFERENCES users(id) 
            ON DELETE CASCADE
    );
    `;
    try {
        pool.query(queryText);
        console.log("Contacts table created if not exists");
    } catch (error) {
        console.log("Error creating contacts table: ", error);
    }
};