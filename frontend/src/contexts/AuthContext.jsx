import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearTokens, getTokens, setTokens } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const { access, refresh } = getTokens();
    if (!access && !refresh) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await apiRequest('/auth/eu/');
      setUser(me);
      return me;
    } catch {
      clearTokens();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, []);

  const login = useCallback(async (email, senha) => {
    const tokens = await apiRequest(
      '/auth/login/',
      {
        method: 'POST',
        auth: false,
        body: { username: email.trim().toLowerCase(), password: senha },
      },
      false
    );
    setTokens(tokens.access, tokens.refresh);
    const me = await apiRequest('/auth/eu/');
    setUser(me);
    return me;
  }, []);

  const register = useCallback(
    async (nome, email, senha) => {
      await apiRequest(
        '/auth/cadastro/',
        {
          method: 'POST',
          auth: false,
          body: { nome, email, senha },
        },
        false
      );
      return login(email, senha);
    },
    [login]
  );

  const updateProfile = useCallback(async (nome) => {
    const updated = await apiRequest('/auth/eu/', {
      method: 'PATCH',
      body: { nome },
    });
    setUser(updated);
    return updated;
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: Boolean(user?.is_staff),
        login,
        register,
        updateProfile,
        logout,
        reloadUser: loadUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
