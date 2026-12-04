import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

const STATUS_OPTIONS = ['assigned','in_progress','submitted','approved','sent_back'];
const PRIORITY_OPTIONS = ['low','medium','high'];

function StatusBadge({ status }) {
  return <span className={`badge-${status}`}>{status.replace('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}</span>;
}

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [filters, setFilters] = useState({ status: '', priority: '', overdue: false });
  const [showCreate, setShowCreate] = useState(false);
  const [users, setUsers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [form, setForm] = useState({ title:'', description:'', priority:'medium', due_date:'', assigned_to:'', assigned_batch:'', department:'' });
  const [loading, setLoading] = useState(false);

  const fetchTasks = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.priority) params.set('priority', filters.priority);
    if (filters.overdue) params.set('overdue', 'true');
    const { data } = await api.get(`/tasks?${params}`);
    setTasks(data);
  }, [filters]);

  useEffect(() => {
    fetchTasks();
    socket.on('task:created', fetchTasks);
    socket.on('task:updated', fetchTasks);
    socket.on('task:deleted', fetchTasks);
    return () => {
      socket.off('task:created', fetchTasks);
      socket.off('task:updated', fetchTasks);
      socket.off('task:deleted', fetchTasks);
    };
  }, [fetchTasks]);
  useEffect(() => {
    if (user?.role !== 'member') {
      api.get('/users?role=member&is_active=true').then(r => setUsers(r.data)).catch(() => {});
      api.get('/batches').then(r => setBatches(r.data)).catch(() => {});
    }
  }, [user]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/tasks', form);
      toast.success('Task created!');
      setShowCreate(false);
      setForm({ title:'', description:'', priority:'medium', due_date:'', assigned_to:'', assigned_batch:'', department:'' });
      fetchTasks();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    finally { setLoading(false); }
  };

  const handleExportCSV = async () => {
    try {
      const response = await api.get('/tasks/export/csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'tasks-export.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('CSV exported successfully!');
    } catch {
      toast.error('Failed to export CSV');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-gray-900">Tasks</h1>
        <div className="flex gap-2">
          <button onClick={handleExportCSV} className="btn-secondary text-sm">📥 Export CSV</button>
          {user?.role !== 'member' && (
            <button onClick={() => setShowCreate(true)} className="btn-primary">+ New Task</button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card py-4 flex flex-wrap gap-3 items-center">
        <select className="input w-40" value={filters.status} onChange={e => setFilters(f=>({...f,status:e.target.value}))}>
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
        </select>
        <select className="input w-36" value={filters.priority} onChange={e => setFilters(f=>({...f,priority:e.target.value}))}>
          <option value="">All Priorities</option>
          {PRIORITY_OPTIONS.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input type="checkbox" checked={filters.overdue} onChange={e=>setFilters(f=>({...f,overdue:e.target.checked}))} className="rounded" />
          Overdue only
        </label>
        <button onClick={() => setFilters({status:'',priority:'',overdue:false})} className="btn-secondary text-sm py-1.5">Clear</button>
      </div>

      {/* Task Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Title</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Assignee</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Priority</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Due</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {tasks.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-gray-400">No tasks found</td></tr>
              )}
              {tasks.map(task => {
                const isOverdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== 'approved';
                return (
                  <tr key={task.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <Link to={`/tasks/${task.id}`} className="font-medium text-gray-900 hover:text-primary-600">{task.title}</Link>
                      {task.batch_name && <p className="text-xs text-gray-400">Batch: {task.batch_name}</p>}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{task.assignee_name || '—'}</td>
                    <td className="px-5 py-3"><StatusBadge status={task.status} /></td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-semibold uppercase ${task.priority==='high'?'text-red-600':task.priority==='low'?'text-green-600':'text-yellow-600'}`}>{task.priority}</span>
                    </td>
                    <td className={`px-5 py-3 text-sm ${isOverdue?'text-red-600 font-medium':'text-gray-500'}`}>
                      {task.due_date ? new Date(task.due_date).toLocaleDateString() : '—'}
                      {isOverdue && ' ⚠️'}
                    </td>
                    <td className="px-5 py-3">
                      <Link to={`/tasks/${task.id}`} className="text-primary-600 hover:underline text-xs font-medium">View →</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6">
            <h2 className="text-lg font-bold mb-4">Create New Task</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <input className="input" value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea className="input min-h-[80px]" value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select className="input" value={form.priority} onChange={e=>setForm(f=>({...f,priority:e.target.value}))}>
                    {PRIORITY_OPTIONS.map(p=><option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                  <input type="datetime-local" className="input" value={form.due_date} onChange={e=>setForm(f=>({...f,due_date:e.target.value}))} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Assign to Member</label>
                <select className="input" value={form.assigned_to} onChange={e=>setForm(f=>({...f,assigned_to:e.target.value,assigned_batch:''}))}>
                  <option value="">— Select member —</option>
                  {users.map(u=><option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Or Assign to Batch</label>
                <select className="input" value={form.assigned_batch} onChange={e=>setForm(f=>({...f,assigned_batch:e.target.value,assigned_to:''}))}>
                  <option value="">— Select batch —</option>
                  {batches.filter(b=>b.is_active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={loading}>{loading?'Creating...':'Create Task'}</button>
                <button type="button" className="btn-secondary" onClick={()=>setShowCreate(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
