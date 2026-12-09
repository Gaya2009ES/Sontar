const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Database = require('better-sqlite3');

let db;

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    }
  });

  // Si estamos en desarrollo (Vite corriendo), cargamos localhost. 
  // Cuando se empaquete, cargará el archivo index.html compilado.
  const isDev = !app.isPackaged;
  if (isDev) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  // 1. Definir la ruta donde se guardará la base de datos de forma persistente
  const dbPath = path.join(app.getPath('userData'), 'contacts.db');
  
  // 2. Inicializar SQLite (si el archivo no existe, SQLite lo crea automáticamente aquí)
  db = new Database(dbPath);

  // 3. Crear la tabla de contactos si aún no existe
  db.prepare(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      userId TEXT NOT NULL,
      owner_id TEXT
    )
  `).run();

  // Asegurar compatibilidad si la tabla fue creada con un esquema anterior
  const columns = db.prepare("PRAGMA table_info(contacts)").all();
  if (!columns.some(col => col.name === 'userId')) {
    db.prepare("ALTER TABLE contacts ADD COLUMN userId TEXT").run();
  }
  if (!columns.some(col => col.name === 'owner_id')) {
    db.prepare("ALTER TABLE contacts ADD COLUMN owner_id TEXT").run();
  }

  // 4. Crear tabla para mensajes almacenados en local (cifrados simétricamente con contraseña)
  db.prepare(`
    CREATE TABLE IF NOT EXISTS local_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      contact_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      ciphertext TEXT NOT NULL,
      iv TEXT NOT NULL,
      timestamp TEXT NOT NULL
    )
  `).run();

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Cerrar la base de datos limpiamente cuando se cierre la app
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (db) db.close();
    app.quit();
  }
});

// ==========================================
// CANALES IPC (Comunicación con tu React)
// ==========================================

// Obtener todos los contactos (filtrados por usuario propietario para que no se mezclen en la misma máquina)
ipcMain.handle('get-contacts', (event, ownerId) => {
  try {
    if (ownerId) {
      const stmt = db.prepare('SELECT * FROM contacts WHERE LOWER(owner_id) = ? OR owner_id IS NULL OR owner_id = ""');
      return stmt.all(String(ownerId).trim().toLowerCase());
    }
    return db.prepare('SELECT * FROM contacts').all();
  } catch (error) {
    console.error('Error al obtener contactos:', error);
    return [];
  }
});

// Agregar un nuevo contacto
ipcMain.handle('add-contact', (event, contact) => {
  try {
    const stmt = db.prepare('INSERT INTO contacts (name, userId, owner_id) VALUES (?, ?, ?)');
    const info = stmt.run(
      contact.name, 
      contact.userId || '', 
      String(contact.owner_id || '').trim().toLowerCase()
    );
    return { id: Number(info.lastInsertRowid), ...contact };
  } catch (error) {
    console.error('Error al guardar contacto:', error);
    throw error;
  }
});

// Actualizar un contacto existente
ipcMain.handle('update-contact', (event, contact) => {
  try {
    const stmt = db.prepare('UPDATE contacts SET name = ?, userId = ? WHERE id = ?');
    stmt.run(contact.name, contact.userId || '', contact.id);
    return contact;
  } catch (error) {
    console.error('Error al actualizar contacto:', error);
    throw error;
  }
});

// Eliminar un contacto por su ID
ipcMain.handle('delete-contact', (event, id) => {
  try {
    const stmt = db.prepare('DELETE FROM contacts WHERE id = ?');
    stmt.run(id);
    return id;
  } catch (error) {
    console.error('Error al eliminar contacto:', error);
    throw error;
  }
});

// ==========================================
// CANALES IPC PARA MENSAJES CIFRADOS LOCALES
// ==========================================

// Guardar mensaje cifrado en SQLite
ipcMain.handle('save-local-message', (event, msg) => {
  try {
    const stmt = db.prepare(`
      INSERT INTO local_messages (user_id, contact_id, sender_id, ciphertext, iv, timestamp)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      String(msg.user_id || '').trim().toLowerCase(),
      String(msg.contact_id || '').trim().toLowerCase(),
      String(msg.sender_id || '').trim().toLowerCase(),
      String(msg.ciphertext || ''),
      String(msg.iv || ''),
      msg.timestamp || new Date().toISOString()
    );
    console.log(`[SQLite] Mensaje guardado localmente: user_id=${msg.user_id}, contact_id=${msg.contact_id}`);
    return { id: Number(info.lastInsertRowid), ...msg };
  } catch (error) {
    console.error('Error al guardar mensaje cifrado en SQLite:', error);
    throw error;
  }
});

// Obtener mensajes cifrados de una conversación entre el usuario actual y un contacto
ipcMain.handle('get-local-messages', (event, userId, contactId, altUserId, altContactId) => {
  try {
    const u1 = String(userId || '').trim().toLowerCase();
    const u2 = String(altUserId || u1).trim().toLowerCase();
    const c1 = String(contactId || '').trim().toLowerCase();
    const c2 = String(altContactId || c1).trim().toLowerCase();

    const stmt = db.prepare(`
      SELECT * FROM local_messages
      WHERE (LOWER(user_id) = ? OR LOWER(user_id) = ?)
        AND (LOWER(contact_id) = ? OR LOWER(contact_id) = ?)
      ORDER BY id ASC
    `);
    const messages = stmt.all(u1, u2, c1, c2);
    console.log(`[SQLite] Historial recuperado: ${messages.length} mensajes (u=${u1}, c=${c1})`);
    return messages;
  } catch (error) {
    console.error('Error al obtener mensajes locales de SQLite:', error);
    return [];
  }
});