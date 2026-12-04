import React, { useEffect, useState } from 'react';
import api from '../lib/api';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

export default function BatchesPage() {
  const { user } = useAuth();
  const [batches, setBatches] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', start_date: '', end_date: '' });
  const [settingsBatch, setSettingsBatch] = useState(null);
  const [settingsForm, setSettingsForm] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchBatches = () => api.get('/batches').then((r) => setBatches(r.data));
  useEffect(() => {
    fetchBatches();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/batches', form);
      toast.success('Batch created with snapshotted default rules!');
      setShowCreate(false);
      setForm({ name: '', description: '', start_date: '', end_date: '' });
      fetchBatches();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    } finally {
      setLoading(false);
    }
  };

  const openSettings = async (batch) => {
    try {
      const res = await api.get(`/batches/${batch.id}/settings`);
      setSettingsBatch(batch);
      setSettingsForm(res.data);
    } catch {
      toast.error('Failed to load batch settings');
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.put(`/batches/${settingsBatch.id}/settings`, settingsForm);
      toast.success('Batch settings updated');
      setSettingsBatch(null);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (b) => {
    await api.put(`/batches/${b.id}`, { is_active: b.is_active ? 0 : 1 });
    toast.success(b.is_active ? 'Batch deactivated' : 'Batch activated');
    fetchBatches();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Batches & Settings</h1>
          <p className="text-sm text-gray-500">Eligibility and attendance rules are snapshotted per batch at creation</p>
        </div>
        {user?.role === 'admin' && (
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            + New Batch
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {batches.length === 0 && <div className="card text-center text-gray-400 py-10 col-span-3">No batches yet</div>}
        {batches.map((b) => (
          <div key={b.id} className="card flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between mb-2">
                <h3 className="font-bold text-gray-900">{b.name}</h3>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${b.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  {b.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              {b.description && <p className="text-sm text-gray-500 mb-3">{b.description}</p>}
              <div className="text-xs text-gray-500 space-y-1">
                <p>👥 Students: {b.student_count ?? 0}</p>
                {b.start_date && <p>📅 Start: {b.start_date}</p>}
                {b.end_date && <p>🏁 End: {b.end_date}</p>}
              </div>
            </div>
            {user?.role === 'admin' && (
              <div className="mt-4 flex gap-2">
                <button onClick={() => openSettings(b)} className="btn-primary text-xs py-1.5 flex-1">
                  ⚙️ Rules
                </button>
                <button onClick={() => toggleActive(b)} className="btn-secondary text-xs py-1.5 flex-1">
                  {b.is_active ? 'Deactivate' : 'Reactivate'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-4">Create Batch</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <input className="input" placeholder="Batch Name (e.g. SpireX Summer 2026) *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
              <textarea className="input" placeholder="Description (optional)" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500">Start Date</label>
                  <input type="date" className="input" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-gray-500">End Date</label>
                  <input type="date" className="input" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={loading}>{loading ? 'Creating…' : 'Create'}</button>
                <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {settingsBatch && settingsForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 my-8">
            <h2 className="text-lg font-bold mb-1">Batch Rules — {settingsBatch.name}</h2>
            <p className="text-xs text-gray-500 mb-4">Snapshotted settings for this batch</p>
            <form onSubmit={saveSettings} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-600">Required Task Completion (%)</label>
                  <input type="number" min="0" max="100" className="input" value={settingsForm.required_task_completion_pct} onChange={(e) => setSettingsForm((s) => ({ ...s, required_task_completion_pct: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-gray-600">Minimum Attendance (%)</label>
                  <input type="number" min="0" max="100" className="input" value={settingsForm.min_attendance_pct} onChange={(e) => setSettingsForm((s) => ({ ...s, min_attendance_pct: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-600">Meeting Grace Period (mins)</label>
                  <input type="number" min="0" max="60" className="input" value={settingsForm.meeting_grace_minutes} onChange={(e) => setSettingsForm((s) => ({ ...s, meeting_grace_minutes: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-gray-600">Late Attendance Weight</label>
                  <select className="input" value={settingsForm.late_attendance_weight} onChange={(e) => setSettingsForm((s) => ({ ...s, late_attendance_weight: e.target.value }))}>
                    <option value="1">Full Present (1.0)</option>
                    <option value="0.5">Half Present (0.5)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-600">Count Late-Approved Tasks</label>
                  <select className="input" value={settingsForm.count_late_approved_tasks} onChange={(e) => setSettingsForm((s) => ({ ...s, count_late_approved_tasks: e.target.value }))}>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-600">Certificate Approval</label>
                  <select className="input" value={settingsForm.certificate_approval_mode} onChange={(e) => setSettingsForm((s) => ({ ...s, certificate_approval_mode: e.target.value }))}>
                    <option value="automatic">Automatic</option>
                    <option value="manual">Admin Must Approve</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-600">Allow Late Submissions</label>
                <select className="input" value={settingsForm.allow_late_submissions} onChange={(e) => setSettingsForm((s) => ({ ...s, allow_late_submissions: e.target.value }))}>
                  <option value="true">Yes (flagged as late)</option>
                  <option value="false">No</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={loading}>{loading ? 'Saving…' : 'Save Rules'}</button>
                <button type="button" className="btn-secondary" onClick={() => setSettingsBatch(null)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
