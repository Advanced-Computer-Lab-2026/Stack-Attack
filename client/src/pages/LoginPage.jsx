// LoginPage.jsx — email + password login and forgot-password
// Owner: Member 2 — Login & Accounts

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePathFor } from '../routes';
import PagePlaceholder from '../components/PagePlaceholder';

export default function LoginPage() {
  const { user } = useAuth();
  if (user) return <Navigate to={homePathFor(user)} replace />;

  return (
    <main className="app-main">
      <PagePlaceholder
        title="Log in"
        owner="Member 2 — Login & Accounts"
        requirements={[
          "Req 1: log in with GUC email + password (inactive accounts rejected)",
        "Req 2: \"Forgot password\" → one-time code by email → set new password",
        "After login: const user = await login(email, password) from useAuth(), then navigate(homePathFor(user))",
        ]}
      />
    </main>
  );
}
