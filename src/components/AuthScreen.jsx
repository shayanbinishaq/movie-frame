import React, { useState } from 'react';

export default function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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

    if (mode === 'otp') {
      if (otp.trim().length !== 6) {
        setError('Enter the 6-digit code from your email.');
        return;
      }
      setMode('askChange');
      return;
    }

    if (mode === 'newPassword') {
      if (password.length < 4) {
        setError('New password must be at least 4 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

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
      } else if (mode === 'newPassword') {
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
        setOtp('');
        setPassword('');
        setConfirmPassword('');
        setMode('otp');
        setInfo('A 6-digit code was sent to your email. Check your inbox and spam folder.');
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
          {mode === 'login' && 'Welcome back'}
          {mode === 'register' && 'Create your account'}
          {mode === 'forgot' && 'Forgot password'}
          {mode === 'otp' && 'Enter verification code'}
          {mode === 'askChange' && 'Change password?'}
          {mode === 'newPassword' && 'Set new password'}
        </h1>

        <p className="auth-sub">
          {(mode === 'login' || mode === 'register') &&
            'Sync your movies, anime & shows across your phone and laptop.'}
          {mode === 'forgot' &&
            'Enter your email or username and we will send a 6-digit code.'}
          {mode === 'otp' &&
            'Enter the 6-digit code sent to your email.'}
          {mode === 'askChange' &&
            'Your code is ready. Do you want to change your password now?'}
          {mode === 'newPassword' &&
            'Enter and confirm your new password.'}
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

        {mode === 'askChange' ? (
          <div className="auth-form">
            <button
              type="button"
              className="btn primary block"
              onClick={() => {
                setPassword('');
                setConfirmPassword('');
                switchMode('newPassword');
              }}
            >
              Yes, change password
            </button>
            <button
              type="button"
              className="btn block"
              onClick={() => switchMode('login')}
            >
              No, back to sign in
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            {error && <div className="auth-err">{error}</div>}
            {info && (
              <div
                style={{
                  background: 'rgba(95,211,162,.1)',
                  border: '1px solid rgba(95,211,162,.35)',
                  color: '#9ee8c7',
                  padding: '10px 12px',
                  borderRadius: 10,
                  fontSize: 13,
                }}
              >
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

            {(mode === 'register' || mode === 'forgot') && (
              <div className="field">
                <label>{mode === 'forgot' ? 'Email or username' : 'Email'}</label>
                <input
                  type={mode === 'register' ? 'email' : 'text'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={mode === 'forgot' ? 'you@example.com or shayan' : 'you@example.com'}
                  autoComplete="email"
                  required
                />
              </div>
            )}

            {mode === 'otp' && (
              <div className="field">
                <label>6-digit code</label>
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

            {(mode === 'login' || mode === 'register' || mode === 'newPassword') && (
              <div className="field">
                <label>{mode === 'newPassword' ? 'New password' : 'Password'}</label>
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

            {mode === 'newPassword' && (
              <div className="field">
                <label>Confirm new password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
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
                ? 'Send code'
                : mode === 'otp'
                ? 'Continue'
                : 'Update password & sign in'}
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

            {(mode === 'forgot' || mode === 'otp' || mode === 'newPassword') && (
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
        )}
      </div>
    </div>
  );
}