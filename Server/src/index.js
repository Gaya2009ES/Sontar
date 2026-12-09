import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';

import userRoutes from "./routes/userRoutes.js"; 
import errorHandling from './middlewares/errorHandler.js';
import { createUserTable } from './data/createUserTable.js';
import { createContactsTable } from './data/createContactsTable.js';
import { createPendingMessagesTable } from './data/createPendingMessagesTable.js';
import { 
    savePendingMessageService, 
    getPendingMessagesService, 
    deletePendingMessagesService 
} from './models/userModule.js';
import { verifyAuthToken } from './utils/authCrypto.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 5001;

// Middleware
app.use(express.json());
app.use(cors());

// Routes
app.use("/api", userRoutes);

// Error handling middleware
app.use(errorHandling);

// Creating tables
const initDB = async () => {
    try {
        await createUserTable();
        await createContactsTable();
        await createPendingMessagesTable();
    } catch (error) {
        console.error("Error al inicializar las tablas:", error);
    }
};

initDB();

// Servidor HTTP conjunto para Express y WebSockets
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Mapa de conexiones activas: userId -> WebSocket
const activeClients = new Map();

wss.on('connection', (ws) => {
    let currentUserId = null;

    ws.on('message', async (rawMessage) => {
        try {
            const data = JSON.parse(rawMessage);

            switch (data.type) {
                // 1. Autenticación de la conexión del usuario mediante JWT firmado
                case 'auth': {
                    if (!data.token || typeof data.token !== 'string') {
                        ws.send(JSON.stringify({ type: 'auth_error', message: 'Token de autenticación requerido' }));
                        ws.close(4001, 'Unauthorized');
                        return;
                    }

                    let decoded;
                    try {
                        decoded = verifyAuthToken(data.token);
                    } catch {
                        ws.send(JSON.stringify({ type: 'auth_error', message: 'Token inválido o expirado' }));
                        ws.close(4001, 'Unauthorized');
                        return;
                    }

                    currentUserId = decoded.user_id;
                    activeClients.set(currentUserId, ws);
                    console.log(`[WebSocket] Usuario conectado y autenticado: ${currentUserId}`);

                    // Enviar confirmación al cliente
                    ws.send(JSON.stringify({ type: 'auth_ok', userId: currentUserId }));

                    // Entregar mensajes pendientes (si había mensajes enviados mientras estaba desconectado)
                    try {
                        const pending = await getPendingMessagesService(currentUserId);
                        if (pending && pending.length > 0) {
                            for (const msg of pending) {
                                ws.send(JSON.stringify({
                                    type: 'incoming_message',
                                    from: msg.from_user_id,
                                    to: currentUserId,
                                    payload: JSON.parse(msg.encrypted_payload),
                                    timestamp: msg.created_at,
                                }));
                            }
                            await deletePendingMessagesService(currentUserId);
                            console.log(`[WebSocket] Entregados ${pending.length} mensajes pendientes a ${currentUserId}`);
                        }
                    } catch (dbErr) {
                        console.error('[WebSocket] Error al entregar mensajes pendientes:', dbErr);
                    }
                    break;
                }

                // 2. Enrutamiento de mensaje privado cifrado E2EE
                case 'private_message': {
                    if (!currentUserId) {
                        ws.send(JSON.stringify({ type: 'auth_error', message: 'Conexión no autenticada' }));
                        return;
                    }

                    const { to, payload, timestamp } = data;
                    const from = currentUserId;
                    if (!to || !payload) {
                        return;
                    }

                    console.log(`[WebSocket] Enrutando mensaje E2EE de ${from} hacia ${to}`);
                    const targetClient = activeClients.get(to);

                    if (targetClient && targetClient.readyState === WebSocket.OPEN) {
                        // El destinatario está conectado: entrega en tiempo real
                        targetClient.send(JSON.stringify({
                            type: 'incoming_message',
                            from,
                            to,
                            payload,
                            timestamp: timestamp || new Date().toISOString(),
                        }));

                        // Confirmar entrega al remitente
                        ws.send(JSON.stringify({
                            type: 'message_sent',
                            to,
                            status: 'delivered',
                        }));
                    } else {
                        // El destinatario está desconectado: guardar cifrado en PostgreSQL para entregar al conectar
                        try {
                            await savePendingMessageService(
                                to,
                                from,
                                JSON.stringify(payload)
                            );
                            ws.send(JSON.stringify({
                                type: 'message_sent',
                                to,
                                status: 'queued',
                            }));
                            console.log(`[WebSocket] Usuario ${to} desconectado. Mensaje cifrado guardado en cola.`);
                        } catch (queueErr) {
                            console.error('[WebSocket] Error al guardar mensaje en cola:', queueErr);
                        }
                    }
                    break;
                }

                default:
                    console.log('[WebSocket] Tipo de evento no reconocido:', data.type);
            }
        } catch (err) {
            console.error('[WebSocket] Error procesando mensaje entrante:', err);
        }
    });

    ws.on('close', () => {
        if (currentUserId && activeClients.get(currentUserId) === ws) {
            activeClients.delete(currentUserId);
            console.log(`[WebSocket] Usuario desconectado: ${currentUserId}`);
        }
    });

    ws.on('error', (err) => {
        console.error(`[WebSocket] Error en socket de ${currentUserId}:`, err);
    });
});

// Server running
server.listen(port, () => {
    console.log(`Server is running on http://localhost:${port} and ws://localhost:${port}`);
});