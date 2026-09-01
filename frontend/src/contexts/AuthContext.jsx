/* eslint-disable react-refresh/only-export-components -- provider and hook ship together */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as authApi from '../api/auth';
import { UNAUTHORIZED_EVENT, clearToken, getToken, setToken } from '../api/client';
import { ROLES } from '../utils/constants';
import { entityId } from '../utils/complaint';

const AuthContext = createContext(null);

/** Where each role lands after signing in. */
export function homePathForRole(role) {
  if (role === ROLES.ADMIN) return '/admin/dashboard';
  if (role === ROLES.OFFICER) return '/officer/dashboard';
  return '/home';
}

function unwrapUser(payload) {
  if (!payload) return null;
  return payload.user || payload;
}

export function AuthProvider({ children }) {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUser] = useState(null);
  // `loading` stays true until we know whether the stored token is still valid.
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  /* ---------------------------------------------------------- bootstrap */
  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);

    authApi
      .me()
      .then((data) => {
        if (!cancelled) setUser(unwrapUser(data));
      })
      .catch(() => {
        // A 401 is already handled by the axios interceptor; anything else here
        // means the token is unusable, so drop it rather than half-signing in.
        if (!cancelled) {
          clearToken();
          setTokenState(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  /* -------------------------------- react to interceptor-level sign-out */
  useEffect(() => {
    function onUnauthorized() {
      setTokenState(null);
      setUser(null);
      setLoading(false);
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  /* ------------------------------------------------------------ actions */
  const applySession = useCallback((data) => {
    const nextUser = unwrapUser(data);
    if (data?.token) {
      setToken(data.token);
      setTokenState(data.token);
    }
    setUser(nextUser);
    setLoading(false);
    return nextUser;
  }, []);

  const login = useCallback(
    async (credentials) => applySession(await authApi.login(credentials)),
    [applySession],
  );

  const register = useCallback(
    async (details) => applySession(await authApi.register(details)),
    [applySession],
  );

  const logout = useCallback(() => {
    clearToken();
    setTokenState(null);
    setUser(null);
    setLoading(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await authApi.me();
    const nextUser = unwrapUser(data);
    setUser(nextUser);
    return nextUser;
  }, []);

  const value = useMemo(() => {
    const role = user?.role || null;
    return {
      token,
      user,
      role,
      userId: entityId(user),
      departmentId: entityId(user?.department || user?.departmentId),
      department: typeof user?.department === 'object' ? user.department : null,
      loading,
      isAuthenticated: Boolean(token && user),
      isCitizen: role === ROLES.CITIZEN,
      isOfficer: role === ROLES.OFFICER,
      isAdmin: role === ROLES.ADMIN,
      isStaff: role === ROLES.OFFICER || role === ROLES.ADMIN,
      hasRole: (...roles) => roles.flat().includes(role),
      homePath: homePathForRole(role),
      login,
      register,
      logout,
      refreshUser,
    };
  }, [token, user, loading, login, register, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

export default AuthContext;
