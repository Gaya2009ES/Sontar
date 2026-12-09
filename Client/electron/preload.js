const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getContacts: (ownerId) => ipcRenderer.invoke('get-contacts', ownerId),
  addContact: (contact) => ipcRenderer.invoke('add-contact', contact),
  updateContact: (contact) => ipcRenderer.invoke('update-contact', contact),
  deleteContact: (id) => ipcRenderer.invoke('delete-contact', id),
  saveLocalMessage: (msg) => ipcRenderer.invoke('save-local-message', msg),
  getLocalMessages: (userId, contactId, altUserId, altContactId) => 
    ipcRenderer.invoke('get-local-messages', userId, contactId, altUserId, altContactId),
});