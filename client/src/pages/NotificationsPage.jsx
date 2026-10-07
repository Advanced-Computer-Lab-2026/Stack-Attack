// NotificationsPage.jsx — every notification, with filters
// Owner: Member 1 — Scrum & Integration
//
// Req 5: see all notifications, filter unread ones, mark one or all as read,
// and open the page a notification points to. The bell in the navbar shows the
// latest ones; this page shows everything.

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import { getMyNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationApi';
import { getErrorMessage } from '../services/api';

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

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const data = await getMyNotifications({ limit: 100 });
    setItems(data.items);
    setUnreadCount(data.unreadCount);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err))).finally(() => setLoading(false));
  }, [load]);

  const markRead = async (n) => {
    if (n.isRead) return;
    await markNotificationRead(n._id);
    setItems((list) => list.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const open = async (n) => {
    try {
      await markRead(n);
      if (n.link) navigate(n.link);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const markAll = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const shown = filter === 'unread' ? items.filter((n) => !n.isRead) : items;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p className="subtitle">{unreadCount === 0 ? 'You are all caught up.' : `${unreadCount} unread`}</p>
        </div>
        <div className="actions">
          <Button variant="secondary" onClick={markAll} loading={busy} disabled={unreadCount === 0}>Mark all as read</Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="tabs" role="tablist" aria-label="Filter notifications">
        <button type="button" role="tab" aria-selected={filter === 'all'} className={`tab${filter === 'all' ? ' active' : ''}`} onClick={() => setFilter('all')}>
          All<span className="count">{items.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={filter === 'unread'} className={`tab${filter === 'unread' ? ' active' : ''}`} onClick={() => setFilter('unread')}>
          Unread<span className="count">{unreadCount}</span>
        </button>
      </div>
      <br />

      <div className="card">
        {loading ? (
          <div className="loading-block">
            <span className="spinner" aria-label="Loading" />
          </div>
        ) : shown.length === 0 ? (
          <div className="empty">
            <h3>{filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}</h3>
            <p>Updates about your schedule, requests and account will appear here.</p>
          </div>
        ) : (
          <ul className="list">
            {shown.map((n) => (
              <li
                key={n._id}
                className={`list-item clickable${n.isRead ? '' : ' unread'}`}
                onClick={() => open(n)}
                onKeyDown={(e) => e.key === 'Enter' && open(n)}
                tabIndex={0}
              >
                {!n.isRead ? <span className="dot" aria-label="Unread" /> : null}
                <div className="grow">
                  <strong>{n.title}</strong>
                  <div className="muted small">{n.message}</div>
                  <div className="muted small">{timeAgo(n.createdAt)}{n.link ? ' · Open' : ''}</div>
                </div>
                {!n.isRead && (
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); markRead(n).catch((err) => setError(getErrorMessage(err))); }}>
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
