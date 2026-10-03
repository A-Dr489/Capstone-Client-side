import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import AccountBanner from './AccountBanner'

// Wraps every non-admin page: the navbar, the account banner (when needed), then the page (<Outlet />).
export default function MainLayout() {
  return (
    <>
      <Navbar />
      <AccountBanner />
      <main>
        <Outlet />
      </main>
    </>
  )
}
