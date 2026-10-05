import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationApi';
import { getErrorMessage } from '../services/api';
import Button from '../components/Button';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 50 };
      if (filter === 'unread') params.unreadOnly = 'true';

      const data = await getMyNotifications(params);
      setItems(data.items);
      setUnreadCount(data.unreadCount);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    // Optimistic update for responsiveness (Efficiency)
    setItems(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));

    try {
      await markNotificationRead(id);
    } catch (err) {
      setError(getErrorMessage(err));
      load(); // Revert on failure (Design for errors)
    }
  };

  const handleMarkAllRead = async () => {
    setLoading(true);
    try {
      await markAllNotificationsRead();
      setItems(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleItemClick = async (n) => {
    if (!n.isRead) {
      await handleMarkRead(n._id);
    }
    if (n.link) {
      navigate(n.link);
    }
  };

  const formatTime = (dateString) => {
    const seconds = Math.floor((Date.now() - new Date(dateString)) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(dateString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="notifications-container">
      <div className="page-header">
        <div className="header-title">
          <h1>Notifications</h1>
          <p className="muted">{unreadCount} unread messages</p>
        </div>
        <div className="header-actions">
          <div className="filter-group">
            <button
              className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All
            </button>
            <button
              className={`filter-btn ${filter === 'unread' ? 'active' : ''}`}
              onClick={() => setFilter('unread')}
            >
              Unread
            </button>
          </div>
          {unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={handleMarkAllRead} loading={loading}>
              Mark all as read
            </Button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading && items.length === 0 ? (
        <div className="loading-state">Loading your notifications...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔔</div>
          <h3>No notifications</h3>
          <p>{filter === 'unread' ? 'You are all caught up!' : 'You have no notifications yet.'}</p>
        </div>
      ) : (
        <div className="notifications-list">
          {items.map((n) => (
            <div
              key={n._id}
              className={`notif-item ${n.isRead ? 'read' : 'unread'}`}
              onClick={() => handleItemClick(n)}
            >
              <div className="notif-indicator" />
              <div className="notif-content">
                <div className="notif-top">
                  <span className="notif-title">{n.title}</span>
                  <span className="notif-time">{formatTime(n.createdAt)}</span>
                </div>
                <div className="notif-message">{n.message}</div>
                {n.link && <div className="notif-link-hint">Click to view details →</div>}
              </div>
              <div className="notif-actions">
                {!n.isRead && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkRead(n._id);
                    }}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <style>{`
        .notifications-container {
          max-width: 900px;
          margin: 0 auto;
          animation: fadeIn 0.3s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .page-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 2rem;
          gap: 1rem;
        }

        .header-title h1 {
          margin: 0;
          font-size: 1.75rem;
          color: var(--text-main, #333);
        }

        .header-title .muted {
          margin: 0;
          color: var(--text-muted, #666);
          font-size: 0.9rem;
        }

        .header-actions {
          display: flex;
          align-items: center;
          gap: 1rem;
        }

        .filter-group {
          display: flex;
          background: var(--bg-muted, #f5f5f5);
          padding: 4px;
          border-radius: 8px;
          border: 1px solid var(--border-color, #ddd);
        }

        .filter-btn {
          padding: 6px 16px;
          border: none;
          background: transparent;
          cursor: pointer;
          font-size: 0.85rem;
          border-radius: 6px;
          transition: all 0.2s;
          color: var(--text-muted, #666);
        }

        .filter-btn.active {
          background: white;
          color: var(--primary-color, #007bff);
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          font-weight: 600;
        }

        .notifications-list {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .notif-item {
          display: flex;
          padding: 1.25rem;
          background: var(--bg-card, white);
          border: 1px solid var(--border-color, #eee);
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.2s ease;
          position: relative;
          align-items: flex-start;
          gap: 1rem;
        }

        .notif-item:hover {
          border-color: var(--primary-color, #007bff);
          background: var(--bg-hover, #fcfcfc);
          transform: translateX(4px);
        }

        .notif-item.unread {
          background: var(--bg-unread, #f0f7ff);
          border-left: 4px solid var(--primary-color, #007bff);
        }

        .notif-item.read {
          opacity: 0.8;
        }

        .notif-indicator {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--primary-color, #007bff);
          margin-top: 6px;
          flex-shrink: 0;
        }

        .notif-item.read .notif-indicator {
          background: transparent;
        }

        .notif-content {
          flex: 1;
        }

        .notif-top {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          margin-bottom: 0.25rem;
        }

        .notif-title {
          font-weight: 600;
          font-size: 1rem;
          color: var(--text-main, #333);
        }

        .notif-time {
          font-size: 0.75rem;
          color: var(--text-muted, #888);
        }

        .notif-message {
          font-size: 0.9rem;
          color: var(--text-secondary, #555);
          line-height: 1.5;
        }

        .notif-link-hint {
          margin-top: 0.5rem;
          font-size: 0.75rem;
          color: var(--primary-color, #007bff);
          font-weight: 500;
        }

        .notif-actions {
          display: flex;
          align-items: center;
        }

        .empty-state {
          text-align: center;
          padding: 4rem 2rem;
          color: var(--text-muted, #666);
        }

        .empty-icon {
          font-size: 3rem;
          margin-bottom: 1rem;
          opacity: 0.5;
        }

        .loading-state {
          text-align: center;
          padding: 4rem 2rem;
          color: var(--text-muted, #666);
          font-style: italic;
        }
      `}</style>
    </div>
  );
}
