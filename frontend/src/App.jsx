// ==============================================================================
// Root React Router Application
// ==============================================================================
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';

import LandingPage from './pages/public/LandingPage';
import HomePage from './pages/public/HomePage';
import DestinationsPage from './pages/public/DestinationsPage';
import SearchResultsPage from './pages/public/SearchResultsPage';
import DestinationDetailPage from './pages/public/DestinationDetailPage';
import DistrictsPage from './pages/public/DistrictsPage';
import DistrictDetailPage from './pages/public/DistrictDetailPage';
import ResortsPage from './pages/public/ResortsPage';
import ResortDetailPage from './pages/public/ResortDetailPage';
import BookingSubmittedPage from './pages/public/BookingSubmittedPage';
import PackagesPage from './pages/public/PackagesPage';
import StoriesPage from './pages/public/StoriesPage';
import FestivalsPage from './pages/public/FestivalsPage';
import AboutContactFaqPage from './pages/public/AboutContactFaqPage';
import {
  LoginPage,
  SignupPage,
  ForgotPasswordPage,
  ResetPasswordPage,
  ChangePasswordPage,
} from './pages/public/AuthPages';
import CustomerDashboard from './pages/dashboards/CustomerDashboard';
import OwnerDashboard from './pages/dashboards/OwnerDashboard';
import AdminDashboard from './pages/dashboards/AdminDashboard';

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-sm">Loading session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <LocationProvider>
        <BrowserRouter>
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/destinations" element={<DestinationsPage />} />
              <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
              <Route path="/search" element={<SearchResultsPage />} />
              <Route path="/districts" element={<DistrictsPage />} />
              <Route path="/districts/:name" element={<DistrictDetailPage />} />
              <Route path="/resorts" element={<ResortsPage />} />
              <Route path="/resorts/:slug" element={<ResortDetailPage />} />
              <Route
                path="/booking-submitted"
                element={
                  <ProtectedRoute>
                    <BookingSubmittedPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/packages" element={<PackagesPage />} />
              <Route path="/stories" element={<StoriesPage />} />
              <Route path="/festivals" element={<FestivalsPage />} />
              <Route path="/about" element={<AboutContactFaqPage />} />
              <Route path="/contact" element={<AboutContactFaqPage />} />
              <Route path="/faqs" element={<AboutContactFaqPage />} />
              <Route path="/help" element={<AboutContactFaqPage />} />
              <Route path="/privacy" element={<AboutContactFaqPage />} />
              <Route path="/terms" element={<AboutContactFaqPage />} />
              <Route path="/credits" element={<AboutContactFaqPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/register" element={<SignupPage />} />
              <Route path="/register-owner" element={<SignupPage defaultRole="resort_owner" />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePasswordPage />
                  </ProtectedRoute>
                }
              />

              {/* Role-Protected Dashboards */}
              <Route
                path="/dashboard/customer"
                element={
                  <ProtectedRoute roles={['customer', 'admin']}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/owner"
                element={
                  <ProtectedRoute roles={['resort_owner', 'admin']}>
                    <OwnerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/admin"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
      </LocationProvider>
    </AuthProvider>
  );
}
