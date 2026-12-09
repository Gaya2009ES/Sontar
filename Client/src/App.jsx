import { useState, useEffect } from "react";
import Auth from "./Auth/Auth.jsx";
import AgregarContacto from "./AgregarContactoButton/AgregarContactoButton.jsx";
import ContactsList from "./ContactsList/ContactsList.jsx";
import UserComponent from "./UserComponent/UserComponent.jsx";
import TopContactMessaging from "./TopContactMessaging/TopContactMessaging.jsx";
import ChatComponent from "./ChatComponent/ChatComponent.jsx";
import { 
  loadOrGenerateE2EKeys, 
  saveUserSession, 
  restoreUserSession, 
  clearUserSession 
} from "./services/cryptoService.js";
import { socketService } from "./services/socketService.js";
import './index.css';
import logo from "./assets/logo.png";

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [storageKey, setStorageKey] = useState(null);
  const [e2eKeyPair, setE2eKeyPair] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const [contacts, setContacts] = useState([]);
  const [selectedContact, setSelectedContact] = useState(null);

  // 1. Restaurar sesión automáticamente al recargar la página (F5)
  useEffect(() => {
    let isMounted = true;

    const initSession = async () => {
      try {
        const session = await restoreUserSession();
        if (session && isMounted) {
          setCurrentUser(session.userData);
          setStorageKey(session.storageKey);

          const keys = await loadOrGenerateE2EKeys(session.userData.userId, session.storageKey, session.userData.token);
          if (isMounted) {
            setE2eKeyPair(keys);
          }
          socketService.connect(session.userData.userId, session.userData.token);
        }
      } catch (err) {
        console.error("Error al restaurar sesión:", err);
      } finally {
        if (isMounted) {
          setLoadingSession(false);
        }
      }
    };

    initSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Cargar contactos cuando hay un usuario activo
  useEffect(() => {
    if (!currentUser) return;

    let isMounted = true;
    const currentOwnerId = currentUser.userId || currentUser.user;

    const loadContacts = async () => {
      try {
        if (window.api?.getContacts) {
          const loadedContacts = await window.api.getContacts(currentOwnerId);
          if (isMounted) {
            setContacts(loadedContacts);
          }
        } else {
          // Fallback para cuando se prueba en navegador web fuera de Electron
          const key = `sontar_contacts_${String(currentOwnerId).toLowerCase()}`;
          const localSaved = JSON.parse(localStorage.getItem(key) || '[]');
          if (isMounted) {
            setContacts(localSaved);
          }
        }
      } catch (error) {
        console.error("Error al obtener contactos:", error);
      }
    };

    loadContacts();

    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const handleLoginSuccess = async (userData, key) => {
    setCurrentUser(userData);
    setStorageKey(key);

    try {
      // Guardar sesión para sobrevivir a recargas de página (F5)
      await saveUserSession(userData, key);

      // Cargar o generar claves E2EE del usuario
      const keys = await loadOrGenerateE2EKeys(userData.userId, key, userData.token);
      setE2eKeyPair(keys);

      // Conectar al servidor de mensajería WebSocket
      socketService.connect(userData.userId, userData.token);
    } catch (err) {
      console.error("Error al inicializar claves E2EE o socket:", err);
    }
  };

  const handleLogout = () => {
    socketService.disconnect();
    clearUserSession();
    setCurrentUser(null);
    setStorageKey(null);
    setE2eKeyPair(null);
    setSelectedContact(null);
  };

  const handleContactAdded = (newContact) => {
    setContacts((prev) => [...prev, newContact]);
    setSelectedContact((prev) => prev || newContact);
  };

  // Si está comprobando si hay sesión guardada, mostrar pantalla neutra
  if (loadingSession) {
    return <div style={{ backgroundColor: "#0F172A", width: "100vw", height: "100vh" }} />;
  }

  // Si no hay sesión iniciada, mostrar Login / Registro
  if (!currentUser || !storageKey) {
    return <Auth onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="app-container">
      {/* Left Side */}
      <div className="left-side">
        <div className="top-container">
          <img src={logo} alt="Sontar logo" width={125} height={125} /> 
          <h1 className="sontar-title">Sontar</h1>
          <UserComponent currentUser={currentUser} onLogout={handleLogout} />
        </div>
        <AgregarContacto currentUser={currentUser} onContactAdded={handleContactAdded} />
        <ContactsList 
          contacts={contacts} 
          selectedContact={selectedContact} 
          onSelectContact={setSelectedContact} 
        />
      </div>
      {/* Right Side */}
      <div className="right-side">
        {selectedContact ? (
          <>
            <TopContactMessaging selectedContact={selectedContact} />
            <ChatComponent 
              currentUser={currentUser}
              selectedContact={selectedContact}
              storageKey={storageKey}
              e2eKeyPair={e2eKeyPair}
            />
          </>
        ) : (
          <div className="no-chat-selected">
            <img src={logo} alt="Sontar logo" className="placeholder-logo" width={110} height={110} />
            <h2>Sontar Mensajería</h2>
            <p>Selecciona un contacto de la lista para iniciar o ver la conversación cifrada.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
