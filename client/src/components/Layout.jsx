import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: '🏠', roles: ['admin', 'mentor', 'student'] },
  { path: '/tasks', label: 'Tasks', icon: '📋', roles: ['admin', 'mentor', 'student'] },
  { path: '/users', label: 'Users & Mentors', icon: '👥', roles: ['admin', 'mentor'] },
  { path: '/batches', label: 'Batches & Settings', icon: '🗂️', roles: ['admin'] },
  { path: '/reports', label: 'Reports', icon: '📊', roles: ['admin', 'mentor', 'student'] },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const roleColor = {
    admin: 'bg-purple-100 text-purple-700',
    mentor: 'bg-blue-100 text-blue-700',
    student: 'bg-green-100 text-green-700',
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-white shadow-lg transform transition-transform lg:relative lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex flex-col h-full">
          <div className="flex items-center gap-3 p-6 border-b border-gray-100">
            <div className="w-9 h-9 bg-primary-600 rounded-xl flex items-center justify-center">
              <span className="text-white text-sm font-bold">SX</span>
            </div>
            <div>
              <p className="font-bold text-gray-900 text-sm leading-tight">SpireX Foundation</p>
              <p className="text-xs text-gray-400">Internship Portal</p>
            </div>
          </div>

          <nav className="flex-1 p-4 space-y-1">
            {navItems
              .filter((item) => item.roles.includes(user?.role))
              .map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                    ${location.pathname.startsWith(item.path)
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                >
                  <span>{item.icon}</span>
                  {item.path === '/users' && user?.role === 'mentor' ? 'My Students' : item.label}
                </Link>
              ))}
          </nav>

          <div className="p-4 border-t border-gray-100">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-sm">
                {user?.name?.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{user?.name}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${roleColor[user?.role] || 'bg-gray-100 text-gray-700'}`}>
                    {user?.role}
                  </span>
                  {user?.student_profile?.intern_id && (
                    <span className="text-[11px] font-mono text-gray-500">{user.student_profile.intern_id}</span>
                  )}
                </div>
              </div>
            </div>
            <button onClick={handleLogout} className="w-full text-left text-sm text-gray-500 hover:text-red-600 transition-colors px-2 py-1">
              🚪 Sign out
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3 lg:hidden">
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg hover:bg-gray-100">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <span className="font-semibold text-gray-900">SpireX Internship Portal</span>
        </header>
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
