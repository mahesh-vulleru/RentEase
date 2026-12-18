import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { apiFetch } from '../services/api';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string;
  }) => Promise<void>;
  logout: () => void;
  updateProfileUser: (nextUser: User) => void;
  refreshToken: (nextToken: string) => void;
  demoLoginAs: (role: UserRole) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('rentease_user');
    return saved ? (JSON.parse(saved) as User) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('rentease_token'));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem('rentease_token');
      localStorage.removeItem('rentease_user');
      setToken(null);
      setUser(null);
    };
    window.addEventListener('rentease:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('rentease:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    apiFetch<{ user: User }>('/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        localStorage.setItem('rentease_user', JSON.stringify(res.user));
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem('rentease_token');
        localStorage.removeItem('rentease_user');
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    localStorage.setItem('rentease_token', res.token);
    localStorage.setItem('rentease_user', JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string;
  }) => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    localStorage.setItem('rentease_token', res.token);
    localStorage.setItem('rentease_user', JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
  };

  const logout = () => {
    if (token) {
      void apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    localStorage.removeItem('rentease_token');
    localStorage.removeItem('rentease_user');
    setToken(null);
    setUser(null);
  };

  const updateProfileUser = (nextUser: User) => {
    localStorage.setItem('rentease_user', JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const refreshToken = (nextToken: string) => {
    localStorage.setItem('rentease_token', nextToken);
    setToken(nextToken);
  };

  const demoLoginAs = (role: UserRole) => {
    const demoUser: User = {
      id: `demo-${role}`,
      name: `Demo ${role.charAt(0).toUpperCase() + role.slice(1)}`,
      email: `${role}@rentease.demo`,
      role,
    };
    localStorage.setItem('rentease_user', JSON.stringify(demoUser));
    setUser(demoUser);
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, logout, updateProfileUser, refreshToken, demoLoginAs }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
