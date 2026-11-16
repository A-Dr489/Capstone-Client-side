import { Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import MainLayout from './components/layout/MainLayout'
import AdminLayout from './components/layout/AdminLayout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import SearchPage from './pages/spaces/SearchPage'
import SpaceDetailsPage from './pages/spaces/SpaceDetailsPage'
import PublicProfilePage from './pages/account/PublicProfilePage'
import ComingSoonPage from './pages/ComingSoonPage'
import NotFoundPage from './pages/NotFoundPage'
import LoginPage from './pages/account/LoginPage'
import RegisterPage from './pages/account/RegisterPage'
import VerifyEmailPage from './pages/account/VerifyEmailPage'
import ForgotPasswordPage from './pages/account/ForgotPasswordPage'
import ResetPasswordPage from './pages/account/ResetPasswordPage'
import ProfilePage from './pages/account/ProfilePage'
import HostDashboardPage from './pages/host/HostDashboardPage'
import NewSpacePage from './pages/host/NewSpacePage'
import SpaceFormPage from './pages/host/SpaceFormPage'
import SpaceAvailabilityPage from './pages/host/SpaceAvailabilityPage'
import BookingsPage from './pages/bookings/BookingsPage'
import BookingDetailsPage from './pages/bookings/BookingDetailsPage'
import MessagesPage from './pages/messages/MessagesPage'
import NotificationsPage from './pages/account/NotificationsPage'
import DisputeFormPage from './pages/bookings/DisputeFormPage'
import DisputeDetailsPage from './pages/bookings/DisputeDetailsPage'
import AdminDisputesPage from './pages/admin/AdminDisputesPage'
import AdminDisputePage from './pages/admin/AdminDisputePage'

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
          <Route path="/" element={<SearchPage />} />
          <Route path="/spaces/:id" element={<SpaceDetailsPage />} />
          <Route path="/users/:id" element={<PublicProfilePage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Any logged-in user */}
          <Route element={<ProtectedRoute />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/bookings/:id" element={<BookingDetailsPage />} />
            <Route path="/bookings/:id/report" element={<DisputeFormPage />} />
            <Route path="/disputes/:id" element={<DisputeDetailsPage />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:conversationId" element={<MessagesPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>

          {/* Logged in with a confirmed email: hosting (PLAN.md, Phase 1.B "who may call what") */}
          <Route element={<ProtectedRoute needEmail />}>
            <Route path="/host" element={<HostDashboardPage />} />
            <Route path="/host/spaces/new" element={<NewSpacePage />} />
            <Route path="/host/spaces/:id/edit" element={<SpaceFormPage />} />
            <Route path="/host/spaces/:id/availability" element={<SpaceAvailabilityPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Admins only */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            {/* The dashboard (stats, users, listings, reports) comes in Phase 4.C; disputes came first (4.B) */}
            <Route index element={<ComingSoonPage title="Admin dashboard" sprint={4} />} />
            <Route path="disputes" element={<AdminDisputesPage />} />
            <Route path="disputes/:id" element={<AdminDisputePage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  )
}
