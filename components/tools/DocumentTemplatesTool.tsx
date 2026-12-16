import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, ExternalLink, Plus } from 'lucide-react';
import { DocumentTemplate, StructuredDocument } from '../../types';
import { DocumentService, TemplateService } from '../../lib/ideaVaultDb';

export const DocumentTemplatesTool: React.FC = () => {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [documents, setDocuments] = useState<StructuredDocument[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('engineering-rfc');
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    Promise.all([TemplateService.getAll(), DocumentService.getAll()]).then(
      ([tpls, docs]) => {
        setTemplates(tpls);
        setDocuments(docs);
        if (tpls.length > 0 && !tpls.some((t) => t.id === selectedTemplateId)) {
          setSelectedTemplateId(tpls[0].id);
        }
      }
    );
  }, []);

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;
    setCreating(true);
    try {
      const created = await DocumentService.createFromTemplate({
        template: tpl,
        title: title.trim() || `${tpl.name} Draft`,
      });
      navigate(`/documents/${created.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <FileText size={18} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-900">Technical Document Templates</h3>
            <p className="text-xs text-gray-500">
              Start a structured Markdown document from 12 built-in engineering templates
            </p>
          </div>
        </div>

        <Link
          to="/documents"
          className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          Open Documents Workspace <ExternalLink size={13} />
        </Link>
      </div>

      <form onSubmit={handleQuickCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <select
          value={selectedTemplateId}
          onChange={(e) => setSelectedTemplateId(e.target.value)}
          className="sm:col-span-5 h-10 px-3 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:border-blue-500"
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document title (optional)..."
          className="sm:col-span-5 h-10 px-3 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={creating || templates.length === 0}
          className="sm:col-span-2 h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Plus size={14} /> {creating ? 'Opening...' : 'Create'}
        </button>
      </form>

      <div className="space-y-2">
        <div className="text-xs font-medium text-gray-500 tabular-nums">
          Recent Technical Documents ({documents.length})
        </div>
        {documents.length === 0 ? (
          <p className="text-xs text-gray-400 italic py-4">
            No documents created yet. Pick a template above to launch the Markdown workspace.
          </p>
        ) : (
          <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
            {documents.slice(0, 6).map((d) => (
              <Link
                key={d.id}
                to={`/documents/${d.id}`}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{d.title}</div>
                  <div className="text-xs text-gray-500 capitalize">
                    {d.templateSnapshot.name}
                    <span aria-hidden="true"> · </span>
                    {d.status}
                  </div>
                </div>
                <span className="text-xs font-medium text-blue-600 shrink-0">Edit &rarr;</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
