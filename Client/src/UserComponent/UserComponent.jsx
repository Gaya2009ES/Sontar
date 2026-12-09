import { useState } from "react";
import "./UserComponent.css";

function UserComponent({ currentUser, onLogout }) {
  const [copied, setCopied] = useState(false);

  const userName = currentUser?.name || currentUser?.user || "Usuario";
  const userId = currentUser?.userId || currentUser?.user || currentUser?.id || "";

  const handleCopyId = async () => {
    if (!userId) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(userId));
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = String(userId);
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Error al copiar al portapapeles:", err);
    }
  };

  return (
    <div className="user-container">
      <div
        className={`user-badge ${copied ? "copied" : ""}`}
        onClick={handleCopyId}
        title={userId ? `ID: ${userId} (Haz clic para copiar)` : "Haz clic para copiar ID"}
      >
        <span className="user-status-dot"></span>
        <span className="user-name">
          {copied ? "¡ID Copiado!" : userName}
        </span>
        {!copied && <span className="copy-icon" aria-hidden="true">📋</span>}
      </div>
      {onLogout && (
        <button type="button" className="logout-btn" onClick={onLogout} title="Cerrar sesión">
          Salir
        </button>
      )}
    </div>
  );
}

export default UserComponent;