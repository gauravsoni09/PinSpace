import { useState } from "react";
import { Link } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function ForgotPassword({ darkMode }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage("");
    setError("");
    setSending(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (res.ok) {
        setMessage(data.message);
        setEmail("");
      } else {
        setError(data.message || "Failed to send reset link");
      }
    } catch (err) {
      setError("Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 ${
        darkMode ? "bg-gray-950" : "bg-gray-100"
      }`}
    >
      <div
        className={`p-8 rounded-2xl shadow-md w-full max-w-md border ${
          darkMode
            ? "bg-gray-900 border-gray-800 text-gray-100"
            : "bg-white border-transparent text-gray-800"
        }`}
      >
        <h2 className="text-2xl font-bold text-center mb-2">Forgot Password</h2>
        <p
          className={`text-sm text-center mb-6 ${
            darkMode ? "text-gray-400" : "text-gray-600"
          }`}
        >
          Enter your registered email and we'll send you a reset link.
        </p>

        {message && (
          <p className="text-green-500 text-sm mb-4 text-center font-medium">
            {message}
          </p>
        )}
        {error && (
          <p className="text-red-500 text-sm mb-4 text-center">{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            placeholder="Registered Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 ${
              darkMode
                ? "bg-gray-800 border-gray-700 text-white placeholder-gray-400"
                : "bg-white border-gray-300 text-gray-900"
            }`}
          />

          <button
            type="submit"
            disabled={sending}
            className="w-full bg-red-600 text-white py-2 rounded-lg font-semibold hover:bg-red-700 transition disabled:opacity-60 cursor-pointer"
          >
            {sending ? "Sending Link..." : "Send Reset Link"}
          </button>
        </form>

        <p
          className={`text-sm text-center mt-4 ${
            darkMode ? "text-gray-400" : "text-gray-600"
          }`}
        >
          Remembered your password?{" "}
          <Link
            to="/login"
            className="text-red-500 font-semibold hover:underline"
          >
            Back to Login
          </Link>
        </p>
      </div>
    </div>
  );
}

export default ForgotPassword;