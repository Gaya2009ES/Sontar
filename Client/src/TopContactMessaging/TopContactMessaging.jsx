import { useState } from "react";
import user from "../assets/user.png";
import "./TopContactMessaging.css";

function TopContactMessaging({ selectedContact }) {
  const [copied, setCopied] = useState(false);

  const handleCopyId = async () => {
    if (!selectedContact?.userId) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(selectedContact.userId));
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = String(selectedContact.userId);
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
    <div className="top-messaging-container">
      <div className="top-contact-info">
        <img src={user} height="55" width="55" alt="user profile" className="top-avatar" />
        <div className="top-contact-text">
          <p className="top-contact-name">
            {selectedContact ? selectedContact.name : "Selecciona un contacto"}
          </p>
          {selectedContact?.userId && (
            <span
              className={`top-contact-phone ${copied ? "copied" : ""}`}
              onClick={handleCopyId}
              title="Haz clic para copiar el ID del contacto"
            >
              {copied ? "✓ ¡ID Copiado!" : `ID: ${selectedContact.userId} 📋`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default TopContactMessaging;