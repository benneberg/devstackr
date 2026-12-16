import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Layers,
  Download,
  Copy,
  Trash2,
  FileText,
  Upload,
} from 'lucide-react';
import {
  DocumentStatus,
  DocumentTemplate,
  IdeaItem,
  StructuredDocument,
} from '../types';
import {
  DocumentService,
  IdeaService,
  TemplateService,
  slugify,
  triggerFileDownload,
} from '../lib/ideaVaultDb';
import { NewDocumentModal } from '../components/documents/NewDocumentModal';
import { TemplateLibraryModal } from '../components/documents/TemplateLibraryModal';
import { BackupImportModal } from '../components/projects/BackupImportModal';

const STATUS_FILTERS: Array<'all' | DocumentStatus> = [
  'all',
  'draft',
  'in-review',
  'accepted',
  'archived',
];

function formatRelativeIso(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const Documents: React.FC = () => {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState<StructuredDocument[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DocumentStatus>('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [isNewDocOpen, setNewDocOpen] = useState(false);
  const [defaultTemplateId, setDefaultTemplateId] = useState<string>('engineering-rfc');
  const [isTemplatesOpen, setTemplatesOpen] = useState(false);
  const [isBackupOpen, setBackupOpen] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<StructuredDocument | null>(null);

  const loadAll = async () => {
    setErrorMsg(null);
    try {
      const [docs, tpls, ideaList] = await Promise.all([
        DocumentService.getAll(),
        TemplateService.getAll(),
        IdeaService.getAll(),
      ]);
      setDocuments(docs);
      setTemplates(tpls);
      setIdeas(ideaList);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load documents from IndexedDB.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const ideaNameMap = useMemo(() => {
    const map = new Map<string, string>();
    ideas.forEach((i) => map.set(i.id, i.name));
    return map;
  }, [ideas]);

  const docTypes = useMemo(() => {
    const map = new Map<string, string>();
    documents.forEach((d) => map.set(d.type, d.templateSnapshot?.name || d.type));
    return Array.from(map.entries());
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (typeFilter !== 'all' && doc.type !== typeFilter) return false;
      if (!q) return true;

      if (doc.title.toLowerCase().includes(q)) return true;
      if (doc.metadata.summary.toLowerCase().includes(q)) return true;
      if (doc.metadata.tags.some((t) => t.toLowerCase().includes(q))) return true;
      if (doc.sections.some((s) => s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q))) {
        return true;
      }
      const linkedNames = doc.relationships.ideaIds
        .map((id) => ideaNameMap.get(id) || '')
        .join(' ')
        .toLowerCase();
      return linkedNames.includes(q);
    });
  }, [documents, searchQuery, statusFilter, typeFilter, ideaNameMap]);

  const handleDuplicate = async (doc: StructuredDocument) => {
    const copy = await DocumentService.duplicate(doc.id);
    await loadAll();
    navigate(`/documents/${copy.id}`);
  };

  const handleExportMd = (doc: StructuredDocument) => {
    const md = DocumentService.assembleMarkdown(doc, true);
    triggerFileDownload(md, `${slugify(doc.title)}.md`, 'text/markdown;charset=utf-8');
  };

  const handleDelete = async (doc: StructuredDocument) => {
    await DocumentService.delete(doc.id);
    setConfirmDeleteDoc(null);
    await loadAll();
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
        <div className="h-10 w-64 bg-gray-200 rounded-lg animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 bg-white border border-gray-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Technical Documents</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Author RFCs, technical designs, ADRs, papers, and PoC reports in clean Markdown using 12 customizable templates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="h-10 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload size={14} /> Backup / Import
          </button>
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="h-10 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Layers size={14} /> Templates ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setDefaultTemplateId('engineering-rfc');
              setNewDocOpen(true);
            }}
            className="h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus size={15} /> New Document
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={loadAll} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {documents.length === 0 ? (
        <div className="bg-white border border-gray-200 border-dashed rounded-2xl py-16 px-6 text-center max-w-xl mx-auto">
          <h2 className="text-lg font-semibold text-gray-900">Create Your First Technical Document</h2>
          <p className="text-sm text-gray-500 mt-2 mb-6 leading-relaxed">
            Pick from 12 engineering templates — including Engineering RFC, ADR, Technical Paper, Feasibility Study, and PoC Report — and write section by section in Markdown.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setDefaultTemplateId('engineering-rfc');
                setNewDocOpen(true);
              }}
              className="h-10 px-5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5"
            >
              <Plus size={15} /> New Document
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="h-10 px-5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5"
            >
              <Layers size={15} /> Browse 12 Templates
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, section content, tags, or linked project..."
                  className="w-full h-10 pl-9 pr-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              {docTypes.length > 0 && (
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="h-10 px-3 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700"
                >
                  <option value="all">All Document Types</option>
                  {docTypes.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg w-fit overflow-x-auto">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-gray-600">No documents match your active filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setTypeFilter('all');
                }}
                className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-200">
              {filteredDocs.map((doc) => {
                const enabled = doc.sections.filter((s) => s.enabled);
                const filled = enabled.filter((s) => s.content.trim().length > 0).length;
                const linkedProjectNames = doc.relationships.ideaIds
                  .map((id) => ideaNameMap.get(id))
                  .filter(Boolean);

                return (
                  <div
                    key={doc.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/70 transition-colors"
                  >
                    <Link to={`/documents/${doc.id}`} className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText size={16} className="text-gray-400 shrink-0" />
                        <h3 className="text-sm font-semibold text-gray-900 truncate hover:text-blue-600 transition-colors">
                          {doc.title}
                        </h3>
                      </div>
                      <div className="text-xs text-gray-500 tabular-nums truncate">
                        <span>{doc.templateSnapshot.name}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{doc.status}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {filled}/{enabled.length} sections
                        </span>
                        {linkedProjectNames.length > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-gray-700">Project: {linkedProjectNames[0]}</span>
                          </>
                        )}
                        <span aria-hidden="true"> · </span>
                        <span>Updated {formatRelativeIso(doc.updatedAt)}</span>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        to={`/documents/${doc.id}`}
                        className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center whitespace-nowrap shrink-0"
                      >
                        Open Editor
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleExportMd(doc)}
                        title="Export Markdown"
                        className="w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-50 flex items-center justify-center"
                        aria-label={`Export ${doc.title} as Markdown`}
                      >
                        <Download size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(doc)}
                        title="Duplicate Document"
                        className="w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-600 hover:text-gray-900 hover:bg-gray-50 flex items-center justify-center"
                        aria-label={`Duplicate ${doc.title}`}
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDoc(doc)}
                        title="Delete Document"
                        className="w-9 h-9 rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 flex items-center justify-center"
                        aria-label={`Delete ${doc.title}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <NewDocumentModal
        isOpen={isNewDocOpen}
        templates={templates}
        ideas={ideas}
        defaultTemplateId={defaultTemplateId}
        onClose={() => setNewDocOpen(false)}
        onCreated={(doc) => navigate(`/documents/${doc.id}`)}
      />

      <TemplateLibraryModal
        isOpen={isTemplatesOpen}
        templates={templates}
        onClose={() => setTemplatesOpen(false)}
        onTemplatesChanged={loadAll}
        onUseTemplate={(tpl) => {
          setTemplatesOpen(false);
          setDefaultTemplateId(tpl.id);
          setNewDocOpen(true);
        }}
      />

      <BackupImportModal
        isOpen={isBackupOpen}
        ideas={ideas}
        onClose={() => setBackupOpen(false)}
        onDataChanged={loadAll}
      />

      {confirmDeleteDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-gray-900">Delete Document?</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Permanently remove "{confirmDeleteDoc.title}"? Consider exporting as Markdown first if you want a local copy.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmDeleteDoc)}
                className="h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
