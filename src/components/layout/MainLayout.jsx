import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'

// Wraps every non-admin page: the navbar on top, then the page itself (<Outlet />).
export default function MainLayout() {
  return (
    <>
      <Navbar />
      <main>
        <Outlet />
      </main>
    </>
  )
}
