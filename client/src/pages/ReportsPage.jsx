import React, { useEffect, useState } from 'react';
import api from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

export default function ReportsPage() {
  const { user } = useAuth();
  const [weeklyReports, setWeeklyReports] = useState([]);
  const [missed, setMissed] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [tab, setTab] = useState('weekly');
  const [form, setForm] = useState({ week_start: '', content: '' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/reports/weekly').then(r => setWeeklyReports(r.data)).catch(() => {});
    if (user?.role !== 'member') {
      api.get('/reports/missed-weekly').then(r => setMissed(r.data)).catch(() => {});
      if (user?.role === 'admin') {
        api.get('/reports/audit').then(r => setAuditLogs(r.data)).catch(() => {});
      }
    }
  }, [user]);

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/reports/weekly', form);
      toast.success('Weekly report submitted!');
      setForm({ week_start: '', content: '' });
      api.get('/reports/weekly').then(r => setWeeklyReports(r.data));
    } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    finally { setLoading(false); }
  };

  const tabs = [
    { id: 'weekly', label: '📝 Weekly Reports' },
    ...(user?.role !== 'member' ? [{ id: 'missed', label: '⚠️ Missed Reports' }] : []),
    ...(user?.role === 'admin' ? [{ id: 'audit', label: '📋 Audit Log' }] : []),
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-gray-900">Reports</h1>

      {/* Intern submit report form */}
      {user?.role === 'member' && (
        <div className="card">
          <h2 className="font-semibold text-gray-900 mb-4">Submit Weekly Progress Report</h2>
          <form onSubmit={handleSubmitReport} className="space-y-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Week Starting (Monday)</label>
              <input type="date" className="input w-56" value={form.week_start} onChange={e=>setForm(f=>({...f,week_start:e.target.value}))} required />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">What did you accomplish this week?</label>
              <textarea className="input min-h-[120px]" value={form.content} onChange={e=>setForm(f=>({...f,content:e.target.value}))} placeholder="Describe your tasks, learnings, and blockers…" required />
            </div>
            <button type="submit" className="btn-primary" disabled={loading}>{loading?'Submitting…':'Submit Report'}</button>
          </form>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200 flex gap-1">
        {tabs.map(t => (
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab===t.id?'border-primary-600 text-primary-600':'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Weekly Reports */}
      {tab === 'weekly' && (
        <div className="space-y-3">
          {weeklyReports.length === 0 && <div className="card text-center text-gray-400 py-10">No reports yet</div>}
          {weeklyReports.map(r => (
            <div key={r.id} className="card">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-medium text-gray-900">{r.intern_name || 'You'}</span>
                  <span className="text-xs text-gray-400 ml-2">{r.intern_email}</span>
                </div>
                <span className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded-full">Week of {r.week_start}</span>
              </div>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{r.content}</p>
              <p className="text-xs text-gray-400 mt-2">Submitted {new Date(r.submitted_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}

      {/* Missed Reports */}
      {tab === 'missed' && (
        <div className="card">
          <h2 className="font-semibold mb-4 text-gray-800">⚠️ Interns who have NOT submitted this week's report</h2>
          {missed.length === 0
            ? <p className="text-green-600 text-sm">🎉 All interns have submitted their weekly reports!</p>
            : <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left border-b"><th className="pb-2 font-medium text-gray-500">Name</th><th className="pb-2 font-medium text-gray-500">Email</th><th className="pb-2 font-medium text-gray-500">Batch</th></tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {missed.map(u => (
                    <tr key={u.id}><td className="py-2 font-medium">{u.name}</td><td className="py-2 text-gray-500">{u.email}</td><td className="py-2 text-gray-400">{u.batch_name||'—'}</td></tr>
                  ))}
                </tbody>
              </table></div>}
        </div>
      )}

      {/* Audit Log */}
      {tab === 'audit' && (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b"><tr>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Action</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">By</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Details</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Time</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-50">
                {auditLogs.length === 0 && <tr><td colSpan={4} className="text-center py-8 text-gray-400">No audit logs</td></tr>}
                {auditLogs.map(l => (
                  <tr key={l.id} className="hover:bg-gray-50">
                    <td className="px-5 py-2.5"><code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">{l.action}</code></td>
                    <td className="px-5 py-2.5 text-gray-600">{l.user_name||'System'}</td>
                    <td className="px-5 py-2.5 text-gray-500 max-w-xs truncate">{l.details||l.entity_id}</td>
                    <td className="px-5 py-2.5 text-gray-400 text-xs">{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
