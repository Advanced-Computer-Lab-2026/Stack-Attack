import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationApi';
import { getErrorMessage } from '../services/api';
import Button from '../components/Button';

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

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyNotifications({
        limit: 50,
        unreadOnly: unreadOnly ? 'true' : 'false'
      });
      setItems(data.items);
      setUnreadCount(data.unreadCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const markOneRead = async (notification) => {
    if (notification.isRead) return;

    // Optimistic update
    setItems((prev) => prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));

    try {
      await markNotificationRead(notification._id);
    } catch (err) {
      setError(getErrorMessage(err));
      load(); // Revert to server state
    }
  };

  const handleNotificationClick = async (notification) => {
    await markOneRead(notification);
    if (notification.link) {
      navigate(notification.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p>{unreadCount} unread messages</p>
        </div>
        <div className="header-actions">
          {unreadCount > 0 && (
            <Button variant="secondary" onClick={handleMarkAllRead}>
              Mark all as read
            </Button>
          )}
        </div>
      </div>

      <div className="controls card" style={{ marginBottom: '2rem', padding: '1rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <label className="checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          <span>Show unread only</span>
        </label>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="empty-state">Loading notifications...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <h3>No notifications found</h3>
          <p>{unreadOnly ? 'You are all caught up!' : 'You have no notifications yet.'}</p>
        </div>
      ) : (
        <div className="notif-page-list">
          {items.map((n) => (
            <div
              key={n._id}
              className={`notif-card ${n.isRead ? 'read' : 'unread'}`}
              style={{
                padding: '1rem',
                marginBottom: '1rem',
                borderRadius: '8px',
                border: '1px solid #ddd',
                backgroundColor: n.isRead ? '#fff' : '#f0f7ff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                cursor: n.link ? 'pointer' : 'default',
                transition: 'background 0.2s'
              }}
              onClick={() => n.link && handleNotificationClick(n)}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  {!n.isRead && <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#007bff' }} />}
                  <strong style={{ fontSize: '1.1rem' }}>{n.title}</strong>
                  <span style={{ fontSize: '0.85rem', color: '#666' }}>{timeAgo(n.createdAt)}</span>
                </div>
                <div style={{ color: '#444', margin: '0 0 0 13px' }}>{n.message}</div>
              </div>
              <div style={{ marginLeft: '1rem' }}>
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      markOneRead(n);
                    }}
                  >
                    Mark as read
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
