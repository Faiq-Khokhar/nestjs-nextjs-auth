"use client";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import TwoFactorSetup from "./TwoFactorSetup";
import api from "../lib/api";
import toast from "react-hot-toast";
import { startRegistration } from "@simplewebauthn/browser";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [showTwoFactorSetup, setShowTwoFactorSetup] = useState(false);
  const [loading, setLoading] = useState(false);

  const disable2FA = async () => {
    if (!confirm("Are you sure you want to disable 2FA?")) return;

    try {
      setLoading(true);
      await api.post("/auth/2fa/disable");
      toast.success("2FA disabled successfully");
      window.location.reload(); // Refresh to update user state
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to disable 2FA");
    } finally {
      setLoading(false);
    }
  };

  const onAdd = async () => {
    try {
      setLoading(true);
      const { data: options } = await api.post(
        "/auth/webauthn/registration/options"
      );
      const attResp = await startRegistration(options);
      await api.post("/auth/webauthn/registration/verify", attResp);
      toast.success("Passkey added!");
      window.location.reload();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Failed to add passkey");
      console.warn("Add passkey error", e);
    } finally {
      setLoading(false);
    }
  };

  if (showTwoFactorSetup) {
    return (
      <TwoFactorSetup
        onComplete={() => {
          setShowTwoFactorSetup(false);
          window.location.reload();
        }}
      />
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <button
          onClick={logout}
          className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
        >
          Logout
        </button>
      </div>

      <div className="space-y-6">
        {/* User Info */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <h2 className="text-xl font-semibold mb-2">Account Information</h2>
          <p>
            <strong>Email:</strong> {user?.email}
          </p>
          <p>
            <strong>User ID:</strong> {user?.id}
          </p>
        </div>

        {/* Two-Factor Authentication */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <h2 className="text-xl font-semibold mb-4">
            Two-Factor Authentication
          </h2>

          {user?.twoFactorEnabled ? (
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                <span className="text-green-700 font-medium">
                  2FA is enabled
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Your account is protected with two-factor authentication.
              </p>
              <button
                onClick={disable2FA}
                disabled={loading}
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {loading ? "Disabling..." : "Disable 2FA"}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                <span className="text-yellow-700 font-medium">
                  2FA is disabled
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Enable two-factor authentication to add an extra layer of
                security to your account.
              </p>
              <button
                onClick={() => setShowTwoFactorSetup(true)}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
              >
                Enable 2FA
              </button>
            </div>
          )}
          <button
            onClick={onAdd}
            disabled={loading}
            className="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            {loading ? "Adding…" : "Add a Passkey"}
          </button>
        </div>
      </div>
    </div>
  );
}
