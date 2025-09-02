'use client';
import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../lib/api';
import toast from 'react-hot-toast';

interface TwoFactorSetupProps {
  onComplete: () => void;
}

export default function TwoFactorSetup({ onComplete }: TwoFactorSetupProps) {
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const generateSecret = async () => {
    try {
      setLoading(true);
      const response = await api.post('/auth/2fa/generate');
      setQrCode(response.data.otpauthUrl);
      setSecret(response.data.secret);
      setStep(2);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to generate 2FA secret');
    } finally {
      setLoading(false);
    }
  };

  const verify2FA = async () => {
    try {
      setLoading(true);
      await api.post('/auth/2fa/verify', { token: verificationCode });
      toast.success('2FA enabled successfully!');
      onComplete();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-6 bg-white rounded-lg shadow-md">
      <h2 className="text-2xl font-bold mb-6 text-center">Setup Two-Factor Authentication</h2>

      {step === 1 && (
        <div className="text-center">
          <p className="mb-4 text-gray-600">
            Enhance your account security by enabling two-factor authentication.
          </p>
          <button
            onClick={generateSecret}
            disabled={loading}
            className="bg-green-600 text-white px-6 py-3 rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Start Setup'}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="text-center">
            <p className="mb-4 text-sm text-gray-600">
              Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.)
            </p>
            <div className="bg-white p-4 rounded-lg inline-block">
              <QRCodeSVG value={qrCode} size={200} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Manual Entry Key</label>
            <input
              type="text"
              value={secret}
              readOnly
              className="w-full p-2 border rounded bg-gray-50 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">Verification Code</label>
            <input
              type="text"
              value={verificationCode}
              onChange={(e) => setVerificationCode(e.target.value)}
              className="w-full p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter 6-digit code"
              maxLength={6}
            />
          </div>

          <button
            onClick={verify2FA}
            disabled={loading || verificationCode.length !== 6}
            className="w-full bg-green-600 text-white p-3 rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Verify & Enable 2FA'}
          </button>
        </div>
      )}
    </div>
  );
}