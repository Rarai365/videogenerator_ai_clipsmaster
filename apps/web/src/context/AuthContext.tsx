import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setAccessToken } from "../lib/apiClient";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN" | "SUPPORT";
}

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<{ devOnlyVerificationToken?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  async function bootstrap() {
    try {
      const res = await api.post<{ user: CurrentUser; accessToken: string }>("/auth/refresh");
      setAccessToken(res.accessToken);
      setUser(res.user);
    } catch {
      setAccessToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void bootstrap();
    // Runs once on mount only - bootstrap() closes over setters that are stable.
  }, []);

  async function login(email: string, password: string) {
    const res = await api.post<{ user: CurrentUser; accessToken: string }>("/auth/login", { email, password });
    setAccessToken(res.accessToken);
    setUser(res.user);
  }

  async function register(email: string, password: string, name: string) {
    return api.post<{ user: CurrentUser; devOnlyVerificationToken?: string }>("/auth/register", {
      email,
      password,
      name,
    });
  }

  async function logout() {
    await api.post("/auth/logout").catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser: bootstrap }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
