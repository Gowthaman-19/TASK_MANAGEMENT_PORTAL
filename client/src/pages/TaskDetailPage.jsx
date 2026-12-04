import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import socket from '../lib/socket';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

function StatusBadge({ status }) {
  return <span className={`badge-${status} text-sm`}>{status.replace('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}</span>;
}

function StarRating({ value, onChange }) {
  return (
    <div className="flex gap-1">
      {[1,2,3,4,5].map(n => (
        <button key={n} type="button" onClick={() => onChange(n)}
          className={`text-2xl transition-transform hover:scale-110 ${n <= value ? 'text-yellow-400' : 'text-gray-300'}`}>★</button>
      ))}
    </div>
  );
}

export default function TaskDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  // Submit form state
  const [submitType, setSubmitType] = useState('note');
  const [submitContent, setSubmitContent] = useState('');
  const [submitFile, setSubmitFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // Review state
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewing, setReviewing] = useState(false);

  // Comments state
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  // Edit modal state
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ title: '', description: '', priority: 'medium', due_date: '', department: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchComments = useCallback(async () => {
    try {
      const { data } = await api.get(`/tasks/${id}/comments`);
      setComments(data);
    } catch {}
  }, [id]);

  const fetchTask = useCallback(async () => {
    try {
      const { data } = await api.get(`/tasks/${id}`);
      setTask(data);
      fetchComments();
    } catch { toast.error('Task not found'); navigate('/tasks'); }
    finally { setLoading(false); }
  }, [id, fetchComments, navigate]);

  useEffect(() => {
    fetchTask();
    const onTaskUpdated = (payload) => { if (payload?.id === id) fetchTask(); };
    const onTaskCommented = (payload) => { if (payload?.taskId === id) fetchComments(); };
    const onTaskDeleted = (payload) => { if (payload?.id === id) { toast.error('Task was deleted'); navigate('/tasks'); } };
    socket.on('task:updated', onTaskUpdated);
    socket.on('task:commented', onTaskCommented);
    socket.on('task:deleted', onTaskDeleted);
    return () => {
      socket.off('task:updated', onTaskUpdated);
      socket.off('task:commented', onTaskCommented);
      socket.off('task:deleted', onTaskDeleted);
    };
  }, [id, fetchTask, fetchComments, navigate]);

  const handleStatusChange = async (newStatus) => {
    try {
      await api.put(`/tasks/${id}/status`, { status: newStatus });
      toast.success('Status updated');
      fetchTask();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('submission_type', submitType);
      fd.append('submission_content', submitContent);
      if (submitFile) fd.append('file', submitFile);
      await api.put(`/tasks/${id}/submit`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Task submitted!');
      fetchTask();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    finally { setSubmitting(false); }
  };

  const handleReview = async (action) => {
    setReviewing(true);
    try {
      await api.put(`/tasks/${id}/review`, { action, feedback: reviewFeedback, rating: reviewRating || undefined });
      toast.success(action === 'approve' ? '✅ Task approved!' : '↩️ Task sent back');
      setReviewFeedback(''); setReviewRating(0);
      fetchTask();
    } catch (err) { toast.error(err.response?.data?.error || 'Failed'); }
    finally { setReviewing(false); }
  };

  const handleDelete = async () => {
    if (!confirm('Delete this task?')) return;
    await api.delete(`/tasks/${id}`);
    toast.success('Task deleted');
    navigate('/tasks');
  };

  const openEdit = () => {
    setEditForm({
      title: task.title || '',
      description: task.description || '',
      priority: task.priority || 'medium',
      due_date: task.due_date ? task.due_date.slice(0, 16) : '',
      department: task.department || ''
    });
    setShowEdit(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await api.put(`/tasks/${id}`, editForm);
      toast.success('Task updated!');
      setShowEdit(false);
      fetchTask();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update task');
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">Loading…</div>;
  if (!task) return null;

  const canSubmit = user.role === 'member' && task.assigned_to === user.id && ['assigned','in_progress','sent_back'].includes(task.status);
  const canReview = ['admin','mentor'].includes(user.role) && task.status === 'submitted';
  const canStart = user.role === 'member' && task.assigned_to === user.id && task.status === 'assigned';

  return (
    <div className="max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <button onClick={() => navigate('/tasks')} className="text-sm text-gray-400 hover:text-gray-600 mb-2">← Back to Tasks</button>
          <h1 className="text-2xl font-bold text-gray-900">{task.title}</h1>
          <div className="flex items-center gap-3 mt-2">
            <StatusBadge status={task.status} />
            <span className={`text-xs font-semibold uppercase ${task.priority==='high'?'text-red-600':task.priority==='low'?'text-green-600':'text-yellow-600'}`}>{task.priority} priority</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {['admin', 'mentor'].includes(user.role) && (
            <button onClick={openEdit} className="btn-secondary text-sm">Edit</button>
          )}
          {user.role === 'admin' && (
            <button onClick={handleDelete} className="btn-danger text-sm">Delete</button>
          )}
        </div>
      </div>

      {/* Task Info */}
      <div className="card space-y-4">
        {task.description && <p className="text-gray-700">{task.description}</p>}
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><span className="text-gray-500">Assignee:</span> <span className="font-medium">{task.assignee_name || '—'}</span></div>
          <div><span className="text-gray-500">Assigned by:</span> <span className="font-medium">{task.assigner_name || '—'}</span></div>
          <div><span className="text-gray-500">Due Date:</span> <span className={`font-medium ${task.due_date && new Date(task.due_date)<new Date() && task.status!=='approved' ? 'text-red-600' : ''}`}>{task.due_date ? new Date(task.due_date).toLocaleString() : '—'}</span></div>
          <div><span className="text-gray-500">Batch:</span> <span className="font-medium">{task.batch_name || '—'}</span></div>
          <div><span className="text-gray-500">Created:</span> <span className="font-medium">{new Date(task.created_at).toLocaleDateString()}</span></div>
          <div><span className="text-gray-500">Department:</span> <span className="font-medium">{task.department || '—'}</span></div>
        </div>
      </div>

      {/* Start Task Button */}
      {canStart && (
        <div className="card bg-blue-50 border-blue-100">
          <p className="text-sm text-blue-700 mb-3">Ready to begin? Mark this task as In Progress.</p>
          <button onClick={() => handleStatusChange('in_progress')} className="btn-primary">▶ Start Task</button>
        </div>
      )}

      {/* Submission panel */}
      {canSubmit && (
        <div className="card">
          <h3 className="font-semibold text-gray-900 mb-4">Submit Your Work</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex gap-3">
              {['note','link','file'].map(t => (
                <label key={t} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${submitType===t?'border-primary-500 bg-primary-50 text-primary-700':'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                  <input type="radio" className="sr-only" value={t} checked={submitType===t} onChange={()=>setSubmitType(t)} />
                  {t==='note'?'📝':t==='link'?'🔗':'📁'} {t.charAt(0).toUpperCase()+t.slice(1)}
                </label>
              ))}
            </div>
            {submitType === 'file' ? (
              <input type="file" onChange={e=>setSubmitFile(e.target.files[0])} className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 file:font-medium hover:file:bg-primary-100" />
            ) : (
              <textarea className="input min-h-[100px]" value={submitContent} onChange={e=>setSubmitContent(e.target.value)}
                placeholder={submitType==='link'?'Paste GitHub/Drive/Figma link…':'Describe your progress or deliverable…'} required />
            )}
            <button type="submit" className="btn-primary" disabled={submitting}>{submitting?'Submitting…':'Submit Work'}</button>
          </form>
        </div>
      )}

      {/* Submission details */}
      {task.submission_type && (
        <div className="card bg-purple-50 border-purple-100">
          <h3 className="font-semibold text-purple-900 mb-3">📤 Submission</h3>
          <p className="text-sm text-purple-700 mb-1"><span className="font-medium">Type:</span> {task.submission_type}</p>
          {task.submission_content && <p className="text-sm text-purple-800 break-all">{task.submission_content}</p>}
          {task.submission_file_path && (
            <a href={`/uploads/${task.submission_file_path}`} target="_blank" rel="noreferrer" className="text-sm text-primary-600 hover:underline mt-1 inline-block">📎 View uploaded file</a>
          )}
        </div>
      )}

      {/* Feedback panel */}
      {task.feedback && (
        <div className={`card ${task.status==='approved'?'bg-green-50 border-green-100':'bg-orange-50 border-orange-100'}`}>
          <h3 className={`font-semibold mb-2 ${task.status==='approved'?'text-green-900':'text-orange-900'}`}>
            {task.status==='approved'?'✅ Approved':'↩️ Sent Back'}
          </h3>
          <p className="text-sm text-gray-700">{task.feedback}</p>
          {task.rating && (
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-gray-500">Rating:</span>
              <span className="text-yellow-500">{'★'.repeat(task.rating)}{'☆'.repeat(5-task.rating)}</span>
            </div>
          )}
        </div>
      )}

      {/* Review panel */}
      {canReview && (
        <div className="card">
          <h3 className="font-semibold text-gray-900 mb-4">Review Submission</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Rating</label>
              <StarRating value={reviewRating} onChange={setReviewRating} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Feedback</label>
              <textarea className="input min-h-[90px]" value={reviewFeedback} onChange={e=>setReviewFeedback(e.target.value)} placeholder="Leave feedback for the intern…" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => handleReview('approve')} className="btn-primary flex-1" disabled={reviewing}>✅ Approve</button>
              <button onClick={() => handleReview('send_back')} className="btn-danger flex-1" disabled={reviewing}>↩️ Send Back</button>
            </div>
          </div>
        </div>
      )}

      {/* Task Comments & Discussion */}
      <div className="card">
        <h3 className="font-semibold text-gray-900 mb-4">💬 Discussion & Activity ({comments.length})</h3>
        
        <div className="space-y-3 mb-4 max-h-72 overflow-y-auto">
          {comments.length === 0 ? (
            <p className="text-sm text-gray-400">No comments yet. Start a discussion below.</p>
          ) : (
            comments.map(c => (
              <div key={c.id} className="p-3 bg-gray-50 rounded-lg text-sm border border-gray-100">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-gray-900">
                    {c.user_name} <span className="text-xs text-gray-400">({c.user_role})</span>
                  </span>
                  <span className="text-xs text-gray-400">{new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p className="text-gray-700 whitespace-pre-wrap">{c.content}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!commentText.trim()) return;
          setSubmittingComment(true);
          try {
            await api.post(`/tasks/${id}/comments`, { content: commentText });
            setCommentText('');
            fetchComments();
          } catch {
            toast.error('Failed to post comment');
          } finally {
            setSubmittingComment(false);
          }
        }} className="flex gap-2">
          <input
            className="input flex-1"
            placeholder="Type a message or question..."
            value={commentText}
            onChange={e => setCommentText(e.target.value)}
          />
          <button type="submit" className="btn-primary text-sm px-4" disabled={submittingComment || !commentText.trim()}>
            Send
          </button>
        </form>
      </div>

      {/* Edit Task Modal */}
      {showEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6">
            <h2 className="text-lg font-bold mb-4">Edit Task</h2>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                <input className="input" value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea className="input min-h-[80px]" value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select className="input" value={editForm.priority} onChange={e => setEditForm(f => ({ ...f, priority: e.target.value }))}>
                    <option value="low">low</option>
                    <option value="medium">medium</option>
                    <option value="high">high</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                  <input type="datetime-local" className="input" value={editForm.due_date} onChange={e => setEditForm(f => ({ ...f, due_date: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input className="input" value={editForm.department} onChange={e => setEditForm(f => ({ ...f, department: e.target.value }))} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" className="btn-primary flex-1" disabled={savingEdit}>{savingEdit ? 'Saving...' : 'Save Changes'}</button>
                <button type="button" className="btn-secondary" onClick={() => setShowEdit(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
