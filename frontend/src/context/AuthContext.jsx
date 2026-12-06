// ==============================================================================
// Authentication, Wishlist & Notification Badge Context
// ==============================================================================
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    const token = localStorage.getItem('ky_token');
    if (!token) {
      setUnreadCount(0);
      return;
    }
    try {
      const { data } = await api.get('/notifications/unread-count');
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore silent badge errors
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('ky_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      await fetchUnreadCount();
    } catch {
      localStorage.removeItem('ky_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [fetchUnreadCount]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('ky_token', data.token);
    await refreshProfile();
    return { user: data.user, pendingApprovalNotice: data.pendingApprovalNotice || '' };
  };

  const signup = async (payload) => {
    const endpoint = payload.role === 'resort_owner' ? '/auth/register-owner' : '/auth/signup';
    const { data } = await api.post(endpoint, payload);
    localStorage.setItem('ky_token', data.token);
    await refreshProfile();
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Always clear local session even if request fails
    } finally {
      localStorage.removeItem('ky_token');
      setUser(null);
      setUnreadCount(0);
    }
  };

  const toggleWishlist = async (type, itemId) => {
    if (!user) return { requiresAuth: true };
    const { data } = await api.post('/auth/wishlist/toggle', { type, itemId });
    await refreshProfile();
    return data;
  };

  const isWishlisted = (type, itemId) => {
    if (!user) return false;
    const list = type === 'resort' ? user.wishlistResorts : user.wishlistDestinations;
    return (list || []).some((item) => (typeof item === 'string' ? item === itemId : item._id === itemId));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadCount,
        setUnreadCount,
        fetchUnreadCount,
        refreshProfile,
        login,
        signup,
        logout,
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
