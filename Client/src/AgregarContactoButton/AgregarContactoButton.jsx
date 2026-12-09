import { useState } from 'react';
import './AgregarContactoButton.css';

function AgregarContacto({ currentUser, onContactAdded }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleOpen = () => {
    setName('');
    setUserId('');
    setError('');
    setIsOpen(true);
  };

  const handleClose = () => {
    if (loading) return;
    setIsOpen(false);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('El nombre del contacto es obligatorio.');
      return;
    }
    if (!userId.trim()) {
      setError('El ID de usuario es obligatorio.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const contactData = {
        name: name.trim(),
        userId: userId.trim(),
        owner_id: currentUser?.userId || currentUser?.user || '',
      };

      let createdContact;
      if (window.api?.addContact) {
        createdContact = await window.api.addContact(contactData);
      } else {
        // Fallback para navegador web
        createdContact = { id: Date.now(), ...contactData };
        const key = `sontar_contacts_${String(currentUser?.userId || currentUser?.user || 'default').toLowerCase()}`;
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        list.push(createdContact);
        localStorage.setItem(key, JSON.stringify(list));
      }

      if (onContactAdded) {
        onContactAdded(createdContact);
      }

      setIsOpen(false);
    } catch (err) {
      console.error('Error al guardar contacto:', err);
      setError('Hubo un error al guardar el contacto en la base de datos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="container">
        <button type="button" className="agregar-contacto" onClick={handleOpen}>
          + Agregar Contacto
        </button>
      </div>

      {isOpen && (
        <div className="modal-overlay" onClick={handleClose}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Nuevo Contacto</h2>
              <button type="button" className="close-btn" onClick={handleClose}>
                &times;
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              {error && <div className="form-error">{error}</div>}

              <div className="form-group">
                <label htmlFor="contact-name">Nombre *</label>
                <input
                  id="contact-name"
                  type="text"
                  placeholder="Ej. Juan Pérez"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label htmlFor="contact-userid">ID de Usuario *</label>
                <input
                  id="contact-userid"
                  type="text"
                  placeholder="Ej. 102 o usr_juan"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={handleClose}
                  disabled={loading}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={loading}
                >
                  {loading ? 'Guardando...' : 'Guardar Contacto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default AgregarContacto;