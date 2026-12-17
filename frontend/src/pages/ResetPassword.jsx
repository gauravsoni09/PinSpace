import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { PasswordInput, Button, Alert } from "../components/FormControls";
import API_URL from "../services/api";

function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const mismatch = confirmPassword && password !== confirmPassword;

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/reset-password/${token}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage((data.message || "Password updated.") + " Redirecting to log in…");
        setTimeout(() => navigate("/login"), 2000);
      } else {
        setError(data.message || "This reset link is invalid or has expired.");
      }
    } catch {
      setError("Couldn't reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Use at least 6 characters."
      footer={
        <Link to="/login" className="font-semibold text-red-600 hover:underline">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {message && <Alert type="success">{message}</Alert>}
        {error && <Alert>{error}</Alert>}
        <PasswordInput
          id="new-password"
          label="New password"
          autoComplete="new-password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div>
          <PasswordInput
            id="confirm-password"
            label="Confirm new password"
            autoComplete="new-password"
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          {mismatch && <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">Passwords don't match yet.</p>}
        </div>
        <Button type="submit" loading={loading} disabled={!!message} className="w-full">
          {loading ? "Updating…" : "Update password"}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default ResetPassword;