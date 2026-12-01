// ============================================================
// Auth Context — accounts live on the server
// ============================================================

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { request } from '../services/api';
import { CURRENT_USER_ID_KEY, DEMO_MODE, SESSION_EXPIRED_EVENT } from '../services/config';
import { derivePasswordKey } from '../services/passwordKey';

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: 'user' | 'admin';
  createdAt: string;
}

type AuthResult = Promise<{ success: boolean; error?: string }>;

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => AuthResult;
  signup: (name: string, email: string, password: string) => AuthResult;
  logout: () => void;
}

const DEMO_USER_KEY = 'mun_debate_auth_v1';
// Earlier versions kept accounts, with readable passwords, in the browser.
const OLD_ACCOUNTS_KEY = 'mun_debate_users_v1';

function readDemoUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(DEMO_USER_KEY) || 'null') as User | null;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => (DEMO_MODE ? readDemoUser() : null));
  const [isLoading, setIsLoading] = useState(!DEMO_MODE);

  // Restore the session on mount
  useEffect(() => {
    try {
      localStorage.removeItem(OLD_ACCOUNTS_KEY);
      if (!DEMO_MODE) localStorage.removeItem(DEMO_USER_KEY);
    } catch {
      // storage blocked: there is nothing to clean up
    }
    if (DEMO_MODE) return;
    request<{ data: User }>('/auth/me')
      .then(res => setUser(res.data))
      .catch(() => setUser(null))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    const expire = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, expire);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire);
  }, []);

  const signIn = useCallback(async (path: 'login' | 'signup', fields: { name?: string; email: string; password: string }): AuthResult => {
    try {
      let signedIn: User;
      if (DEMO_MODE) {
        // No password is checked or stored: the demo's data never leaves this browser.
        const email = fields.email.toLowerCase();
        signedIn = { id: `demo_${email}`, name: fields.name || email.split('@')[0], email, role: 'admin', createdAt: new Date().toISOString() };
        // Set before the state update so the demo store reads the right user's data
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(signedIn));
        localStorage.setItem(CURRENT_USER_ID_KEY, signedIn.id);
      } else {
        const { password, ...profile } = fields;
        const body = JSON.stringify({ ...profile, passwordKey: await derivePasswordKey(password, profile.email) });
        signedIn = (await request<{ data: User }>(`/auth/${path}`, { method: 'POST', body })).data;
      }
      setUser(signedIn);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Sign-in failed.' };
    }
  }, []);

  const login = useCallback((email: string, password: string) => signIn('login', { email, password }), [signIn]);
  const signup = useCallback((name: string, email: string, password: string) => signIn('signup', { name, email, password }), [signIn]);

  const logout = useCallback(async () => {
    if (DEMO_MODE) {
      localStorage.removeItem(DEMO_USER_KEY);
      localStorage.removeItem(CURRENT_USER_ID_KEY);
    } else {
      try {
        await request('/auth/logout', { method: 'POST' });
      } catch {
        window.alert('Could not reach the server, so you are still signed in. Please try again.');
        return;
      }
    }
    setUser(null);
  }, []);

  const value = useMemo(() => ({
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    signup,
    logout,
  }), [user, isLoading, login, signup, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
