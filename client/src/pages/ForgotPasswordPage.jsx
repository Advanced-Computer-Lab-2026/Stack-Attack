import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { forgotPassword, resetPassword } from '../services/authApi';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import AuthLayout from '../components/AuthLayout';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('request'); // 'request' | 'reset'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await forgotPassword(email);
      setStep('reset');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(email, otp, newPassword);
      setSuccess('Your password has been successfully reset!');
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="auth-header">
          <h1>Reset Password</h1>
          <p>
            {step === 'request'
              ? 'Enter your email to receive a one-time code'
              : `Enter the code sent to ${email}`}
          </p>
        </div>

        {success ? (
          <div className="auth-success">
            <div className="success-icon">✓</div>
            <h3>Success!</h3>
            <p>{success}</p>
            <Button onClick={() => navigate('/login')}>Return to Login</Button>
          </div>
        ) : (
          <form onSubmit={step === 'request' ? handleRequestOtp : handleResetPassword} className="auth-form">
            {error && <div className="alert alert-error">{error}</div>}

            {step === 'request' ? (
              <FormInput
                label="GUC Email"
                name="email"
                type="email"
                placeholder="name@guc.edu.eg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            ) : (
              <>
                <FormInput
                  label="One-time Code"
                  name="otp"
                  placeholder="Enter 6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  required
                />
                <FormInput
                  label="New Password"
                  name="newPassword"
                  type="password"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <FormInput
                  label="Confirm New Password"
                  name="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </>
            )}

            <div className="auth-footer">
              {step === 'reset' && (
                <button
                  type="button"
                  onClick={() => setStep('request')}
                  className="forgot-link"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, font: 'inherit' }}
                >
                  Change email
                </button>
              )}
            </div>

            <Button type="submit" loading={loading} className="auth-submit">
              {step === 'request' ? 'Send reset code' : 'Update password'}
            </Button>
          </form>
        )}
      </div>

      <style>{`
        .auth-card {
          max-width: 400px;
          margin: 4rem auto;
          padding: 2rem;
          background: var(--color-surface);
          border-radius: 12px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
          border: 1px solid var(--color-border);
        }
        .auth-header {
          text-align: center;
          margin-bottom: 2rem;
        }
        .auth-header h1 {
          margin-bottom: 0.5rem;
          font-size: 1.75rem;
          color: var(--color-text);
        }
        .auth-header p {
          color: var(--color-text-muted);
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
          color: var(--color-primary);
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
        .auth-success {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1rem;
        }
        .success-icon {
          width: 48px;
          height: 48px;
          background: var(--color-success-soft);
          color: var(--color-success);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.5rem;
          font-weight: bold;
          margin-bottom: 0.5rem;
        }
      `}</style>
    </AuthLayout>
  );
}
