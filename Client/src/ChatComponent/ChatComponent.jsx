import { useState, useEffect, useRef } from "react";
import "./ChatComponent.css";
import { 
  decryptLocalStorage, 
  encryptLocalStorage, 
  fetchContactPublicKey, 
  encryptE2EMessage, 
  decryptE2EMessage 
} from "../services/cryptoService.js";
import { socketService } from "../services/socketService.js";

function ChatComponent({ currentUser, selectedContact, storageKey, e2eKeyPair }) {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // 1. Cargar historial descifrado de la base de datos local de SQLite
  useEffect(() => {
    let isMounted = true;
    const myId = String(currentUser?.userId || currentUser?.user || '').trim().toLowerCase();
    const contactId = String(selectedContact?.userId || selectedContact?.id || '').trim().toLowerCase();
    const altContactId = String(selectedContact?.id || contactId).trim().toLowerCase();
    const altMyId = String(currentUser?.user || myId).trim().toLowerCase();

    const loadHistory = async () => {
      if (!myId || !contactId || !storageKey) {
        if (isMounted) setMessages([]);
        return;
      }

      setLoadingHistory(true);
      setErrorMessage("");
      try {
        let rawMsgs = [];
        if (window.api?.getLocalMessages) {
          rawMsgs = await window.api.getLocalMessages(
            myId,
            contactId,
            altMyId,
            altContactId
          );
        } else {
          // Fallback para cuando se prueba en navegador web fuera de Electron
          const storageKeyName = `sontar_local_msgs_${myId}_${contactId}`;
          rawMsgs = JSON.parse(localStorage.getItem(storageKeyName) || '[]');
        }

        // Descifrar cada mensaje localmente con la clave simétrica derivada de la contraseña
        const decryptedList = await Promise.all(
          rawMsgs.map(async (m) => {
            const text = await decryptLocalStorage(m.ciphertext, m.iv, storageKey);
            const sender = String(m.sender_id || '').toLowerCase();
            const isMine = sender === myId || sender === altMyId;
            return {
              id: m.id,
              sender_id: m.sender_id,
              text,
              timestamp: m.timestamp,
              isMine,
            };
          })
        );

        if (isMounted) {
          setMessages(decryptedList);
        }
      } catch (err) {
        console.error("Error al cargar historial local:", err);
      } finally {
        if (isMounted) setLoadingHistory(false);
      }
    };

    loadHistory();

    return () => {
      isMounted = false;
    };
  }, [currentUser?.userId, currentUser?.user, selectedContact?.userId, selectedContact?.id, storageKey]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 2. Escuchar mensajes entrantes en tiempo real mediante WebSocket
  useEffect(() => {
    if (!currentUser?.userId || !storageKey || !e2eKeyPair?.privateKey) return;

    const unsubscribe = socketService.onMessage(async (data) => {
      if (data.type === "incoming_message") {
        const { from, payload, timestamp } = data;

        try {
          const myId = String(currentUser?.userId || currentUser?.user || '').trim().toLowerCase();
          const fromId = String(from || '').trim().toLowerCase();

          // Descifrar el mensaje entrante con la clave privada del receptor y la pública del remitente (E2EE)
          const plaintext = await decryptE2EMessage(
            payload.ciphertext,
            payload.iv,
            payload.senderPublicKey,
            e2eKeyPair.privateKey
          );

          // Cifrar el mensaje simétricamente con storageKey para almacenarlo localmente
          const encLocal = await encryptLocalStorage(plaintext, storageKey);

          // Guardar en la base de datos SQLite del dispositivo
          if (window.api?.saveLocalMessage) {
            await window.api.saveLocalMessage({
              user_id: myId,
              contact_id: fromId,
              sender_id: fromId,
              ciphertext: encLocal.ciphertext,
              iv: encLocal.iv,
              timestamp: timestamp || new Date().toISOString(),
            });
          } else {
            // Fallback para navegador web
            const storageKeyName = `sontar_local_msgs_${myId}_${fromId}`;
            const existing = JSON.parse(localStorage.getItem(storageKeyName) || '[]');
            existing.push({
              id: Date.now(),
              user_id: myId,
              contact_id: fromId,
              sender_id: fromId,
              ciphertext: encLocal.ciphertext,
              iv: encLocal.iv,
              timestamp: timestamp || new Date().toISOString(),
            });
            localStorage.setItem(storageKeyName, JSON.stringify(existing));
          }

          // Si el mensaje recibido pertenece al contacto actualmente abierto en pantalla, añadirlo
          const activeContactId = String(selectedContact?.userId || selectedContact?.id || '').trim().toLowerCase();
          if (activeContactId === fromId) {
            setMessages((prev) => [
              ...prev,
              {
                id: Date.now(),
                sender_id: from,
                text: plaintext,
                timestamp: timestamp || new Date().toISOString(),
                isMine: false,
              },
            ]);
          }
        } catch (decryptErr) {
          console.error("Error al descifrar mensaje E2EE entrante:", decryptErr);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [currentUser?.userId, currentUser?.user, selectedContact?.userId, selectedContact?.id, storageKey, e2eKeyPair]);

  // 3. Enviar mensaje cifrado E2EE al contacto y guardarlo cifrado localmente
  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || sending) return;

    setSending(true);
    setErrorMessage("");

    try {
      const myId = String(currentUser?.userId || currentUser?.user || '').trim().toLowerCase();
      const contactId = String(selectedContact?.userId || selectedContact?.id || '').trim().toLowerCase();
      const recipientTarget = selectedContact.userId || selectedContact.id;

      // a. Obtener la clave pública E2EE del destinatario desde el servidor
      const recipientPubKey = await fetchContactPublicKey(recipientTarget);
      if (!recipientPubKey) {
        setErrorMessage(
          `El contacto '${selectedContact.name}' aún no tiene una clave pública registrada en el servidor. Debe haber iniciado sesión al menos una vez para recibir mensajes E2EE.`
        );
        setSending(false);
        return;
      }

      // b. Cifrar el mensaje con E2EE usando la clave pública del destinatario y la privada del remitente
      const e2ePayload = await encryptE2EMessage(
        text,
        recipientPubKey,
        e2eKeyPair.privateKey,
        e2eKeyPair.publicKeyJwk
      );

      // c. Enviar el paquete cifrado por WebSocket al backend para su enrutamiento
      socketService.sendPrivateMessage({
        to: recipientTarget,
        from: currentUser.userId || currentUser.user,
        payload: e2ePayload,
      });

      // d. Cifrar simétricamente con la contraseña del usuario para guardarlo en la base de datos local
      const encLocal = await encryptLocalStorage(text, storageKey);

      const timestamp = new Date().toISOString();

      if (window.api?.saveLocalMessage) {
        await window.api.saveLocalMessage({
          user_id: myId,
          contact_id: contactId,
          sender_id: myId,
          ciphertext: encLocal.ciphertext,
          iv: encLocal.iv,
          timestamp,
        });
      } else {
        // Fallback para navegador web
        const storageKeyName = `sontar_local_msgs_${myId}_${contactId}`;
        const existing = JSON.parse(localStorage.getItem(storageKeyName) || '[]');
        existing.push({
          id: Date.now(),
          user_id: myId,
          contact_id: contactId,
          sender_id: myId,
          ciphertext: encLocal.ciphertext,
          iv: encLocal.iv,
          timestamp,
        });
        localStorage.setItem(storageKeyName, JSON.stringify(existing));
      }

      // e. Añadir al estado del chat local
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          sender_id: currentUser.userId,
          text,
          timestamp,
          isMine: true,
        },
      ]);

      setInputText("");
    } catch (err) {
      console.error("Error al enviar mensaje:", err);
      setErrorMessage(err.message || "Error al enviar el mensaje.");
    } finally {
      setSending(false);
    }
  };

  const formatTime = (ts) => {
    if (!ts) return "";
    try {
      const date = new Date(ts);
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  return (
    <div className="chat-wrapper">
      {errorMessage && (
        <div className="chat-error-banner">
          {errorMessage}
        </div>
      )}

      <div className="messaging">
        {loadingHistory ? (
          <div className="chat-loading">Descifrando historial de mensajes con tu contraseña...</div>
        ) : messages.length === 0 ? (
          <div className="chat-empty">
            <p>No hay mensajes en esta conversación.</p>
            <span>Los mensajes que envíes se cifrarán con E2EE y se guardarán protegidos en tu dispositivo.</span>
          </div>
        ) : (
          <ul className="messages-list">
            {messages.map((m, index) => (
              <li key={m.id || index} className={`message-bubble ${m.isMine ? "sent" : "received"}`}>
                <div className="message-content">{m.text}</div>
                <span className="message-time">{formatTime(m.timestamp)}</span>
              </li>
            ))}
            <div ref={messagesEndRef} />
          </ul>
        )}
      </div>

      <form className="texting" onSubmit={handleSendMessage}>
        <input
          type="text"
          placeholder={`Escribe un mensaje cifrado para ${selectedContact?.name || "el contacto"}...`}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={sending}
        />
        <button type="submit" disabled={sending || !inputText.trim()}>
          {sending ? "..." : "Enviar"}
        </button>
      </form>
    </div>
  );
}

export default ChatComponent;
