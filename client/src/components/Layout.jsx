// Layout.jsx — navbar + page container around every logged-in page
// Owner: Whole team (shared)

import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

export default function Layout() {
  return (
    <>
      <Navbar />
      <main className="app-main">
        <Outlet />
      </main>
    </>
  );
}
