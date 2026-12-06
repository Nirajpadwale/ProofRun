"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import {
  AlertTriangleOutlineIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  CloseThinIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";

type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  addToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  addToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const variantClasses: Record<ToastVariant, string> = {
    success: "border-green-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5",
    error: "border-red-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5",
    warning: "border-amber-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5",
    info: "border-blue-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5",
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed top-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 sm:right-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`animate-fade-slide pointer-events-auto flex items-start gap-3 rounded-xl border p-4 ${variantClasses[toast.variant]}`}
          >
            <div className="mt-0.5 shrink-0">
              {toast.variant === "success" && (
                <CheckCircleOutlineIcon className="h-4 w-4 text-[#16A34A]" />
              )}
              {toast.variant === "error" && (
                <BanShieldIcon className="h-4 w-4 text-[#DC2626]" />
              )}
              {toast.variant === "warning" && (
                <AlertTriangleOutlineIcon className="h-4 w-4 text-[#F59E0B]" />
              )}
              {toast.variant === "info" && (
                <VerifyPulseIcon className="h-4 w-4 text-[#2563EB]" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <CloseThinIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
