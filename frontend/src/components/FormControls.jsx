import { useState } from "react";

const inputClassName =
  "block min-h-11 w-full rounded-xl border border-zinc-300/90 bg-white px-3.5 py-2.5 text-sm text-zinc-900 shadow-sm shadow-zinc-900/[0.025] placeholder:text-zinc-400 transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-950/70 dark:text-zinc-100 dark:shadow-black/10";

export function Input({ id, label, labelRight, className = "", ...props }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {label}
        </label>
        {labelRight}
      </div>
      <input id={id} className={`${inputClassName} ${className}`} {...props} />
    </div>
  );
}

export function PasswordInput({ id, label, labelRight, className = "", ...props }) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {label}
        </label>
        {labelRight}
      </div>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          className={`${inputClassName} pr-16 ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-3 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

export function Button({ loading = false, disabled = false, className = "", children, ...props }) {
  return (
    <button
      disabled={loading || disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl bg-linear-to-r from-red-600 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-600/15 transition duration-200 hover:-translate-y-0.5 hover:from-red-700 hover:to-rose-700 hover:shadow-lg hover:shadow-red-600/20 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Alert({ type = "error", children }) {
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`wrap-break-word rounded-xl border px-3.5 py-3 text-sm ${
        type === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
          : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      }`}
    >
      {children}
    </div>
  );
}
