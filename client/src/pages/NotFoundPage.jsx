// NotFoundPage.jsx — friendly 404 for any URL that doesn't exist
// Owner: Whole team (shared)

import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homePathFor } from '../routes';
import Button from '../components/Button';
import Icon from '../components/Icons';
import { LiquidButton } from '@/components/ui/liquid-glass-button';

export default function NotFoundPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <section className="card notfound" aria-labelledby="notfound-title">
      <span className="notfound-code" aria-hidden="true">404</span>
      <div className="notfound-art" aria-hidden="true">
        <div className="hero-week">
          {['on', '', 'on', 'soft', '', 'soft', 'on', 'next', 'on', '', 'on', '', 'soft', 'on', ''].map((cell, i) => (
            <i key={i} className={cell || undefined} />
          ))}
        </div>
      </div>
      <h1 id="notfound-title">This slot is empty</h1>
      <p>
        We couldn’t find a page at <code>{pathname}</code>. The link may be out of date, or the page may have moved.
      </p>
      <div className="row">
        <LiquidButton size="xl" className="liquid-cta" onClick={() => navigate(homePathFor(user))}>
          Back to home
        </LiquidButton>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          <Icon name="back" />
          Go back
        </Button>
      </div>
    </section>
  );
}
