import React, { useState } from 'react';

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint =
        mode === 'login'
          ? '/api/auth/login'
          : mode === 'register'
          ? '/api/auth/register'
          : '/api/auth/reset-password';

      const body =
        mode === 'login'
          ? { username, password }
          : mode === 'register'
          ? { username, password, recoveryCode }
          : { username, recoveryCode, newPassword: password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Request failed');
      } else {
        onAuth(data.token, data.user);
      }
    } catch {
      setError('Could not connect to server');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" />FRAME
        </div>
        <h1>
          {mode === 'login'
            ? 'Welcome back'
            : mode === 'register'
            ? 'Create your account'
            : 'Reset password'}
        </h1>
        <p className="auth-sub">
          {mode === 'reset'
            ? 'Enter your username and recovery code to set a new password.'
            : 'Sync your movies, anime & shows across your phone and laptop.'}
        </p>

        {mode !== 'reset' && (
          <div className="auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'on' : ''}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'on' : ''}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="auth-err">{error}</div>}
          <div className="field">
            <label>Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. shayan"
              autoComplete="username"
              required
            />
          </div>

          {mode === 'reset' && (
            <div className="field">
              <label>Recovery code</label>
              <input
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="Your recovery phrase or code"
                autoComplete="off"
                required
              />
            </div>
          )}

          <div className="field">
            <label>{mode === 'reset' ? 'New password' : 'Password'}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </div>

          {mode === 'register' && (
            <div className="field">
              <label>Recovery code (for forgot password)</label>
              <input
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="e.g. secret phrase or PIN"
                autoComplete="off"
                required
              />
            </div>
          )}

          <button type="submit" className="btn primary block" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'login'
              ? 'Sign in'
              : mode === 'register'
              ? 'Create account'
              : 'Reset password & sign in'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              className="btn ghost sm"
              style={{ justifySelf: 'center', color: 'var(--text2)' }}
              onClick={() => switchMode('reset')}
            >
              Forgot password?
            </button>
          )}

          {mode === 'reset' && (
            <button
              type="button"
              className="btn ghost sm"
              style={{ justifySelf: 'center', color: 'var(--text2)' }}
              onClick={() => switchMode('login')}
            >
              Back to sign in
            </button>
          )}
        </form>
      </div>
    </div>
  );
}