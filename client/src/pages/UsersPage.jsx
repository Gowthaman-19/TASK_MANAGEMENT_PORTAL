import React, { useEffect, useState } from 'react';
import api from '../lib/api';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { formatISTDate } from '../lib/date';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'student',
  user_type: 'intern',
  department: '',
  batch_id: '',
  mentor_id: '',
  internship_start: '',
  internship_end: '',
};

export default function UsersPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editForm, setEditForm] = useState({ batch_id: '', mentor_id: '', internship_start: '', internship_end: '' });
  const [loading, setLoading] = useState(false);
  const [filterRole, setFilterRole] = useState('');

  const fetchAll = async () => {
    const params = filterRole ? `?role=${filterRole}` : '';
    const requests = [api.get(`/users${params}`), api.get('/batches')];
    if (user?.role === 'admin') {
      requests.push(api.get('/users?role=mentor'));
    }
    const [u, b, m] = await Promise.all(requests);
    setUsers(u.data);
    setBatches(b.data);
    if (m) setMentors(m.data);
  };

  useEffect(() => {
    fetchAll();
  }, [filterRole]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/users', form);
      const idMsg = res.data.intern_id ? ` (${res.data.intern_id})` : '';
      toast.success(`User created${idMsg}!`);
      setShowCreate(false);
      setForm(EMPTY_FORM);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create user');
    } finally {
      setLoading(false);
    }
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setEditForm({
      batch_id: u.batch_id || '',
      mentor_id: u.mentor_id || '',
      internship_start: u.internship_start || '',
      internship_end: u.internship_end || '',
    });
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.put(`/users/${editingUser.id}`, editForm);
      toast.success('Student allocation updated');
      setEditingUser(null);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update');
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async (id) => {
    if (!confirm('Deactivate this user?')) return;
    await api.delete(`/users/${id}`);
    toast.success('User deactivated');
    fetchAll();
  };

  const roleColor = {
    admin: 'bg-purple-100 text-purple-700',
    mentor: 'bg-blue-100 text-blue-700',
    student: 'bg-green-100 text-green-700',
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {user?.role === 'mentor' ? 'My Assigned Students' : 'Users & Mentors'}
          </h1>
          <p className="text-sm text-gray-500">
            {user?.role === 'mentor'
              ? 'Students currently allocated to you'
              : 'Manage admins, mentors, and students with auto-generated SpireX Intern IDs'}
          </p>
        </div>
        {user?.role === 'admin' && (
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            + Add User
          </button>
        )}
      </div>

      {user?.role === 'admin' && (
        <div className="card py-3 flex gap-3 flex-wrap">
          {['', 'student', 'mentor', 'admin'].map((r) => (
            <button
              key={r}
              onClick={() => setFilterRole(r)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors capitalize ${
                filterRole === r ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {r || 'All'}
            </button>
          ))}
        </div>
      )}

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Intern ID</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Name</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Role</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Batch</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Mentor</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Internship Period</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-gray-400">
                    No users found
                  </td>
                </tr>
              )}
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-mono text-xs text-gray-600">{u.intern_id || '—'}</td>
                  <td className="px-5 py-3">
                    <p className="font-medium text-gray-900">{u.name}</p>
                    <p className="text-xs text-gray-400">{u.email}</p>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${roleColor[u.role] || 'bg-gray-100'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-gray-600">{u.batch_name || '—'}</td>
                  <td className="px-5 py-3 text-gray-600">{u.mentor_name || '—'}</td>
                  <td className="px-5 py-3 text-gray-500 text-xs">
                    {u.internship_start ? `${formatISTDate(u.internship_start)} → ${u.internship_end ? formatISTDate(u.internship_end) : 'ongoing'}` : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-3 flex gap-3 items-center">
                    <Link to={`/performance/${u.id}`} className="text-primary-600 hover:underline text-xs font-medium">
                      Performance
                    </Link>
                    {user?.role === 'admin' && u.role === 'student' && (
                      <button onClick={() => openEdit(u)} className="text-gray-600 hover:underline text-xs">
                        Assign
                      </button>
                    )}
                    {user?.role === 'admin' && u.is_active === 1 && u.id !== user.id && (
                      <button onClick={() => handleDeactivate(u.id)} className="text-red-500 hover:underline text-xs">
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 my-8">
            <h2 className="text-lg font-bold mb-4">Add New User</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <input className="input" placeholder="Full Name *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
              <input className="input" type="email" placeholder="Email *" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
              <input className="input" type="password" placeholder="Initial Password *" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required />
              <div className="grid grid-cols-2 gap-3">
                <select
                  className="input"
                  value={form.role}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value, user_type: e.target.value === 'student' ? 'intern' : 'employee' }))}
                >
                  <option value="student">Student (Intern)</option>
                  <option value="mentor">Mentor</option>
                  <option value="admin">Admin</option>
                </select>
                <select className="input" value={form.user_type} onChange={(e) => setForm((f) => ({ ...f, user_type: e.target.value }))}>
                  <option value="intern">Intern</option>
                  <option value="employee">Employee</option>
                </select>
              </div>
              <input className="input" placeholder="Department (optional)" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} />

              {form.role === 'student' && (
                <>
                  <p className="text-xs text-primary-700 bg-primary-50 px-3 py-2 rounded-lg">
                    Intern ID (e.g. SPX-2026-001) will be generated automatically.
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <select className="input" value={form.batch_id} onChange={(e) => setForm((f) => ({ ...f, batch_id: e.target.value }))}>
                      <option value="">Select Batch…</option>
                      {batches.filter((b) => b.is_active).map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                    <select className="input" value={form.mentor_id} onChange={(e) => setForm((f) => ({ ...f, mentor_id: e.target.value }))}>
                      <option value="">Assign Mentor…</option>
                      {mentors.filter((m) => m.is_active).map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-gray-500">Internship Start</label>
                      <input type="date" className="input" value={form.internship_start} onChange={(e) => setForm((f) => ({ ...f, internship_start: e.target.value }))} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">Internship End</label>
                      <input type="date" className="input" value={form.internship_end} onChange={(e) => setForm((f) => ({ ...f, internship_end: e.target.value }))} />
                    </div>
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={loading}>{loading ? 'Creating…' : 'Create User'}</button>
                <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Batch / Mentor Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-1">Assign Student</h2>
            <p className="text-xs text-gray-500 mb-4">{editingUser.name} ({editingUser.intern_id})</p>
            <form onSubmit={handleEditSave} className="space-y-3">
              <div>
                <label className="text-xs text-gray-500">Batch</label>
                <select className="input" value={editForm.batch_id} onChange={(e) => setEditForm((f) => ({ ...f, batch_id: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {batches.filter((b) => b.is_active).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">Mentor</label>
                <select className="input" value={editForm.mentor_id} onChange={(e) => setEditForm((f) => ({ ...f, mentor_id: e.target.value }))}>
                  <option value="">Unassigned</option>
                  {mentors.filter((m) => m.is_active).map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500">Start Date</label>
                  <input type="date" className="input" value={editForm.internship_start} onChange={(e) => setEditForm((f) => ({ ...f, internship_start: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-gray-500">End Date</label>
                  <input type="date" className="input" value={editForm.internship_end} onChange={(e) => setEditForm((f) => ({ ...f, internship_end: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={loading}>{loading ? 'Saving…' : 'Save Assignment'}</button>
                <button type="button" className="btn-secondary" onClick={() => setEditingUser(null)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
