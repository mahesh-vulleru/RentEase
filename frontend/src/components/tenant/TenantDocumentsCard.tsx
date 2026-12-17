import { FormEvent, useEffect, useState } from 'react';
import { ExternalLink, FileCheck2, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../services/api';

interface DocItem {
  _id: string;
  title: string;
  category: string;
  fileUrl: string;
  createdAt?: string;
}

export function TenantDocumentsCard() {
  const { token } = useAuth();
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('id_proof');
  const [fileUrl, setFileUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ documents: DocItem[] }>('/tenant/documents');
      setDocuments(res.documents ?? []);
    } catch {
      // Ignore offline
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (title.trim().length < 2) {
      setError('Document title must be at least 2 characters.');
      return;
    }
    if (!/^https?:\/\/.+|^\/uploads\/.+/i.test(fileUrl.trim())) {
      setError('Please enter a valid document URL (https://... or /uploads/...).');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/tenant/documents', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), category, fileUrl: fileUrl.trim() }),
      });
      setTitle('');
      setFileUrl('');
      await load();
    } catch (err) {
      setError((err as Error).message || 'Unable to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await apiFetch(`/tenant/documents/${id}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d._id !== id));
    } catch (err) {
      setError((err as Error).message || 'Unable to remove document.');
    }
  };

  if (!token) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2">
        <FileCheck2 className="h-5 w-5 text-indigo-600" />
        <h2 className="text-base font-semibold text-slate-900">Rental Document Vault</h2>
      </div>

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}

      <form onSubmit={handleAdd} className="mt-4 grid gap-2 sm:grid-cols-4">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document title (e.g. Paystub)"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="id_proof">ID Proof</option>
          <option value="income_proof">Income Proof</option>
          <option value="reference">Rental Reference</option>
          <option value="lease">Lease Document</option>
          <option value="other">Other</option>
        </select>
        <input
          type="url"
          value={fileUrl}
          onChange={(e) => setFileUrl(e.target.value)}
          placeholder="Document URL (https://...)"
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? 'Adding...' : 'Add Document'}
        </button>
      </form>

      {documents.length > 0 ? (
        <div className="mt-4 divide-y divide-slate-100 text-sm">
          {documents.map((doc) => (
            <div key={doc._id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="font-medium text-slate-800">{doc.title}</p>
                <p className="text-xs capitalize text-slate-500">{doc.category.replace('_', ' ')}</p>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={doc.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  aria-label="Remove document"
                  onClick={() => void handleRemove(doc._id)}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">No documents saved in your vault yet.</p>
      )}
    </div>
  );
}
