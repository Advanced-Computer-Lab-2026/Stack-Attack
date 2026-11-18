// ForgotPasswordPage.jsx — reset a forgotten password with a one-time code
// Owner: Member 2 — Login & Accounts
//
// Req 2: step 1 emails a one-time code; step 2 sets a new password with it.
// Both new-password boxes have an eye button to show or hide them (PasswordInput).

import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { forgotPassword, resetPassword } from '../services/authApi';
import FormInput from '../components/FormInput';
import PasswordInput from '../components/PasswordInput';
import Button from '../components/Button';
import AuthShell from '../components/AuthShell';
import { getErrorMessage } from '../services/api';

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
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await resetPassword(email, otp, newPassword);
      setSuccess('Your password was changed. You can log in with it now.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <AuthShell>
        <h1>Password changed</h1>
        <div className="alert alert-success">{success}</div>
        <Button onClick={() => navigate('/login')}>Go to log in</Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1>Reset your password</h1>
      <p className="lead">
        {step === 'request' ? "We'll email you a one-time code." : `Enter the code we sent to ${email}. It works for 10 minutes.`}
      </p>

      <form onSubmit={step === 'request' ? handleRequestOtp : handleResetPassword}>
        {error && <div className="alert alert-error">{error}</div>}

        {step === 'request' ? (
          <FormInput label="GUC email" name="email" type="email" placeholder="name@guc.edu.eg" value={email}
            onChange={(e) => setEmail(e.target.value)} required />
        ) : (
          <>
            <FormInput label="One-time code" name="otp" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code"
              value={otp} onChange={(e) => setOtp(e.target.value)} required />
            <PasswordInput label="New password" name="newPassword" autoComplete="new-password" hint="At least 8 characters"
              value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            <PasswordInput label="Confirm new password" name="confirmPassword" autoComplete="new-password"
              value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
          </>
        )}

        <div className="auth-links">
          {step === 'reset' ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep('request')}>Use another email</button>
          ) : (
            <span />
          )}
          <Link to="/login">Back to log in</Link>
        </div>

        <Button type="submit" loading={loading}>{step === 'request' ? 'Send code' : 'Change password'}</Button>
      </form>
    </AuthShell>
  );
}