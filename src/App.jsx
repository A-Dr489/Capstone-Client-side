import { Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from './components/layout/MainLayout'
import AdminLayout from './components/layout/AdminLayout'
import HomePage from './pages/HomePage'
import LoginPage from './pages/account/LoginPage'
import RegisterPage from './pages/account/RegisterPage'
import ProfilePage from './pages/account/ProfilePage'
import IdentityVerificationPage from './pages/host/IdentityVerificationPage'
import HostDashboardPage from './pages/host/HostDashboardPage'
import SpaceFormPage from './pages/host/SpaceFormPage'
import SpaceAvailabilityPage from './pages/host/SpaceAvailabilityPage'
import BookVisitPage from './pages/host/BookVisitPage'
import AdminIdentityPage from './pages/admin/AdminIdentityPage'
import AdminSpacesPage from './pages/admin/AdminSpacesPage'
import AdminVisitsPage from './pages/admin/AdminVisitsPage'
import NotFoundPage from './pages/NotFoundPage'

// Every page of the app and its URL.
// Login protection (ProtectedRoute) is added around these routes in Phase 1.B.
export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        <Route path="/host" element={<HostDashboardPage />} />
        <Route path="/host/verify-id" element={<IdentityVerificationPage />} />
        <Route path="/host/spaces/new" element={<SpaceFormPage />} />
        <Route path="/host/spaces/:id/edit" element={<SpaceFormPage />} />
        <Route path="/host/spaces/:id/availability" element={<SpaceAvailabilityPage />} />
        <Route path="/host/spaces/:id/visit" element={<BookVisitPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="/admin/identity" replace />} />
        <Route path="identity" element={<AdminIdentityPage />} />
        <Route path="spaces" element={<AdminSpacesPage />} />
        <Route path="visits" element={<AdminVisitsPage />} />
      </Route>
    </Routes>
  )
}
