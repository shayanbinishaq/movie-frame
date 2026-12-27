import React, { useState } from 'react';

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'verify'
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setInfo('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      let endpoint = '/api/auth/login';
      let body = { username, password };

      if (mode === 'register') {
        endpoint = '/api/auth/register';
        body = { username, email, password };
      } else if (mode === 'forgot') {
        endpoint = '/api/auth/forgot-password';
        body = { email };
      } else if (mode === 'verify') {
        endpoint = '/api/auth/reset-password';
        body = { email, otp, newPassword: password };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Request failed');
      } else if (mode === 'forgot') {
        setPassword('');
        setMode('verify');
        setInfo('A 6-digit OTP was sent to your email. Check your inbox (and spam).');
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
            : mode === 'forgot'
            ? 'Forgot password'
            : 'Enter OTP code'}
        </h1>
        <p className="auth-sub">
          {mode === 'forgot'
            ? 'We will send a 6-digit OTP to your account email.'
            : mode === 'verify'
            ? 'Enter the code from your email and choose a new password.'
            : 'Sync your movies, anime & shows across your phone and laptop.'}
        </p>

        {(mode === 'login' || mode === 'register') && (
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
          {info && (
            <div style={{ background: 'rgba(95,211,162,.1)', border: '1px solid rgba(95,211,162,.35)', color: '#9ee8c7', padding: '10px 12px', borderRadius: 10, fontSize: 13 }}>
              {info}
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="field">
              <label>{mode === 'login' ? 'Username or email' : 'Username'}</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. shayan"
                autoComplete="username"
                required
              />
            </div>
          )}

          {(mode === 'register' || mode === 'forgot' || mode === 'verify') && (
            <div className="field">
              <label>{mode === 'forgot' ? 'Email or username' : 'Email'}</label>
              <input
                type={mode === 'register' ? 'email' : 'text'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
          )}

          {mode === 'verify' && (
            <div className="field">
              <label>6-digit OTP</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                autoComplete="one-time-code"
                required
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="field">
              <label>{mode === 'verify' ? 'New password' : 'Password'}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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
              : mode === 'forgot'
              ? 'Send OTP'
              : 'Reset password & sign in'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              className="btn ghost sm"
              style={{ justifySelf: 'center', color: 'var(--text2)' }}
              onClick={() => switchMode('forgot')}
            >
              Forgot password?
            </button>
          )}

          {(mode === 'forgot' || mode === 'verify') && (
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