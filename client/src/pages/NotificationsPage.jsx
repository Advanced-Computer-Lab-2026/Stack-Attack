import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyNotifications, markNotificationRead, markAllNotificationsRead } from '../services/notificationApi';
import { getErrorMessage } from '../services/api';
import Button from '../components/Button';

// Dummy data for visualization - now ensures every item has a logical link
const DUMMY_NOTIFICATIONS = [
  {
    _id: 'd1',
    title: 'Schedule Finalized',
    message: 'Your Winter 2026/2027 schedule has been finalized by the coordinator.',
    type: 'schedule',
    link: '/my-schedule',
    isRead: false,
    isStarred: true,
    isImportant: true,
    createdAt: new Date().toISOString(),
  },
  {
    _id: 'd2',
    title: 'Payment Received',
    message: 'Payment for the current term has been successfully processed.',
    type: 'payment',
    link: '/wallet',
    isRead: true,
    isStarred: false,
    isImportant: false,
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    _id: 'd3',
    title: 'Swap Request Approved',
    message: 'Your request to swap Course A for Course B was approved by your advisor.',
    type: 'swap',
    link: '/swaps',
    isRead: false,
    isStarred: true,
    isImportant: false,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    _id: 'd4',
    title: 'Urgent: Academic Warning',
    message: 'Please check your academic history. Your GPA is below the required threshold.',
    type: 'general',
    link: '/academic-history',
    isRead: false,
    isStarred: false,
    isImportant: true,
    createdAt: new Date(Date.now() - 172800000).toISOString(),
  },
  {
    _id: 'd5',
    title: 'New Offering Available',
    message: 'A new elective course "Advanced AI" has been added to the catalogue.',
    type: 'schedule',
    link: '/catalogue',
    isRead: true,
    isStarred: true,
    isImportant: false,
    createdAt: new Date(Date.now() - 259200000).toISOString(),
  },
];

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 50 };
      if (filter === 'unread') params.unreadOnly = 'true';

      const data = await getMyNotifications(params);

      // Combine API data with dummy data
      const combined = [...DUMMY_NOTIFICATIONS, ...data.items];

      // Ensure every single notification has a link.
      // If the backend doesn't provide one, we map the 'type' to a default page.
      const sanitized = combined.map(n => {
        if (n.link) return n;
        const typeDefaults = {
          schedule: '/my-schedule',
          payment: '/wallet',
          swap: '/swaps',
          general: '/profile',
        };
        return { ...n, link: typeDefaults[n.type] || '/profile' };
      });

      setItems(sanitized);
      setUnreadCount(data.unreadCount + DUMMY_NOTIFICATIONS.filter(n => !n.isRead).length);
      setError('');
    } catch (err) {
      setItems(DUMMY_NOTIFICATIONS);
      setUnreadCount(DUMMY_NOTIFICATIONS.filter(n => !n.isRead).length);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id) => {
    setItems(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
    try {
      await markNotificationRead(id);
    } catch (err) {
      setError(getErrorMessage(err));
      load();
    }
  };

  const handleToggleStar = (id) => {
    setItems(prev => prev.map(n => n._id === id ? { ...n, isStarred: !n.isStarred } : n));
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
    // Redirect to the specific link associated with the notification
    if (n.link) {
      navigate(n.link);
    }
  };

  const filteredItems = items.filter(n => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'starred') return n.isStarred;
    if (filter === 'important') return n.isImportant;
    return true;
  });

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
            <button
              className={`filter-btn ${filter === 'starred' ? 'active' : ''}`}
              onClick={() => setFilter('starred')}
            >
              Starred
            </button>
            <button
              className={`filter-btn ${filter === 'important' ? 'active' : ''}`}
              onClick={() => setFilter('important')}
            >
              Important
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
      ) : filteredItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔔</div>
          <h3>No notifications found</h3>
          <p>{filter === 'unread' ? 'You are all caught up!' : `No ${filter} notifications yet.`}</p>
        </div>
      ) : (
        <div className="notifications-list">
          {filteredItems.map((n) => (
            <div
              key={n._id}
              className={`notif-item ${n.isRead ? 'read' : 'unread'} ${n.isImportant ? 'important' : ''}`}
              onClick={() => handleItemClick(n)}
            >
              <div className="notif-indicator" />
              <div className="notif-content">
                <div className="notif-top">
                  <span className="notif-title">{n.title}</span>
                  <div className="notif-meta">
                    {n.isImportant && <span className="importance-tag">Important</span>}
                    <span className="notif-time">{formatTime(n.createdAt)}</span>
                  </div>
                </div>
                <div className="notif-message">{n.message}</div>
                {n.link && <div className="notif-link-hint">Click to view details →</div>}
              </div>
              <div className="notif-actions">
                <button
                  className={`star-btn ${n.isStarred ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleStar(n._id);
                  }}
                  title="Star notification"
                >
                  {n.isStarred ? '★' : '☆'}
                </button>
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

        .notif-item.important {
          border-right: 4px solid #dc3545;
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

        .notif-meta {
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }

        .importance-tag {
          font-size: 0.7rem;
          background: #fee2e2;
          color: #dc3545;
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 600;
          text-transform: uppercase;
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
          gap: 0.5rem;
        }

        .star-btn {
          background: none;
          border: none;
          cursor: pointer;
          font-size: 1.2rem;
          color: #ccc;
          transition: color 0.2s;
          padding: 4px;
        }

        .star-btn.active {
          color: #ffc107;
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
