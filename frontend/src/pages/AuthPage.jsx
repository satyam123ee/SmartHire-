import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, getToken, saveSession } from '../api';
import { LogoMark } from '../icons';

export default function AuthPage({ mode }) {
  const navigate = useNavigate();
  const isRegister = mode === 'register';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  if (getToken()) return <Navigate to="/" replace />;

  const onChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const path = isRegister ? '/api/auth/register' : '/api/auth/login';
      const body = isRegister
        ? form
        : { email: form.email, password: form.password };
      const data = await api(path, { method: 'POST', body, auth: false });
      saveSession(data.token, data.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="auth-screen">
      <main id="main" className="auth-card">
        <div className="brand brand-lg">
          <LogoMark />
          <span>SmartHire</span>
        </div>
        <h1>{isRegister ? 'Create your tracker' : 'Welcome back'}</h1>
        <p className="lede">
          Keep every application in one place and score your resume against the job description.
        </p>
        <form onSubmit={onSubmit} className="stack">
          {isRegister && (
            <label>
              Name
              <input name="name" value={form.name} onChange={onChange} autoComplete="name" required />
            </label>
          )}
          <label>
            Email
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={onChange}
              autoComplete="email"
              required
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={onChange}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={6}
              required
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? (
            <>Already have an account? <Link to="/login">Log in</Link></>
          ) : (
            <>New here? <Link to="/register">Create an account</Link></>
          )}
        </p>
      </main>
    </div>
  );
}
