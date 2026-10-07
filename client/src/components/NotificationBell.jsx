// NotificationBell.jsx — unread-notification bell in the navbar
// Owner: Member 1 — Scrum & Integration
//
// Req 5: shows the unread count, opens the latest notifications on click,
// and lets the user mark one or all as read. Clicking a notification marks
// it read and opens its page (if it has a link).
// It re-checks every minute so new notifications appear without a refresh.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getMyNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationApi';
import { getErrorMessage } from '../services/api';
import { safeInternalPath } from '../lib/safeLink';

const REFRESH_MS = 60_000;

// "just now", "5 min ago", "3 h ago", "2 days ago", then the date
function timeAgo(dateString) {
  const seconds = Math.floor((Date.now() - new Date(dateString)) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(dateString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const wrapperRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await getMyNotifications({ limit: 20 });
      setItems(data.items);
      setUnreadCount(data.unreadCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // load now, then every minute
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // refresh when opened, so the list is never stale
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  // close when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markOneRead = async (notification) => {
    if (notification.isRead) return;
    // update the screen immediately, then tell the server
    setItems((prev) => prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await markNotificationRead(notification._id);
    } catch (err) {
      setError(getErrorMessage(err));
      load(); // put the real state back
    }
  };

  const handleClick = async (notification) => {
    await markOneRead(notification);
    const target = safeInternalPath(notification.link); // only in-app paths
    if (target) {
      setOpen(false);
      navigate(target);
    }
  };

  const handleMarkAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch (err) {
      setError(getErrorMessage(err));
      load();
    }
  };

  const badge = unreadCount > 99 ? '99+' : unreadCount;

  return (
    <div className="notif" ref={wrapperRef}>
      <button
        type="button"
        className="notif-button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <BellIcon />
        {unreadCount > 0 && <span className="notif-badge">{badge}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-header">
            <h3>Notifications</h3>
            {unreadCount > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleMarkAll}>
                Mark all as read
              </button>
            )}
          </div>

          {error && <div className="alert alert-error notif-alert">{error}</div>}

          {loading && items.length === 0 ? (
            <div className="notif-empty">Loading…</div>
          ) : items.length === 0 ? (
            <div className="notif-empty">You have no notifications yet.</div>
          ) : (
            <ul className="notif-list">
              {items.map((n) => (
                <li key={n._id}>
                  <button
                    type="button"
                    className={`notif-item${n.isRead ? '' : ' unread'}`}
                    onClick={() => handleClick(n)}
                  >
                    <span className="notif-dot" aria-hidden="true" />
                    <span className="notif-body">
                      <span className="notif-title">{n.title}</span>
                      <span className="notif-message">{n.message}</span>
                      <span className="notif-time">
                        {timeAgo(n.createdAt)}
                        {!n.isRead && <span className="sr-only"> · unread</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link to="/notifications" className="notif-footer" onClick={() => setOpen(false)}>
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
