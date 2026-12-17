import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Input, PasswordInput } from "../components/FormControls";
import { useToast } from "../components/useToast";
import API_URL from "../services/api";
import { getLocalStorageItem } from "../services/storage";

const panelClass =
  "rounded-3xl border border-zinc-200/80 bg-white/90 shadow-lg shadow-zinc-900/[0.035] ring-1 ring-black/[0.025] transition-colors duration-300 dark:border-zinc-800 dark:bg-zinc-900/90 dark:shadow-black/15 dark:ring-white/[0.025]";

function Profile({ onAccountDeleted, onNameUpdated }) {
  const [profile, setProfile] = useState(null);
  const [nameInput, setNameInput] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [deletedNotifications, setDeletedNotifications] = useState([]);
  const [loadingDeletedNotifications, setLoadingDeletedNotifications] = useState(true);
  const [deletedNotificationsError, setDeletedNotificationsError] = useState("");
  const [nameError, setNameError] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    let active = true;
    const token = getLocalStorageItem("token");

    fetch(`${API_URL}/api/notifications/deleted`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Couldn't load deleted notifications.");
        if (active) {
          setDeletedNotifications(
            Array.isArray(data.notifications) ? data.notifications : []
          );
        }
      })
      .catch((error) => {
        if (active) {
          setDeletedNotificationsError(
            error.message || "Couldn't load deleted notifications."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingDeletedNotifications(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const token = getLocalStorageItem("token");

    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 401) {
            navigate("/login", { replace: true, state: { from: "/profile" } });
          }
          throw new Error(data.message || "Couldn't load your profile.");
        }
        if (active) {
          setProfile(data);
          setNameInput(data.name || data.username || "");
        }
      })
      .catch((error) => {
        if (active) setProfileError(error.message || "Couldn't load your profile.");
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleNameSubmit(event) {
    event.preventDefault();
    setNameError("");
    const name = nameInput.trim();
    if (name.length < 2 || name.length > 40) {
      const message = "Name must be between 2 and 40 characters.";
      setNameError(message);
      toast(message, "error");
      return;
    }

    setSavingName(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/update-name`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getLocalStorageItem("token")}`,
        },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't update your name.");

      const updatedName = data.name || name;
      setProfile((current) => ({
        ...current,
        name: updatedName,
        avatarInitial: updatedName.charAt(0).toUpperCase(),
        remainingNameChanges: data.remainingNameChanges,
      }));
      setNameInput(updatedName);
      onNameUpdated?.(updatedName);
      toast(data.message || "Name updated successfully", "success");
    } catch (error) {
      const message = error.message || "Couldn't update your name.";
      setNameError(message);
      toast(message, "error");
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword.length < 6) {
      const message = "New password must be at least 6 characters.";
      setPasswordError(message);
      toast(message, "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      const message = "New passwords do not match.";
      setPasswordError(message);
      toast(message, "error");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getLocalStorageItem("token")}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't update your password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess(data.message || "Password updated successfully");
      toast("Password updated successfully", "success");
    } catch (error) {
      const message = error.message || "Couldn't update your password.";
      setPasswordError(message);
      toast(message, "error");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleForgotPassword() {
    setSendingResetLink(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: profile.email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't send the password reset link.");
      toast(data.message || "Password reset link sent to your email.", "success");
    } catch (error) {
      toast(error.message || "Couldn't send the password reset link.", "error");
    } finally {
      setSendingResetLink(false);
    }
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();
    setDeleteError("");
    if (!window.confirm("Permanently delete your account and all your uploaded pins? This cannot be undone.")) {
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/account`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getLocalStorageItem("token")}`,
        },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't delete your account.");

      localStorage.removeItem("token");
      localStorage.removeItem("user");
      onAccountDeleted?.();
      toast("Your account has been deleted", "success");
      navigate("/", { replace: true });
    } catch (error) {
      const message = error.message || "Couldn't delete your account.";
      setDeleteError(message);
      toast(message, "error");
    } finally {
      setDeletingAccount(false);
    }
  }

  const joinedDate = profile?.joinedAt
    ? new Date(profile.joinedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "";

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-7">
        <p className="text-sm font-semibold text-red-600">PinSpace</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Your profile</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Manage your account and password.
        </p>
      </header>

      {loadingProfile ? (
        <div className={`${panelClass} p-6 text-sm text-zinc-500 dark:text-zinc-400`} role="status">
          Loading your profile…
        </div>
      ) : profileError ? (
        <Alert>{profileError}</Alert>
      ) : (
        <div className="space-y-6">
          <section className={`${panelClass} p-6 sm:p-8`}>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-4">
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt=""
                    className="size-16 shrink-0 rounded-full bg-zinc-100 object-cover ring-2 ring-red-100 dark:bg-zinc-800 dark:ring-red-950"
                  />
                ) : (
                  <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-red-600 text-2xl font-bold text-white">
                    {profile.avatarInitial || profile.username?.charAt(0).toUpperCase() || "?"}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold">{profile.name || profile.username}</h2>
                  <p className="mt-1 truncate text-sm text-zinc-600 dark:text-zinc-400">{profile.email}</p>
                  {joinedDate && (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-500">Joined {joinedDate}</p>
                  )}
                </div>
              </div>
              <div className="grid flex-1 grid-cols-2 gap-3 sm:max-w-sm sm:ml-auto">
                <div className="rounded-xl bg-zinc-50 p-4 text-center dark:bg-zinc-800/70">
                  <p className="text-2xl font-bold">{profile.totalPins}</p>
                  <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Pins</p>
                </div>
                <div className="rounded-xl bg-zinc-50 p-4 text-center dark:bg-zinc-800/70">
                  <p className="text-2xl font-bold">{profile.totalLikesReceived}</p>
                  <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Likes Received</p>
                </div>
              </div>
            </div>
            <form onSubmit={handleNameSubmit} className="mt-6 border-t border-zinc-100 pt-5 dark:border-zinc-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <Input
                    id="profile-name"
                    label="Edit name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={40}
                    value={nameInput}
                    onChange={(event) => setNameInput(event.target.value)}
                    disabled={savingName || profile.remainingNameChanges === 0}
                    required
                  />
                  <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                    You can only change your name 2 times a day.{" "}
                    {profile.remainingNameChanges !== undefined &&
                      `${profile.remainingNameChanges} changes left today.`}
                  </p>
                </div>
                <Button
                  type="submit"
                  loading={savingName}
                  disabled={profile.remainingNameChanges === 0}
                >
                  Save Name
                </Button>
              </div>
              {nameError && <div className="mt-3"><Alert>{nameError}</Alert></div>}
            </form>
          </section>

          <section className={`${panelClass} p-6 sm:p-8`}>
            <h2 className="text-lg font-bold">Change password</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Choose a new password with at least 6 characters.
            </p>
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              {passwordError && <Alert>{passwordError}</Alert>}
              {passwordSuccess && <Alert type="success">{passwordSuccess}</Alert>}
              <PasswordInput
                id="current-password"
                label="Current Password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
                labelRight={
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={sendingResetLink || !profile.email}
                    className="text-xs font-semibold text-red-600 transition hover:text-red-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60 dark:text-red-400 dark:hover:text-red-300"
                  >
                    {sendingResetLink ? "Sending…" : "Forgot password?"}
                  </button>
                }
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <PasswordInput
                  id="new-password"
                  label="New Password"
                  autoComplete="new-password"
                  minLength={6}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
                <PasswordInput
                  id="confirm-password"
                  label="Confirm New Password"
                  autoComplete="new-password"
                  minLength={6}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" loading={savingPassword}>
                {savingPassword ? "Updating…" : "Update password"}
              </Button>
            </form>
          </section>

          <section className={`${panelClass} p-6 sm:p-8`}>
            <h2 className="text-lg font-bold">Deleted notifications</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Deleted notifications and notifications older than 30 days are kept here for 30 days,
              then removed automatically.
            </p>
            {loadingDeletedNotifications ? (
              <p className="mt-5 text-sm text-zinc-500 dark:text-zinc-400" role="status">
                Loading deleted notifications…
              </p>
            ) : deletedNotificationsError ? (
              <div className="mt-5"><Alert>{deletedNotificationsError}</Alert></div>
            ) : deletedNotifications.length === 0 ? (
              <p className="mt-5 rounded-xl bg-zinc-50 p-4 text-sm text-zinc-500 dark:bg-zinc-800/70 dark:text-zinc-400">
                No deleted notifications.
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-zinc-100 dark:divide-zinc-800">
                {deletedNotifications.map((notification) => {
                  const actorName =
                    notification.actor?.name || notification.actor?.username || "Someone";
                  const pinTitle = notification.pin?.title || "a pin";
                  const isComment = notification.type === "comment";
                  const archivedDate = new Date(notification.deletedAt).toLocaleDateString();

                  return (
                    <li key={notification._id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {actorName.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-5 text-zinc-700 dark:text-zinc-300">
                          <strong className="font-semibold text-zinc-950 dark:text-white">{actorName}</strong>
                          {isComment ? " commented on " : " liked your pin "}
                          <strong className="font-semibold text-zinc-950 dark:text-white">{pinTitle}</strong>
                          {isComment && notification.commentText ? `: ${notification.commentText}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          Moved to history {archivedDate}
                        </p>
                      </div>
                      {notification.pin?.imageUrl && (
                        <img
                          src={notification.pin.imageUrl}
                          alt=""
                          className="size-11 shrink-0 rounded-lg bg-zinc-100 object-cover dark:bg-zinc-800"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-red-200 bg-red-50/70 p-6 shadow-sm transition-colors duration-300 dark:border-red-900/70 dark:bg-red-950/20 sm:p-8">
            <h2 className="text-lg font-bold text-red-800 dark:text-red-300">Danger zone</h2>
            <p className="mt-1 text-sm text-red-800/80 dark:text-red-300/80">
              Deleting your account permanently removes your account and all of your uploaded pins.
              This action cannot be undone.
            </p>
            <form onSubmit={handleDeleteAccount} className="mt-5 space-y-4">
              {deleteError && <Alert>{deleteError}</Alert>}
              <Input
                id="delete-account-password"
                label="Current Password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                required
              />
              <button
                type="submit"
                disabled={deletingAccount}
                className="inline-flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingAccount ? "Deleting account…" : "Delete account"}
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default Profile;
