import React, { useEffect } from 'react';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Routes, Route, Navigate, Outlet, useSearchParams, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { PlayerProvider } from './contexts/PlayerContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import Layout from './components/Layout';
import AdminLayout from './components/admin/AdminLayout';
import Home from './pages/Home';
import Login from './pages/Login';
import VideoPlayer from './pages/VideoPlayer';
import Subscription from './pages/Subscription';
import Notifications from './pages/Notifications';
import Search from './pages/Search';
import Profile from './pages/Profile';
import BuyProduct from './pages/BuyProduct';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminVideoManager from './pages/admin/AdminVideoManager';
import AdminVideoDetail from './pages/admin/AdminVideoDetail';
import AdminUploadVideo from './pages/admin/AdminUploadVideo';
import AdminSubscriptions from './pages/admin/AdminSubscriptions';
import AdminUsers from './pages/admin/AdminUsers';
import AdminNotifications from './pages/admin/AdminNotifications';
import AdminComments from './pages/admin/AdminComments';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminSecurity from './pages/admin/AdminSecurity';
import AdminSettings from './pages/admin/AdminSettings';
import AdminPurchases from './pages/admin/AdminPurchases';
import AdminComplaints from './pages/admin/AdminComplaints';
import AdminChannelModify from './pages/admin/AdminChannelModify';
import AdminAssistantControl from './pages/admin/AdminAssistantControl';
import Rewards from './pages/Rewards';
import Records from './pages/Records';

import TransactionStatus from './pages/TransactionStatus';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="h-screen flex items-center justify-center bg-[#0f0f0f] text-white">Loading...</div>;
  if (!user) return <Navigate to="/login" />;
  return <>{children}</>;
};

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="h-screen flex items-center justify-center bg-[#0f0f0f] text-white">Loading...</div>;
  if (!user || user.email !== 'arun2kumarkushwaha@gmail.com') return <Navigate to="/" />;
  return <>{children}</>;
};

const RefCatcher = () => {
    const [searchParams] = useSearchParams();
    useEffect(() => {
        const ref = searchParams.get('ref');
        if (ref) {
            localStorage.setItem('referralId', ref);
        }
    }, [searchParams]);
    return null;
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PlayerProvider>
          <BrowserRouter>
            <RefCatcher />
            <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Navigate to="/login" />} />
            
            <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
              <Route index element={<Home />} />
              <Route path="video/:id" element={<VideoPlayer />} />
              <Route path="subscription" element={<Subscription />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="search" element={<Search />} />
              <Route path="profile" element={<Profile />} />
              <Route path="rewards" element={<Rewards />} />
              <Route path="buy-product/:sessionId" element={<BuyProduct />} />
              <Route path="transaction/:id" element={<TransactionStatus />} />
              <Route path="records" element={<Records />} />
            </Route>
            
            <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
              <Route index element={<AdminDashboard />} />
              <Route path="videos" element={<AdminVideoManager />} />
              <Route path="videos/:id" element={<AdminVideoDetail />} />
              <Route path="upload" element={<AdminUploadVideo />} />
              <Route path="subscriptions" element={<AdminSubscriptions />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="notifications" element={<AdminNotifications />} />
              <Route path="comments" element={<AdminComments />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="purchases" element={<AdminPurchases />} />
              <Route path="complaints" element={<AdminComplaints />} />
              <Route path="security" element={<AdminSecurity />} />
              <Route path="settings" element={<AdminSettings />} />
              <Route path="channel" element={<AdminChannelModify />} />
              <Route path="assistant" element={<AdminAssistantControl />} />
            </Route>
          </Routes>
          </BrowserRouter>
        </PlayerProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

