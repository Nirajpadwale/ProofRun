"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEMO_USERS, DemoSessionUser } from "@/lib/types";

interface SessionContextValue {
  user: DemoSessionUser;
  users: DemoSessionUser[];
  switchUser: (userId: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  isSwitching: boolean;
}

const SessionContext = createContext<SessionContextValue>({
  user: DEMO_USERS[0],
  users: DEMO_USERS,
  switchUser: async () => {},
  refreshSession: async () => {},
  isSwitching: false,
});

export function SessionProvider({
  initialUser,
  children,
}: {
  initialUser: DemoSessionUser;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<DemoSessionUser>(initialUser);
  const [users, setUsers] = useState<DemoSessionUser[]>(DEMO_USERS);
  const [isSwitching, setIsSwitching] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.user) setUser(data.user);
      if (Array.isArray(data?.availableUsers) && data.availableUsers.length > 0) {
        setUsers(data.availableUsers);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const switchUser = useCallback(async (userId: string) => {
    setIsSwitching(true);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.user) setUser(data.user);
        await refreshSession();
      }
    } finally {
      setIsSwitching(false);
    }
  }, [refreshSession]);

  return (
    <SessionContext.Provider
      value={{ user, users, switchUser, refreshSession, isSwitching }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
