"use client";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import api from "../lib/api";
import { startAuthentication } from "@simplewebauthn/browser";
import toast from "react-hot-toast";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [showTwoFactor, setShowTwoFactor] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const success = await login(email, password, twoFactorCode);

    if (!success && !showTwoFactor) {
      // Check if we need 2FA
      setShowTwoFactor(true);
    }

    setLoading(false);
  };

  const [passkeyLoading, setPasskeyLoading] = useState(false);

  const handlePasskeyLogin = async () => {
    if (!email) {
      toast.error("Enter your email first");
      return;
    }
    setPasskeyLoading(true);
    try {
      // 1) get options
      const { data: options } = await api.post("/auth/webauthn/login/options", {
        email,
      });
      // 2) browser ceremony
      const assertionResp = await startAuthentication(options);
      // Attach email so backend can find the user/credential
      const { data } = await api.post("/auth/webauthn/login/verify", {
        ...assertionResp,
        email,
      });
      localStorage.setItem("token", data.access_token);
      window.location.reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Passkey sign-in failed");
    } finally {
      setPasskeyLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-2">Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-sm font-medium mb-2">Password</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          required
        />
      </div>
      {showTwoFactor && (
        <div>
          <label className="block text-sm font-medium mb-2">2FA Code</label>
          <input
            type="text"
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value)}
            className="w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter 6-digit code"
            maxLength={6}
          />
        </div>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 text-white p-3 rounded-lg hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? "Signing in..." : "Sign In"}
      </button>
      <button
        type="button"
        onClick={handlePasskeyLogin}
        disabled={passkeyLoading || !email}
        className="w-full bg-black text-white p-3 rounded-lg hover:opacity-90 disabled:opacity-50"
      >
        {passkeyLoading ? "Signing in…" : "Sign in with Passkey"}
      </button>
    </form>
  );
}
