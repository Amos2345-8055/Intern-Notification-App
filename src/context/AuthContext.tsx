import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {apiRequest, setAuthToken, setOnUnauthorized} from '../api';
import type {User, UserRole} from '../types';

interface BootstrapStatus {
  needsSetup: boolean;
  storageMode: 'mongodb' | 'local-file';
  smtpConfigured: boolean;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  sessionMessage: string;
  bootstrap: BootstrapStatus | null;
  refreshBootstrap: () => Promise<void>;
  updateCurrentUser: (next: User) => void;
  login: (
    email: string,
    password: string,
    options?: {expectedRole?: UserRole; rememberMe?: boolean},
  ) => Promise<void>;
  setupAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    title?: string;
    seedSampleData: boolean;
    sampleInternPassword?: string;
  }) => Promise<void>;
  acceptInvite: (payload: {
    token: string;
    name: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({children}: {children: ReactNode}) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState('');
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setToken(null);
      setUser(null);
      setSessionMessage('Your session expired. Please sign in again.');
    });
    return () => setOnUnauthorized(null);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const status = await apiRequest<BootstrapStatus>('/api/auth/bootstrap-status');
      setBootstrap(status);
    } catch {
      setBootstrap({needsSetup: false, storageMode: 'local-file', smtpConfigured: false});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const updateCurrentUser = useCallback((next: User) => {
    setUser(next);
  }, []);

  const login = useCallback(
    async (
      email: string,
      password: string,
      options?: {expectedRole?: UserRole; rememberMe?: boolean},
    ) => {
      const res = await apiRequest<{token: string; user: User}>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          expectedRole: options?.expectedRole,
          rememberMe: options?.rememberMe,
        }),
      });
      setSessionMessage('');
      setAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
    },
    [],
  );

  const setupAdmin = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      department?: string;
      title?: string;
      seedSampleData: boolean;
      sampleInternPassword?: string;
    }) => {
      const res = await apiRequest<{token: string; user: User}>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionMessage('');
      setAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
      setBootstrap((prev) => (prev ? {...prev, needsSetup: false} : null));
    },
    [],
  );

  const acceptInvite = useCallback(
    async (payload: {token: string; name: string; password: string}) => {
      const res = await apiRequest<{token: string; user: User}>('/api/invitations/accept', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionMessage('');
      setAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
    },
    [],
  );

  const logout = useCallback(() => {
    setSessionMessage('');
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        sessionMessage,
        bootstrap,
        refreshBootstrap,
        updateCurrentUser,
        login,
        setupAdmin,
        acceptInvite,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
