// Footer.jsx — copyright, useful links and how to reach the university
// Owner: Whole team (shared)
//
// The year updates itself. Contact details live in config/contact.js.

import { Link } from 'react-router-dom';
import { CONTACT } from '../config/contact';
import Icon from './Icons';

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="app-footer">
      <div className="app-footer-inner">
        <p>
          © {year} Stack Attack · {CONTACT.organisation}
        </p>
        <ul className="footer-links" aria-label="Footer">
          <li><Link to="/home">Home</Link></li>
          <li><Link to="/notifications">Notifications</Link></li>
          <li><Link to="/profile">My profile</Link></li>
          <li>
            <a href={`mailto:${CONTACT.email}`}>
              <Icon name="mail" />
              {CONTACT.email}
            </a>
          </li>
          <li>
            <a href={CONTACT.phoneHref}>
              <Icon name="phone" />
              <span className="sr-only">Call </span>
              {CONTACT.phone}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
