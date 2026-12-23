import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, Megaphone, Send} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import type {AnnouncementItem, InternWithStats} from '../types';
import {formatDateTime} from './StatusLabel';

interface AnnouncementsViewProps {
  interns: InternWithStats[];
}

export function AnnouncementsView({interns}: AnnouncementsViewProps) {
  const {user} = useAuth();
  const {dataVersion} = useSocket();
  const isAdmin = user?.role === 'admin';

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetAll, setTargetAll] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await apiRequest<{announcements: AnnouncementItem[]}>('/api/announcements');
      setAnnouncements(res.announcements);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements, dataVersion]);

  const activeInterns = interns.filter((i) => i.isActive);

  function toggleRecipient(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!targetAll && selectedIds.length === 0) {
      setError('Select at least one recipient intern.');
      return;
    }

    setSending(true);
    try {
      const res = await apiRequest<{announcement: AnnouncementItem}>('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          targetAll,
          recipientIds: targetAll ? [] : selectedIds,
        }),
      });
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setTitle('');
      setBody('');
      setSelectedIds([]);
      setTargetAll(true);
      setNotice('Announcement sent and delivered in real time.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send announcement');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Announcements</h1>
        <p className="mt-1 text-sm text-slate-600">
          {isAdmin
            ? 'Broadcast schedule updates, guidance, or reminders to all or selected interns.'
            : 'Updates and guidance shared by your administrator.'}
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {isAdmin && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">Send announcement</h2>

            <div>
              <label htmlFor="ann-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="ann-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Weekly demo day moved to Friday"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="ann-body" className="block text-xs font-medium text-slate-700 mb-1.5">
                Message
              </label>
              <textarea
                id="ann-body"
                rows={4}
                required
                minLength={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write clear instructions or context for your team..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-slate-700">Audience</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setTargetAll(true)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    targetAll ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  All active interns ({activeInterns.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTargetAll(false)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !targetAll ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Selected
                </button>
              </div>

              {!targetAll && (
                <div className="border border-slate-200 rounded-lg p-2 max-h-40 overflow-y-auto space-y-1">
                  {activeInterns.map((intern) => (
                    <label
                      key={intern._id}
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-slate-50 cursor-pointer text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(intern._id)}
                        onChange={() => toggleRecipient(intern._id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>
                        {intern.name} · <span className="text-slate-500">{intern.department}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending...' : 'Publish announcement'}
            </button>
          </form>
        )}

        <section
          className={`${isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Announcement history</h2>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({length: 3}).map((_, idx) => (
                <div key={idx} className="h-20 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : announcements.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Megaphone className="h-8 w-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">No announcements yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Published updates will appear here immediately for recipients.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {announcements.map((a) => (
                <article key={a._id} className="px-6 py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      From <strong className="font-medium text-slate-800">{a.sentByName}</strong> ·
                      To {a.recipientNames.join(', ')}
                    </span>
                    <span className="font-mono tabular-nums">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-slate-900">{a.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {a.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
