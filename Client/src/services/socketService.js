import { API_CONFIG } from '../config/api.js';

class SocketService {
  constructor() {
    this.ws = null;
    this.userId = null;
    this.token = null;
    this.authFailed = false;
    this.messageListeners = new Set();
    this.statusListeners = new Set();
    this.reconnectTimer = null;
    this.isConnected = false;
  }

  /**
   * Obtiene la URL de WebSocket basada en la URL del backend
   */
  getWsUrl() {
    // Convierte http://localhost:5001/api a ws://localhost:5001
    const url = new URL(API_CONFIG.BASE_URL);
    const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${url.host}`;
  }

  /**
   * Conecta al servidor WebSocket con el userId y el token JWT del usuario
   */
  connect(userId, token) {
    if (!userId || !token) return;
    this.userId = userId;
    this.token = token;
    this.authFailed = false;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const wsUrl = this.getWsUrl();
    console.log(`[SocketService] Conectando a ${wsUrl} como ${userId}...`);

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('[SocketService] Conexión WebSocket establecida');
        this.isConnected = true;
        this.notifyStatus(true);

        // Autenticar la sesión enviando el token JWT firmado
        this.ws.send(JSON.stringify({
          type: 'auth',
          userId: this.userId,
          token: this.token,
        }));
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'auth_error') {
            this.authFailed = true;
            console.error('[SocketService] Autenticación WebSocket rechazada:', data.message);
          }
          this.notifyMessage(data);
        } catch (err) {
          console.error('[SocketService] Error al parsear mensaje WS:', err);
        }
      };

      this.ws.onclose = () => {
        console.log('[SocketService] Conexión WebSocket cerrada');
        this.isConnected = false;
        this.notifyStatus(false);
        if (!this.authFailed) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (err) => {
        console.error('[SocketService] Error en WebSocket:', err);
        this.ws?.close();
      };
    } catch (err) {
      console.error('[SocketService] Error al inicializar WebSocket:', err);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      if (this.userId && this.token && !this.authFailed) {
        this.connect(this.userId, this.token);
      }
    }, 4000);
  }

  /**
   * Envía un mensaje privado cifrado con E2EE a través del servidor
   */
  sendPrivateMessage({ to, from, payload }) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('No hay conexión con el servidor de mensajería (WebSocket no conectado).');
    }

    const packet = {
      type: 'private_message',
      to,
      from,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.ws.send(JSON.stringify(packet));
    return packet;
  }

  onMessage(callback) {
    this.messageListeners.add(callback);
    return () => this.messageListeners.delete(callback);
  }

  onStatusChange(callback) {
    this.statusListeners.add(callback);
    callback(this.isConnected);
    return () => this.statusListeners.delete(callback);
  }

  notifyMessage(msg) {
    for (const listener of this.messageListeners) {
      try {
        listener(msg);
      } catch (e) {
        console.error('[SocketService] Error en callback de mensaje:', e);
      }
    }
  }

  notifyStatus(status) {
    for (const listener of this.statusListeners) {
      try {
        listener(status);
      } catch (e) {
        console.error('[SocketService] Error en callback de estado:', e);
      }
    }
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.userId = null;
    this.token = null;
    this.authFailed = false;
    this.isConnected = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const socketService = new SocketService();
