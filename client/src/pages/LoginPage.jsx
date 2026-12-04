import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.name}!`);
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-slate-950 px-4">
      {/* Animated background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary-600/30 blur-3xl animate-pulse" />
        <div
          className="absolute top-1/2 -right-32 h-96 w-96 rounded-full bg-indigo-500/25 blur-3xl animate-pulse"
          style={{ animationDelay: '1.2s', animationDuration: '4s' }}
        />
        <div
          className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-cyan-500/20 blur-3xl animate-pulse"
          style={{ animationDelay: '2.4s', animationDuration: '5s' }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.12),transparent_60%)]" />
      </div>

      {/* Login Card */}
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/15 bg-white/95 backdrop-blur-xl shadow-2xl p-8 sm:p-10 transition-all duration-500 animate-[fadeIn_0.5s_ease-out]">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-primary-600 to-indigo-600 rounded-2xl shadow-lg shadow-primary-600/30 mb-4 transition-transform duration-300 hover:scale-105 hover:rotate-3">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary-600 mb-1">
            {greeting}
          </p>
          <h1 className="text-2xl font-bold text-gray-900">Task Management Portal</h1>
          <p className="text-gray-500 text-sm mt-1">Sign in to create, update, and track tasks</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="group">
            <label className="block text-sm font-medium text-gray-700 mb-1 transition-colors group-focus-within:text-primary-600">
              Email
            </label>
            <input
              type="email"
              className="input transition-all duration-200 focus:scale-[1.01]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />
          </div>

          <div className="group">
            <label className="block text-sm font-medium text-gray-700 mb-1 transition-colors group-focus-within:text-primary-600">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                className="input pr-12 transition-all duration-200 focus:scale-[1.01]"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-gray-500 hover:text-primary-600 transition-colors"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary w-full py-3 flex items-center justify-center gap-2 shadow-lg shadow-primary-600/25 transition-all duration-200 hover:shadow-primary-600/40 active:scale-[0.99]"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Sign In</span>
            )}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-gray-400">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
          <span>Real-time workspace sync enabled</span>
        </div>
      </div>
    </div>
  );
}
