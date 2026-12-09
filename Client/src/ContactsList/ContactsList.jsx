import "./ContactList.css";
import user from "../assets/user.png";

function ContactsList({ contacts = [], selectedContact, onSelectContact }) {
  if (contacts.length === 0) {
    return (
      <div className="container">
        <div className="no-contacts">
          <p>No hay contactos guardados.</p>
          <span>Usa el botón de arriba para añadir tu primer contacto.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <ul className="contacts-list">
        {contacts.map((contact) => {
          const isSelected = selectedContact?.id === contact.id;
          return (
            <li
              key={contact.id}
              className={`contact ${isSelected ? "selected" : ""}`}
              onClick={() => onSelectContact && onSelectContact(contact)}
            >
              <img height="55" width="55" src={user} alt="user pfp" className="contact-avatar" />
              <div className="contact-details">
                <span className="contact-name">{contact.name}</span>
                {contact.userId && <span className="contact-sub">ID: {contact.userId}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default ContactsList;