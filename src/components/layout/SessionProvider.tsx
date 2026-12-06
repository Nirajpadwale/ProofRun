"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SessionUser } from "@/lib/types";

interface SessionContextValue {
  user: SessionUser | null;
  users: SessionUser[];
  refreshSession: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue>({
  user: null,
  users: [],
  refreshSession: async () => {},
});

export function SessionProvider({
  initialUser,
  children,
}: {
  initialUser: SessionUser | null;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [users, setUsers] = useState<SessionUser[]>(initialUser ? [initialUser] : []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data?.user ?? null);
      if (Array.isArray(data?.availableUsers)) {
        setUsers(data.availableUsers);
      } else {
        setUsers([]);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setUser(data?.user ?? null);
        setUsers(Array.isArray(data?.availableUsers) ? data.availableUsers : []);
      })
      .catch(() => {
        // ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SessionContext.Provider value={{ user, users, refreshSession }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
