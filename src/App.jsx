import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import MainLayout from './components/layout/MainLayout'
import AdminLayout from './components/layout/AdminLayout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import HomePage from './pages/HomePage'
import ComingSoonPage from './pages/ComingSoonPage'
import NotFoundPage from './pages/NotFoundPage'
import LoginPage from './pages/account/LoginPage'
import RegisterPage from './pages/account/RegisterPage'
import VerifyEmailPage from './pages/account/VerifyEmailPage'
import ForgotPasswordPage from './pages/account/ForgotPasswordPage'
import ResetPasswordPage from './pages/account/ResetPasswordPage'
import ProfilePage from './pages/account/ProfilePage'
import IdentityVerificationPage from './pages/host/IdentityVerificationPage'
import HostDashboardPage from './pages/host/HostDashboardPage'
import NewSpacePage from './pages/host/NewSpacePage'
import SpaceFormPage from './pages/host/SpaceFormPage'
import SpaceAvailabilityPage from './pages/host/SpaceAvailabilityPage'
import BookVisitPage from './pages/host/BookVisitPage'
import AdminIdentityPage from './pages/admin/AdminIdentityPage'
import AdminSpacesPage from './pages/admin/AdminSpacesPage'
import AdminVisitsPage from './pages/admin/AdminVisitsPage'

// Every page of the app and its URL.
// ProtectedRoute decides who may open the routes inside it (see that file).
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* The login page has its own full-screen layout (no navbar), as in the design */}
        <Route path="/login" element={<LoginPage />} />

        <Route element={<MainLayout />}>
          {/* Anyone */}
          <Route path="/" element={<HomePage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Any logged-in user */}
          <Route element={<ProtectedRoute />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/bookings" element={<ComingSoonPage title="My bookings" sprint={3} />} />
            <Route path="/messages" element={<ComingSoonPage title="Messages" sprint={3} />} />
            <Route path="/notifications" element={<ComingSoonPage title="Notifications" sprint={3} />} />
          </Route>

          {/* Logged in with a confirmed email: hosting (PLAN.md, Phase 1.B "who may call what") */}
          <Route element={<ProtectedRoute needEmail />}>
            <Route path="/host" element={<HostDashboardPage />} />
            <Route path="/host/verify-id" element={<IdentityVerificationPage />} />
            <Route path="/host/spaces/new" element={<NewSpacePage />} />
            <Route path="/host/spaces/:id/edit" element={<SpaceFormPage />} />
            <Route path="/host/spaces/:id/availability" element={<SpaceAvailabilityPage />} />
            <Route path="/host/spaces/:id/visit" element={<BookVisitPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Admins only */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/identity" replace />} />
            <Route path="identity" element={<AdminIdentityPage />} />
            <Route path="spaces" element={<AdminSpacesPage />} />
            <Route path="visits" element={<AdminVisitsPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  )
}
