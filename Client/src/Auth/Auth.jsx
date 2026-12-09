import { useState } from 'react';
import './Auth.css';
import logo from '../assets/logo.png';
import { loginUser, registerUser } from '../services/authService.js';
import { deriveStorageKey } from '../services/cryptoService.js';

function Auth({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'

  // Estados para Login
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Estados para Register
  const [regUsername, setRegUsername] = useState('');
  const [regUserId, setRegUserId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Errores y estado de carga
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // Validación de formulario de login
  const validateLogin = () => {
    const newErrors = {};
    if (!loginUsername.trim()) {
      newErrors.loginUsername = 'El usuario es obligatorio.';
    } else if (loginUsername.trim().length < 3) {
      newErrors.loginUsername = 'El usuario debe tener al menos 3 caracteres.';
    }

    if (!loginPassword) {
      newErrors.loginPassword = 'La contraseña es obligatoria.';
    } else if (loginPassword.length < 4) {
      newErrors.loginPassword = 'La contraseña debe tener al menos 4 caracteres.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Validación de formulario de registro
  const validateRegister = () => {
    const newErrors = {};

    if (!regUsername.trim()) {
      newErrors.regUsername = 'El nombre de usuario es obligatorio.';
    } else if (regUsername.trim().length < 3) {
      newErrors.regUsername = 'Debe tener al menos 3 caracteres.';
    } else if (!/^[a-zA-Z0-9_]+$/.test(regUsername.trim())) {
      newErrors.regUsername = 'Solo puede contener letras, números y guiones bajos (_).';
    }

    if (regUserId.trim() && !/^[a-zA-Z0-9_-]+$/.test(regUserId.trim())) {
      newErrors.regUserId = 'El ID solo puede contener letras, números, - y _.';
    }

    if (!regPassword) {
      newErrors.regPassword = 'La contraseña es obligatoria.';
    } else if (regPassword.length < 6) {
      newErrors.regPassword = 'La contraseña debe tener al menos 6 caracteres.';
    }

    if (!regConfirmPassword) {
      newErrors.regConfirmPassword = 'Confirma tu contraseña.';
    } else if (regPassword !== regConfirmPassword) {
      newErrors.regConfirmPassword = 'Las contraseñas no coinciden.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSuccessMessage('');

    if (!validateLogin()) return;

    try {
      setLoading(true);
      const result = await loginUser({
        user: loginUsername,
        password: loginPassword,
      });

      // El nombre de usuario introducido al login es la base canónica para la derivación de clave
      const canonicalUser = loginUsername.trim().toLowerCase();
      const finalUserId = result.userId || result.id || canonicalUser;

      // Derivar clave de cifrado simétrico para almacenamiento local a partir de la contraseña
      const storageKey = await deriveStorageKey(loginPassword, canonicalUser);

      // Guardar información del usuario
      const userData = {
        name: result.name || loginUsername.trim(),
        user: canonicalUser,
        token: result.token || null,
        userId: finalUserId,
      };

      setLoginPassword('');

      if (onLoginSuccess) {
        onLoginSuccess(userData, storageKey);
      }
    } catch (err) {
      setServerError(err.message || 'Error al iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setSuccessMessage('');

    if (!validateRegister()) return;

    try {
      setLoading(true);
      await registerUser({
        user: regUsername,
        password: regPassword,
        userId: regUserId,
      });

      setSuccessMessage('¡Cuenta creada correctamente! Ahora puedes iniciar sesión.');
      // Pre-rellenar usuario en login y cambiar a pestaña login
      setLoginUsername(regUsername.trim());
      setLoginPassword('');
      setRegPassword('');
      setRegConfirmPassword('');
      setMode('login');
      setErrors({});
    } catch (err) {
      setServerError(err.message || 'Error al registrar la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setErrors({});
    setServerError('');
    setSuccessMessage('');
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        {/* Cabecera / Logo */}
        <div className="auth-header">
          <img src={logo} alt="Sontar logo" className="auth-logo" width={90} height={90} />
          <h1 className="auth-title">Sontar</h1>
          <p className="auth-subtitle">Mensajería instantánea privada</p>
        </div>

        {/* Selector de pestañas */}
        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Crear Cuenta
          </button>
        </div>

        {/* Mensajes de servidor */}
        {serverError && <div className="auth-alert error">{serverError}</div>}
        {successMessage && <div className="auth-alert success">{successMessage}</div>}

        {/* Formulario de Login */}
        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="auth-form" noValidate>
            <div className="auth-field">
              <label htmlFor="login-username">Usuario</label>
              <input
                id="login-username"
                type="text"
                placeholder="Ingresa tu usuario"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                autoComplete="username"
              />
              {errors.loginUsername && (
                <span className="field-error">{errors.loginUsername}</span>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="login-password">Contraseña</label>
              <input
                id="login-password"
                type="password"
                placeholder="Ingresa tu contraseña"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                autoComplete="current-password"
              />
              {errors.loginPassword && (
                <span className="field-error">{errors.loginPassword}</span>
              )}
            </div>

            <button type="submit" className="auth-btn-primary" disabled={loading}>
              {loading ? 'Comprobando credenciales...' : 'Entrar a Sontar'}
            </button>
          </form>
        ) : (
          /* Formulario de Register */
          <form onSubmit={handleRegisterSubmit} className="auth-form" noValidate>
            <div className="auth-field">
              <label htmlFor="reg-username">Nombre de Usuario *</label>
              <input
                id="reg-username"
                type="text"
                placeholder="Ej. alex_01"
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                autoComplete="username"
              />
              {errors.regUsername && (
                <span className="field-error">{errors.regUsername}</span>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="reg-userid">ID de Usuario (opcional)</label>
              <input
                id="reg-userid"
                type="text"
                placeholder="Ej. 101 o usr_alex (vacío = igual a usuario)"
                value={regUserId}
                onChange={(e) => setRegUserId(e.target.value)}
              />
              {errors.regUserId && (
                <span className="field-error">{errors.regUserId}</span>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="reg-password">Contraseña *</label>
              <input
                id="reg-password"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                autoComplete="new-password"
              />
              {errors.regPassword && (
                <span className="field-error">{errors.regPassword}</span>
              )}
            </div>

            <div className="auth-field">
              <label htmlFor="reg-confirm-password">Confirmar Contraseña *</label>
              <input
                id="reg-confirm-password"
                type="password"
                placeholder="Repite tu contraseña"
                value={regConfirmPassword}
                onChange={(e) => setRegConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
              {errors.regConfirmPassword && (
                <span className="field-error">{errors.regConfirmPassword}</span>
              )}
            </div>

            <button type="submit" className="auth-btn-primary" disabled={loading}>
              {loading ? 'Creando cuenta...' : 'Registrarse'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default Auth;
