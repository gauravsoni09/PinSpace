import { useEffect, useState } from "react";
import API_URL from "../services/api";

const SESSION_KEY = "pinspace_admin_password";

function readAdminSession() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || "";
  } catch {
    return "";
  }
}

function Admin() {
  const [password, setPassword] = useState(readAdminSession);
  const [passwordInput, setPasswordInput] = useState("");
  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(Boolean(password));
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!password) return undefined;

    let active = true;
    fetch(`${API_URL}/api/pins`)
      .then(async (res) => {
        const data = await res.json().catch(() => []);
        if (!res.ok) throw new Error(data.message || "Couldn't load pins");
        if (active) setPins(Array.isArray(data) ? data : []);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message || "Couldn't load pins");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [password, reloadKey]);

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const res = await fetch(`${API_URL}/api/pins/admin/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Invalid admin password");

      try {
        sessionStorage.setItem(SESSION_KEY, passwordInput);
      } catch {
        throw new Error("Couldn't save the admin session in this browser.");
      }

      setLoading(true);
      setPassword(passwordInput);
      setPasswordInput("");
      setError("");
    } catch (loginError) {
      setError(loginError.message || "Couldn't verify the admin password.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogout() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      setError("Couldn't clear the admin session. Close this tab to end it.");
      return;
    }

    setPassword("");
    setPins([]);
    setError("");
  }

  async function handleDelete(pin) {
    if (!window.confirm(`Delete "${pin.title}"? This cannot be undone.`)) return;

    const originalIndex = pins.findIndex((item) => item._id === pin._id);
    setPins((current) => current.filter((item) => item._id !== pin._id));
    setDeletingId(pin._id);
    setError("");

    try {
      const res = await fetch(`${API_URL}/api/pins/admin/${pin._id}`, {
        method: "DELETE",
        headers: { "x-admin-password": password },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't delete this pin");
    } catch (deleteError) {
      setPins((current) => {
        if (current.some((item) => item._id === pin._id)) return current;
        const restored = [...current];
        restored.splice(Math.min(originalIndex, restored.length), 0, pin);
        return restored;
      });
      setError(deleteError.message || "Couldn't delete this pin");
    } finally {
      setDeletingId(null);
    }
  }

  const panelClass =
    "rounded-3xl border border-zinc-200/80 bg-white/90 shadow-lg shadow-zinc-900/[0.035] ring-1 ring-black/[0.025] dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-black/15 dark:ring-white/[0.025]";
  const inputClass =
    "min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
      {!password ? (
        <section className={`${panelClass} mx-auto max-w-md p-6 sm:p-8`}>
          <div className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-red-100 text-xl dark:bg-red-950">
            🔒
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Admin panel</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Enter the admin password to manage community pins.
          </p>
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <label htmlFor="admin-password" className="sr-only">
              Admin password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={passwordInput}
              onChange={(event) => setPasswordInput(event.target.value)}
              placeholder="Admin password"
              className={inputClass}
            />
            {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Verifying…" : "Unlock admin panel"}
            </button>
          </form>
        </section>
      ) : (
        <>
          <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-red-600">PinSpace</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight">Admin panel</h1>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Review and remove any community pin.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-10 rounded-full border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-red-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Logout
            </button>
          </header>

          {error && (
            <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          {loading ? (
            <p className="py-16 text-center text-sm text-zinc-500 dark:text-zinc-400">Loading pins…</p>
          ) : error && pins.length === 0 ? (
            <div className={`${panelClass} px-4 py-10 text-center`}>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Pins could not be loaded.</p>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setLoading(true);
                  setReloadKey((key) => key + 1);
                }}
                className="mt-4 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Try again
              </button>
            </div>
          ) : pins.length === 0 ? (
            <div className={`${panelClass} px-4 py-16 text-center`}>
              <p className="text-lg font-semibold">No pins to manage</p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">All clear for now.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pins.map((pin) => {
                const owner =
                  pin.createdBy && typeof pin.createdBy === "object" ? pin.createdBy : null;
                const ownerName = owner?.username || owner?.name || "Unknown uploader";
                const ownerId = owner?._id || owner?.id || pin.createdBy || "Unknown ID";

                return (
                  <article key={pin._id} className={`${panelClass} overflow-hidden`}>
                    <img
                      src={pin.imageUrl}
                      alt={pin.title || "Pin"}
                      loading="lazy"
                      className="h-52 w-full bg-zinc-100 object-cover dark:bg-zinc-800"
                    />
                    <div className="p-4">
                      <h2 className="truncate font-semibold">{pin.title || "Untitled pin"}</h2>
                      <p className="mt-1 truncate text-sm text-zinc-600 dark:text-zinc-400">{ownerName}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-500">
                        ID: {String(ownerId)}
                      </p>
                      <button
                        type="button"
                        disabled={Boolean(deletingId)}
                        onClick={() => handleDelete(pin)}
                        className="mt-4 w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {deletingId === pin._id ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default Admin;
