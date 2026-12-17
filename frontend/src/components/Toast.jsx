import { useCallback, useEffect, useState } from "react";
import { ToastContext } from "./ToastContext";

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-sm animate-toast-in rounded-2xl border border-white/10 px-4 py-3 text-sm font-medium text-white shadow-2xl backdrop-blur-xl sm:bottom-5 sm:left-auto sm:right-5 sm:mx-0 ${
            toast.type === "error" ? "bg-red-600/95" : "bg-zinc-950/95 dark:bg-zinc-800/95"
          }`}
        >
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}
