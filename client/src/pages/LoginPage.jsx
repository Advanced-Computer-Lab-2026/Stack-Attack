// LoginPage.jsx — email + password login
// Owner: Member 2 — Login & Accounts
//
// Req 1: log in with a GUC email and password (deactivated accounts are refused
// by the server). After logging in, everyone lands on their home dashboard.
// The password box has an eye button to show or hide it (PasswordInput).

import { useState } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePathFor } from '../routes';
import FormInput from '../components/FormInput';
import PasswordInput from '../components/PasswordInput';
import Button from '../components/Button';
import AuthShell from '../components/AuthShell';
import { getErrorMessage } from '../services/api';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={homePathFor(user)} replace />;

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedInUser = await login(form.email, form.password);
      navigate(homePathFor(loggedInUser), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1>Welcome back</h1>
      <p className="lead">Log in with your GUC email and password.</p>

      <form onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        <FormInput label="GUC email" name="email" type="email" autoComplete="username" placeholder="name@guc.edu.eg"
          value={form.email} onChange={handleChange} required />
        <PasswordInput label="Password" name="password" autoComplete="current-password"
          value={form.password} onChange={handleChange} required />
        <div className="auth-links">
          <span />
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        <Button type="submit" loading={loading}>Log in</Button>
      </form>
    </AuthShell>
  );
}