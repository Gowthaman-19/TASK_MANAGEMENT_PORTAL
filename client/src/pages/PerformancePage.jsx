import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../lib/api';

export default function PerformancePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/users/${id}/performance`).then(r => { setData(r.data); setLoading(false); }).catch(() => navigate('/users'));
  }, [id]);

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">Loading…</div>;
  if (!data) return null;

  const { user, total_tasks, approved, late_submissions, average_rating, on_time_rate, tasks_by_status } = data;

  const handleDownloadCertificate = async () => {
    try {
      const response = await api.get(`/users/${id}/certificate`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Certificate-${user?.name?.replace(/\\s+/g, '_') || 'Intern'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      alert('Failed to generate certificate');
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="text-sm text-gray-400 hover:text-gray-600">← Back</button>
        <button onClick={handleDownloadCertificate} className="btn-primary text-sm flex items-center gap-1.5">
          <span>🎓</span> Download Certificate (PDF)
        </button>
      </div>

      <div className="card">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary-100 rounded-2xl flex items-center justify-center text-primary-700 font-bold text-xl">
            {user?.name?.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{user?.name}</h1>
            <p className="text-sm text-gray-500">{user?.email}</p>
            {user?.internship_start && (
              <p className="text-xs text-gray-400 mt-0.5">
                Internship: {user.internship_start} → {user.internship_end || 'ongoing'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Tasks', value: total_tasks, icon: '📋', color: 'bg-blue-50 text-blue-700' },
          { label: 'Approved', value: approved, icon: '✅', color: 'bg-green-50 text-green-700' },
          { label: 'On-Time Rate', value: on_time_rate || 'N/A', icon: '⏱️', color: 'bg-indigo-50 text-indigo-700' },
          { label: 'Avg. Rating', value: average_rating ? `${average_rating} ★` : 'N/A', icon: '⭐', color: 'bg-yellow-50 text-yellow-700' },
        ].map(s => (
          <div key={s.label} className={`rounded-xl p-4 ${s.color}`}>
            <div className="text-2xl mb-1">{s.icon}</div>
            <div className="text-xl font-bold">{s.value}</div>
            <div className="text-xs font-medium opacity-75">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Task breakdown */}
      <div className="card">
        <h2 className="font-semibold text-gray-900 mb-4">Task Breakdown</h2>
        <div className="space-y-2">
          {Object.entries(tasks_by_status).map(([status, count]) => {
            const pct = total_tasks > 0 ? Math.round((count / total_tasks) * 100) : 0;
            const colors = { assigned:'bg-blue-500', in_progress:'bg-yellow-500', submitted:'bg-purple-500', approved:'bg-green-500', sent_back:'bg-red-500' };
            return (
              <div key={status}>
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>{status.replace('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}</span>
                  <span className="font-medium">{count} ({pct}%)</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${colors[status]}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        {late_submissions > 0 && (
          <p className="text-sm text-red-500 mt-4">⚠️ {late_submissions} late submission{late_submissions > 1 ? 's' : ''}</p>
        )}
      </div>
    </div>
  );
}
