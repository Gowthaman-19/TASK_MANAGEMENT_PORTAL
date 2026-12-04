import React, { useEffect, useState, useCallback } from 'react';
import api from '../lib/api';
import socket from '../lib/socket';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';
import { formatISTDate } from '../lib/date';

function StatCard({ label, value, color, icon }) {
  return (
    <div className="card flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
        <span className="text-xl">{icon}</span>
      </div>
      <div>
        <p className="text-2xl font-bold text-gray-900">{value ?? '—'}</p>
        <p className="text-sm text-gray-500">{label}</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentTasks, setRecentTasks] = useState([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [studentProfile, setStudentProfile] = useState(null);
  const [batchSettings, setBatchSettings] = useState(null);
  const [mentorStudents, setMentorStudents] = useState([]);
  const [adminSummary, setAdminSummary] = useState(null);

  const loadDashboardTasks = useCallback(() => {
    api.get('/tasks/stats/overview').then((r) => setStats(r.data)).catch(() => {});
    api.get('/tasks?overdue=true').then((r) => setOverdueCount(r.data.length)).catch(() => {});
    api.get('/tasks').then((r) => setRecentTasks(r.data.slice(0, 5))).catch(() => {});
  }, []);

  useEffect(() => {
    loadDashboardTasks();
    socket.on('task:created', loadDashboardTasks);
    socket.on('task:updated', loadDashboardTasks);
    socket.on('task:deleted', loadDashboardTasks);
    return () => {
      socket.off('task:created', loadDashboardTasks);
      socket.off('task:updated', loadDashboardTasks);
      socket.off('task:deleted', loadDashboardTasks);
    };
  }, [loadDashboardTasks]);

  useEffect(() => {

    if (user?.role === 'student') {
      api.get('/student/profile').then((r) => {
        setStudentProfile(r.data.profile);
        setBatchSettings(r.data.batch_settings);
      }).catch(() => {});
    } else if (user?.role === 'mentor') {
      api.get('/mentor/students').then((r) => setMentorStudents(r.data)).catch(() => {});
    } else if (user?.role === 'admin') {
      Promise.all([api.get('/users'), api.get('/batches')])
        .then(([uRes, bRes]) => {
          const allUsers = uRes.data || [];
          setAdminSummary({
            students: allUsers.filter((u) => u.role === 'student' && u.is_active).length,
            mentors: allUsers.filter((u) => u.role === 'mentor' && u.is_active).length,
            batches: (bRes.data || []).filter((b) => b.is_active).length,
          });
        })
        .catch(() => {});
    }
  }, [user?.role]);

  const statusBadge = (status) => (
    <span className={`badge-${status}`}>
      {status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
    </span>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">
          Welcome back, {user?.name} ({user?.role})
        </p>
      </div>

      {/* Student Profile Summary */}
      {user?.role === 'student' && studentProfile && (
        <div className="card grid sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-gradient-to-r from-primary-50/70 to-white">
          <div>
            <p className="text-xs text-gray-500">SpireX Intern ID</p>
            <p className="font-mono font-bold text-primary-700 text-lg">{studentProfile.intern_id || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Batch</p>
            <p className="font-semibold text-gray-900">{studentProfile.batch_name || 'Unassigned'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Assigned Mentor</p>
            <p className="font-semibold text-gray-900">{studentProfile.mentor_name || 'Unassigned'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Internship Period</p>
            <p className="text-sm font-medium text-gray-800">
              {studentProfile.internship_start
                ? `${formatISTDate(studentProfile.internship_start)} → ${formatISTDate(studentProfile.internship_end)}`
                : '—'}
            </p>
          </div>
          {batchSettings && (
            <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t border-gray-100 text-xs text-gray-600 flex flex-wrap gap-4">
              <span>🎯 Required Tasks: <strong>{batchSettings.required_task_completion_pct}%</strong></span>
              <span>📅 Min Attendance: <strong>{batchSettings.min_attendance_pct}%</strong></span>
              <span>📜 Certificate Mode: <strong className="capitalize">{batchSettings.certificate_approval_mode}</strong></span>
            </div>
          )}
        </div>
      )}

      {/* Admin Foundation Summary */}
      {user?.role === 'admin' && adminSummary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Active Students" value={adminSummary.students} color="bg-green-100" icon="🎓" />
          <StatCard label="Active Mentors" value={adminSummary.mentors} color="bg-blue-100" icon="🧑‍🏫" />
          <StatCard label="Active Batches" value={adminSummary.batches} color="bg-purple-100" icon="🗂️" />
        </div>
      )}

      {/* Mentor Assigned Students Summary */}
      {user?.role === 'mentor' && (
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold">My Assigned Students ({mentorStudents.length})</h2>
            <Link to="/users" className="text-primary-600 text-sm hover:underline">View all →</Link>
          </div>
          {mentorStudents.length === 0 ? (
            <p className="text-gray-400 text-sm">No students assigned yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {mentorStudents.slice(0, 6).map((s) => (
                <div key={s.id} className="p-3 rounded-lg border border-gray-100 bg-gray-50/50">
                  <p className="font-medium text-gray-900 text-sm">{s.name}</p>
                  <p className="text-xs font-mono text-primary-700">{s.intern_id}</p>
                  <p className="text-xs text-gray-500 mt-1">{s.batch_name || 'No batch'}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Total Tasks" value={stats.total} color="bg-blue-100" icon="📋" />
          <StatCard label="In Progress" value={stats.in_progress} color="bg-yellow-100" icon="⚡" />
          <StatCard label="Submitted" value={stats.submitted} color="bg-purple-100" icon="📤" />
          <StatCard label="Approved" value={stats.approved} color="bg-green-100" icon="✅" />
          <StatCard label="Overdue" value={overdueCount} color="bg-red-100" icon="⚠️" />
          <StatCard label="Sent Back" value={stats.sent_back} color="bg-orange-100" icon="↩️" />
          <StatCard label="Assigned" value={stats.assigned} color="bg-indigo-100" icon="📌" />
        </div>
      )}

      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Recent Tasks</h2>
          <Link to="/tasks" className="text-primary-600 text-sm hover:underline">View all →</Link>
        </div>
        {recentTasks.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-8">No tasks yet</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-gray-100">
                  <th className="pb-3 font-medium text-gray-500">Task</th>
                  <th className="pb-3 font-medium text-gray-500">Status</th>
                  <th className="pb-3 font-medium text-gray-500">Priority</th>
                  <th className="pb-3 font-medium text-gray-500">Due (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentTasks.map((task) => (
                  <tr key={task.id} className="hover:bg-gray-50">
                    <td className="py-3">
                      <Link to={`/tasks/${task.id}`} className="font-medium text-gray-900 hover:text-primary-600">
                        {task.title}
                      </Link>
                      {task.assignee_name && <p className="text-xs text-gray-400">{task.assignee_name}</p>}
                    </td>
                    <td className="py-3">{statusBadge(task.status)}</td>
                    <td className="py-3">
                      <span className={`text-xs font-medium ${task.priority === 'high' ? 'text-red-600' : task.priority === 'low' ? 'text-green-600' : 'text-yellow-600'}`}>
                        {task.priority?.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 text-gray-500">{formatISTDate(task.due_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
