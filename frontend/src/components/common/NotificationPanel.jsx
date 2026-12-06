// ==============================================================================
// Reusable Dashboard Notification Center (Bell Alerts + Read/Unread Sync)
// ==============================================================================
import { useState, useEffect } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';

export default function NotificationPanel() {
  const { setUnreadCount } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get(`/notifications?unreadOnly=${unreadOnly}`);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      setNotifications([]);
    }
  };

  useEffect(() => {
    load();
  }, [unreadOnly]);

  const markRead = async (id) => {
    const { data } = await api.patch(`/notifications/${id}/read`);
    setUnreadCount(data.unreadCount);
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
  };

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <div className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hampi-100 pb-3">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-mysore-700" />
          <h3 className="font-serif text-lg font-bold text-hampi-900">Alerts & Notifications</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border ${
              unreadOnly ? 'bg-hampi-900 text-mysore-400 border-hampi-900' : 'bg-white text-hampi-700 border-hampi-200'
            }`}
          >
            {unreadOnly ? 'Showing Unread' : 'Unread Only'}
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="flex items-center gap-1 rounded-full bg-ghats-50 px-3 py-1 text-xs font-semibold text-ghats-900 hover:bg-ghats-100"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 max-h-96 overflow-y-auto">
        {notifications.length === 0 ? (
          <p className="py-6 text-center text-sm text-hampi-700">No notifications to display.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n._id}
              onClick={() => !n.isRead && markRead(n._id)}
              className={`cursor-pointer rounded-xl border p-3.5 transition ${
                n.isRead
                  ? 'border-hampi-100 bg-hampi-50/40 text-hampi-700'
                  : 'border-mysore-400 bg-mysore-100/50 text-hampi-900'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">{n.title}</span>
                <span className="text-[11px] opacity-75">
                  {new Date(n.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed">{n.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
