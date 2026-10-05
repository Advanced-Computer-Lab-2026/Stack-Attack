import { useState } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePathFor } from '../routes';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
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
    <main className="app-main">
      <div className="auth-card">
        <div className="auth-header">
          <h1>Welcome Back</h1>
          <p>Please enter your GUC credentials to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="alert alert-error">{error}</div>}

          <FormInput
            label="GUC Email"
            name="email"
            type="email"
            placeholder="name@guc.edu.eg"
            value={form.email}
            onChange={handleChange}
            required
          />

          <FormInput
            label="Password"
            name="password"
            type="password"
            placeholder="••••••••"
            value={form.password}
            onChange={handleChange}
            required
          />

          <div className="auth-footer">
            <Link to="/forgot-password" className="forgot-link">Forgot password?</Link>
          </div>

          <Button type="submit" loading={loading} className="auth-submit">
            Log in
          </Button>
        </form>
      </div>

      <style>{`
        .auth-card {
          max-width: 400px;
          margin: 4rem auto;
          padding: 2rem;
          background: white;
          border-radius: 12px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
          border: 1px solid #eee;
        }
        .auth-header {
          text-align: center;
          margin-bottom: 2rem;
        }
        .auth-header h1 {
          margin-bottom: 0.5rem;
          font-size: 1.75rem;
          color: #333;
        }
        .auth-header p {
          color: #666;
          font-size: 0.9rem;
        }
        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }
        .auth-footer {
          display: flex;
          justify-content: flex-end;
          margin-top: -0.5rem;
        }
        .forgot-link {
          font-size: 0.85rem;
          color: #007bff;
          text-decoration: none;
        }
        .forgot-link:hover {
          text-decoration: underline;
        }
        .auth-submit {
          width: 100%;
          padding: 0.75rem;
          font-size: 1rem;
          margin-top: 1rem;
        }
      `}</style>
    </main>
  );
}
