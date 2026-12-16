import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Upload,
  Trash2,
  Edit3,
  ExternalLink,
  FileText,
  Zap,
  Layers,
  LayoutGrid,
  List,
  CheckSquare,
  Square,
  ArrowLeft,
  Copy,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  DocumentTemplate,
  IdeaItem,
  IdeaLegacyDoc,
  IdeaStage,
  Pipeline,
  StructuredDocument,
} from '../types';
import {
  BackupService,
  DocumentService,
  IdeaService,
  TemplateService,
  safeExternalUrl,
} from '../lib/ideaVaultDb';
import { PIPELINES } from '../data/tools';
import { useUser } from '../contexts/UserContext';
import { IdeaFormModal } from '../components/projects/IdeaFormModal';
import { BackupImportModal } from '../components/projects/BackupImportModal';
import { NewDocumentModal } from '../components/documents/NewDocumentModal';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';

const STAGES: Array<'All' | IdeaStage> = [
  'All',
  'Spark',
  'Prototyping',
  'Building',
  'Shipped',
  'Archived',
];

function formatRelative(ts: number): string {
  if (!ts) return '';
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

export const Projects: React.FC = () => {
  const { id: routeIdeaId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useUser();

  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [documents, setDocuments] = useState<StructuredDocument[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'All' | IdeaStage>('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'alpha'>('updated');
  const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [isFormOpen, setFormOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<IdeaItem | null>(null);
  const [isBackupOpen, setBackupOpen] = useState(false);
  const [isNewDocOpen, setNewDocOpen] = useState(false);
  const [newDocDefaultTemplate, setNewDocDefaultTemplate] = useState<string>('engineering-rfc');
  const [lightboxImage, setLightboxImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const [legacyPreviewDoc, setLegacyPreviewDoc] = useState<{
    idea: IdeaItem;
    doc: IdeaLegacyDoc;
  } | null>(null);
  const [confirmDeleteIdea, setConfirmDeleteIdea] = useState<IdeaItem | null>(null);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  const [undoBuffer, setUndoBuffer] = useState<IdeaItem[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const customPipelines: Pipeline[] = useMemo(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('custom_pipelines') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }, [ideas]);

  const allPipelines = useMemo(() => [...PIPELINES, ...customPipelines], [customPipelines]);
  const worksets = user?.worksets || [];

  const showNotice = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const loadData = async () => {
    setDbError(null);
    try {
      const [loadedIdeas, loadedDocs, loadedTemplates] = await Promise.all([
        IdeaService.getAll(),
        DocumentService.getAll(),
        TemplateService.getAll(),
      ]);
      setIdeas(loadedIdeas);
      setDocuments(loadedDocs);
      setTemplates(loadedTemplates);
    } catch (err: any) {
      setDbError(err?.message || 'Could not load IdeaVault IndexedDB storage.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = useMemo(() => {
    const set = new Set(ideas.map((i) => i.category || 'General'));
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [ideas]);

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ideas
      .filter((idea) => {
        if (stageFilter !== 'All' && idea.status !== stageFilter) return false;
        if (categoryFilter !== 'All' && (idea.category || 'General') !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        const inFields =
          idea.name.toLowerCase().includes(q) ||
          idea.shortDescription.toLowerCase().includes(q) ||
          idea.notes.toLowerCase().includes(q) ||
          idea.category.toLowerCase().includes(q) ||
          idea.tags.some((t) => t.toLowerCase().includes(q)) ||
          idea.docs.some(
            (d) => d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)
          );
        if (inFields) return true;
        const linkedDocs = documents.filter((d) => d.relationships.ideaIds.includes(idea.id));
        return linkedDocs.some((d) => d.title.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sortBy === 'updated') return (b.updatedAt || 0) - (a.updatedAt || 0);
        if (sortBy === 'created') return (b.createdAt || 0) - (a.createdAt || 0);
        return a.name.localeCompare(b.name);
      });
  }, [ideas, documents, searchQuery, stageFilter, categoryFilter, sortBy]);

  const selectedIdea = useMemo(
    () => (routeIdeaId ? ideas.find((i) => i.id === routeIdeaId) || null : null),
    [routeIdeaId, ideas]
  );

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleStageChange = async (idea: IdeaItem, nextStage: IdeaStage) => {
    await IdeaService.save({ ...idea, status: nextStage });
    await loadData();
    showNotice(`Moved "${idea.name}" to ${nextStage}.`);
  };

  const handleDeleteSingle = async (idea: IdeaItem) => {
    setUndoBuffer([idea]);
    await IdeaService.delete(idea.id);
    setConfirmDeleteIdea(null);
    if (routeIdeaId === idea.id) {
      navigate('/projects');
    }
    await loadData();
    showNotice(`Deleted "${idea.name}".`);
  };

  const handleBatchDelete = async () => {
    const ids = Array.from(selectedIds);
    const items = ideas.filter((i) => selectedIds.has(i.id));
    setUndoBuffer(items);
    await IdeaService.bulkDelete(ids);
    setSelectedIds(new Set());
    setSelectionMode(false);
    setConfirmBatchDelete(false);
    await loadData();
    showNotice(`Deleted ${ids.length} selected ${ids.length === 1 ? 'project' : 'projects'}.`);
  };

  const handleUndoDelete = async () => {
    if (undoBuffer.length === 0) return;
    await IdeaService.restoreBatch(undoBuffer);
    const count = undoBuffer.length;
    setUndoBuffer([]);
    await loadData();
    showNotice(`Restored ${count} ${count === 1 ? 'project' : 'projects'}.`);
  };

  const handleConvertLegacyDoc = async (idea: IdeaItem, legacyDoc: IdeaLegacyDoc) => {
    const created = await DocumentService.createFromLegacyDoc(idea, legacyDoc);
    setLegacyPreviewDoc(null);
    await loadData();
    navigate(`/documents/${created.id}`);
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
        <div className="h-10 w-64 bg-gray-200 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 bg-white border border-gray-200 rounded-xl p-5 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (routeIdeaId && selectedIdea) {
    const linkedDocs = documents.filter((d) => d.relationships.ideaIds.includes(selectedIdea.id));
    const linkedPipelines = (selectedIdea.linkedPipelineIds || [])
      .map((pid) => allPipelines.find((p) => p.id === pid))
      .filter((p): p is Pipeline => Boolean(p));
    const linkedWorksets = (selectedIdea.linkedWorksetIds || [])
      .map((wid) => worksets.find((w) => w.id === wid))
      .filter((w): w is { id: string; name: string; tools: string[] } => Boolean(w));

    const githubHref = safeExternalUrl(selectedIdea.githubUrl);
    const demoHref = safeExternalUrl(selectedIdea.demoUrl);

    return (
      <div className="space-y-8 pb-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900 mb-2"
            >
              <ArrowLeft size={14} /> All Projects & Ideas
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {selectedIdea.name}
            </h1>
            <div className="text-xs text-gray-500 tabular-nums">
              <span>{selectedIdea.category || 'General'}</span>
              <span aria-hidden="true"> · </span>
              <span>Created {new Date(selectedIdea.createdAt).toLocaleDateString()}</span>
              <span aria-hidden="true"> · </span>
              <span>Updated {formatRelative(selectedIdea.updatedAt)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => BackupService.exportIdeasV1([selectedIdea], `ideavault-${selectedIdea.id}`)}
              className="h-10 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download size={14} /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingIdea(selectedIdea);
                setFormOpen(true);
              }}
              className="h-10 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Edit3 size={14} /> Edit
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteIdea(selectedIdea)}
              className="h-10 px-3.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-gray-200 rounded-xl p-4">
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1.5">Project Lifecycle Stage</div>
            <div className="flex flex-wrap gap-1 p-1 bg-gray-100 rounded-lg">
              {(['Spark', 'Prototyping', 'Building', 'Shipped', 'Archived'] as IdeaStage[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStageChange(selectedIdea, st)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedIdea.status === st
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewDocDefaultTemplate('poc-report');
                setNewDocOpen(true);
              }}
              className="h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileText size={14} /> New PoC / Paper / RFC
            </button>
            <Link
              to="/pipelines"
              className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Zap size={14} /> Open Pipeline Builder
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <h2 className="text-sm font-semibold text-gray-900">Overview & Technical Notes</h2>
              {selectedIdea.shortDescription ? (
                <p className="text-sm font-medium text-gray-800 leading-relaxed">
                  {selectedIdea.shortDescription}
                </p>
              ) : (
                <p className="text-xs text-gray-400 italic">No summary recorded.</p>
              )}

              {selectedIdea.notes && (
                <div className="pt-3 border-t border-gray-100 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {selectedIdea.notes}
                </div>
              )}

              {selectedIdea.tags.length > 0 && (
                <div className="pt-3 border-t border-gray-100 text-xs text-gray-500 font-mono">
                  {selectedIdea.tags.map((t, idx) => (
                    <React.Fragment key={t}>
                      {idx > 0 && <span aria-hidden="true"> · </span>}
                      <span>#{t}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}

              {(githubHref || demoHref || selectedIdea.customLinks.length > 0) && (
                <div className="pt-3 border-t border-gray-100 flex flex-wrap gap-2">
                  {githubHref && (
                    <a
                      href={githubHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3.5 rounded-lg bg-gray-900 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-black"
                    >
                      GitHub Repo <ExternalLink size={12} />
                    </a>
                  )}
                  {demoHref && (
                    <a
                      href={demoHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-blue-700"
                    >
                      Live Demo <ExternalLink size={12} />
                    </a>
                  )}
                  {selectedIdea.customLinks.map((cl, idx) => {
                    const href = safeExternalUrl(cl.url);
                    if (!href) return null;
                    return (
                      <a
                        key={idx}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 inline-flex items-center gap-1.5 hover:bg-gray-50"
                      >
                        {cl.label} <ExternalLink size={12} />
                      </a>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedIdea.images.length > 0 && (
              <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-3">
                <h2 className="text-sm font-semibold text-gray-900 tabular-nums">
                  Reference Screenshots ({selectedIdea.images.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {selectedIdea.images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightboxImage(img)}
                      className="aspect-video rounded-lg overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90 transition-opacity"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-gray-900 tabular-nums">
                  Structured Documents ({linkedDocs.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocDefaultTemplate('engineering-rfc');
                    setNewDocOpen(true);
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <Plus size={14} /> Add Document
                </button>
              </div>

              {linkedDocs.length > 0 ? (
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
                  {linkedDocs.map((doc) => {
                    const enabled = doc.sections.filter((s) => s.enabled);
                    const filled = enabled.filter((s) => s.content.trim().length > 0).length;
                    return (
                      <Link
                        key={doc.id}
                        to={`/documents/${doc.id}`}
                        className="block p-3.5 hover:bg-gray-50 transition-colors"
                      >
                        <div className="text-sm font-medium text-gray-900 truncate">{doc.title}</div>
                        <div className="text-xs text-gray-500 mt-0.5 tabular-nums">
                          <span>{doc.templateSnapshot.name}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="capitalize">{doc.status}</span>
                          <span aria-hidden="true"> · </span>
                          <span>
                            {filled}/{enabled.length} sections
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-500 leading-relaxed">
                  No structured papers, RFCs, ADRs, or PoC reports linked yet. Graduate this idea whenever you are ready.
                </p>
              )}
            </section>

            <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900">DevTools Pipelines & Worksets</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingIdea(selectedIdea);
                    setFormOpen(true);
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  Configure Links
                </button>
              </div>

              {linkedPipelines.length === 0 && linkedWorksets.length === 0 ? (
                <p className="text-xs text-gray-500">
                  Attach DevTools Pipelines or Worksets via Edit to turn this idea into an interactive PoC base.
                </p>
              ) : (
                <div className="space-y-3">
                  {linkedPipelines.map((p) => (
                    <Link
                      key={p.id}
                      to={`/pipelines/${p.id}`}
                      className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Zap size={15} className="text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-gray-900 truncate">{p.name}</div>
                          <div className="text-[11px] text-gray-500 tabular-nums">
                            {p.steps.length} pipeline steps
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-blue-600 shrink-0">Run &rarr;</span>
                    </Link>
                  ))}

                  {linkedWorksets.map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between p-3 rounded-lg border border-gray-200 bg-gray-50/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Layers size={15} className="text-gray-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-gray-900 truncate">{w.name}</div>
                          <div className="text-[11px] text-gray-500 tabular-nums">
                            {w.tools.length} tools in workset
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {selectedIdea.docs.length > 0 && (
              <section className="bg-white border border-gray-200 rounded-xl p-6 space-y-3">
                <h2 className="text-sm font-semibold text-gray-900 tabular-nums">
                  Legacy IdeaVault Attachments ({selectedIdea.docs.length})
                </h2>
                <p className="text-xs text-gray-500">
                  Preserved intact from IdeaVault v1. Copy any attachment into the structured Documents workspace without modifying the original.
                </p>
                <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
                  {selectedIdea.docs.map((ld) => (
                    <div key={ld.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-gray-900 truncate">{ld.title}</div>
                        <div className="text-[11px] text-gray-500 tabular-nums">
                          {ld.content.length} chars
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setLegacyPreviewDoc({ idea: selectedIdea, doc: ld })}
                          className="px-2.5 py-1.5 rounded-md border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Read
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConvertLegacyDoc(selectedIdea, ld)}
                          className="px-2.5 py-1.5 rounded-md bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1"
                        >
                          <Copy size={12} /> Create standalone copy
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        <IdeaFormModal
          isOpen={isFormOpen}
          initialIdea={editingIdea}
          availablePipelines={allPipelines}
          availableWorksets={worksets}
          onClose={() => setFormOpen(false)}
          onSave={async () => {
            await loadData();
            showNotice('Project updated.');
          }}
        />

        <NewDocumentModal
          isOpen={isNewDocOpen}
          templates={templates}
          ideas={ideas}
          defaultTemplateId={newDocDefaultTemplate}
          defaultIdeaId={selectedIdea.id}
          defaultPipelineIds={selectedIdea.linkedPipelineIds || []}
          onClose={() => setNewDocOpen(false)}
          onCreated={(doc) => navigate(`/documents/${doc.id}`)}
        />

        {legacyPreviewDoc && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-base font-semibold text-gray-900 truncate">
                  {legacyPreviewDoc.doc.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setLegacyPreviewDoc(null)}
                  className="w-9 h-9 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <MarkdownRenderer content={legacyPreviewDoc.doc.content} />
              </div>
              <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLegacyPreviewDoc(null)}
                  className="h-9 px-4 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleConvertLegacyDoc(legacyPreviewDoc.idea, legacyPreviewDoc.doc)}
                  className="h-9 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black"
                >
                  Create standalone copy
                </button>
              </div>
            </div>
          </div>
        )}

        {lightboxImage && (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          >
            <img
              src={lightboxImage.dataUrl}
              alt={lightboxImage.name}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[82vh] rounded-xl object-contain"
              referrerPolicy="no-referrer"
            />
            <p className="text-white/80 text-xs mt-3">{lightboxImage.name}</p>
          </div>
        )}

        {confirmDeleteIdea && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
              <h3 className="text-base font-semibold text-gray-900">Delete Project?</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Remove "{confirmDeleteIdea.name}" from local IndexedDB? Linked standalone documents will remain in Documents.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteIdea(null)}
                  className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSingle(confirmDeleteIdea)}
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
  }

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Projects & Ideas</h1>
          <p className="text-sm text-gray-500 mt-1 max-w-2xl">
            Capture early technical sparks locally, test concepts with DevTools pipelines, and graduate promising work into structured specs and shipped projects.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setBackupOpen(true)}
            className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload size={15} /> Import / Backup
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingIdea(null);
              setFormOpen(true);
            }}
            className="h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus size={15} /> New Idea
          </button>
        </div>
      </header>

      {dbError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between">
          <span>{dbError}</span>
          <button type="button" onClick={loadData} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {ideas.length === 0 ? (
        <div className="bg-white border border-gray-200 border-dashed rounded-2xl py-16 px-6 text-center max-w-xl mx-auto">
          <h2 className="text-lg font-semibold text-gray-900">Start Your IdeaVault</h2>
          <p className="text-sm text-gray-500 mt-2 mb-6 leading-relaxed">
            Store ideas, screenshots, external links, DevTools PoC pipelines, and linked technical documents directly in your browser.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingIdea(null);
                setFormOpen(true);
              }}
              className="h-10 px-5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5"
            >
              <Plus size={15} /> Create First Idea
            </button>
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="h-10 px-5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5"
            >
              <Upload size={15} /> Import IdeaVault JSON
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ideas, tags, notes, or linked specs..."
                  className="w-full h-10 pl-9 pr-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-10 px-3 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'alpha')}
                  className="h-10 px-3 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700"
                >
                  <option value="updated">Sort: Recently Updated</option>
                  <option value="created">Sort: Recently Created</option>
                  <option value="alpha">Sort: Name A–Z</option>
                </select>

                <div className="flex items-center p-1 bg-gray-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 ${
                      viewMode === 'cards' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                    }`}
                  >
                    <LayoutGrid size={14} /> Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compact')}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 ${
                      viewMode === 'compact' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                    }`}
                  >
                    <List size={14} /> Compact
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode((prev) => !prev);
                    setSelectedIds(new Set());
                  }}
                  className={`h-10 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    selectionMode
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <CheckSquare size={14} /> {selectionMode ? 'Done' : 'Select'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg overflow-x-auto">
                {STAGES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      stageFilter === st
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {selectionMode && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-gray-600 tabular-nums">
                    {selectedIds.size} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(filteredIdeas.map((i) => i.id)))}
                    className="px-2.5 py-1.5 rounded-md border border-gray-200 bg-white font-medium text-gray-700"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() =>
                      BackupService.exportIdeasV1(
                        ideas.filter((i) => selectedIds.has(i.id)),
                        'ideavault-selected'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-md border border-gray-200 bg-white font-medium text-gray-700 disabled:opacity-40"
                  >
                    Export Selected
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() => setConfirmBatchDelete(true)}
                    className="px-2.5 py-1.5 rounded-md bg-red-600 text-white font-medium disabled:opacity-40"
                  >
                    Delete Selected
                  </button>
                </div>
              )}
            </div>
          </div>

          {filteredIdeas.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-gray-600">No projects match the active search or filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStageFilter('All');
                  setCategoryFilter('All');
                }}
                className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Reset Filters
              </button>
            </div>
          ) : viewMode === 'compact' ? (
            <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-200">
              {filteredIdeas.map((idea) => {
                const isSelected = selectedIds.has(idea.id);
                const docCount =
                  documents.filter((d) => d.relationships.ideaIds.includes(idea.id)).length +
                  idea.docs.length;
                return (
                  <div
                    key={idea.id}
                    onClick={() =>
                      selectionMode ? toggleSelectId(idea.id) : navigate(`/projects/${idea.id}`)
                    }
                    className={`px-4 py-3 flex items-center justify-between gap-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {selectionMode &&
                        (isSelected ? (
                          <CheckSquare size={16} className="text-blue-600 shrink-0" />
                        ) : (
                          <Square size={16} className="text-gray-400 shrink-0" />
                        ))}
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-gray-900 truncate">{idea.name}</div>
                        <div className="text-xs text-gray-500 tabular-nums truncate">
                          <span>{idea.status}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{idea.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{docCount} docs</span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatRelative(idea.updatedAt)}</span>
                        </div>
                      </div>
                    </div>
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIdea(idea);
                          setFormOpen(true);
                        }}
                        className="w-8 h-8 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
                        aria-label={`Edit ${idea.name}`}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdea(idea)}
                        className="w-8 h-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                        aria-label={`Delete ${idea.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredIdeas.map((idea) => {
                const isSelected = selectedIds.has(idea.id);
                const linkedDocCount = documents.filter((d) =>
                  d.relationships.ideaIds.includes(idea.id)
                ).length;
                const totalDocs = linkedDocCount + idea.docs.length;
                const pipelineCount = (idea.linkedPipelineIds || []).length;
                const coverImg = idea.images[0]?.dataUrl;

                return (
                  <article
                    key={idea.id}
                    onClick={() =>
                      selectionMode ? toggleSelectId(idea.id) : navigate(`/projects/${idea.id}`)
                    }
                    className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/20'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          {selectionMode &&
                            (isSelected ? (
                              <CheckSquare size={15} className="text-blue-600 shrink-0" />
                            ) : (
                              <Square size={15} className="text-gray-400 shrink-0" />
                            ))}
                          <span className="text-xs text-gray-500">
                            {idea.status}
                            <span aria-hidden="true"> · </span>
                            {idea.category}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-gray-900 truncate">{idea.name}</h3>
                        <p className="text-xs text-gray-600 mt-1 line-clamp-2 leading-relaxed">
                          {idea.shortDescription || idea.notes || 'No summary added yet.'}
                        </p>
                      </div>

                      {coverImg && (
                        <img
                          src={coverImg}
                          alt={idea.name}
                          className="w-16 h-16 rounded-lg object-cover border border-gray-200 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      )}
                    </div>

                    <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-3 text-xs text-gray-500 tabular-nums">
                      <div className="truncate">
                        <span>{totalDocs} docs</span>
                        {pipelineCount > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{pipelineCount} pipelines</span>
                          </>
                        )}
                        {idea.tags.length > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">
                              {idea.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                            </span>
                          </>
                        )}
                      </div>
                      <span className="shrink-0">{formatRelative(idea.updatedAt)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <IdeaFormModal
        isOpen={isFormOpen}
        initialIdea={editingIdea}
        availablePipelines={allPipelines}
        availableWorksets={worksets}
        onClose={() => setFormOpen(false)}
        onSave={async () => {
          await loadData();
          showNotice(editingIdea ? 'Idea updated.' : 'Idea saved to IndexedDB.');
        }}
      />

      <BackupImportModal
        isOpen={isBackupOpen}
        ideas={ideas}
        onClose={() => setBackupOpen(false)}
        onDataChanged={loadData}
        onClearAll={async () => {
          setUndoBuffer(ideas);
          await IdeaService.clearAll();
          await loadData();
          showNotice('Cleared local projects store.');
        }}
      />

      {confirmDeleteIdea && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-gray-900">Delete Project?</h3>
            <p className="text-xs text-gray-600">
              Permanently remove "{confirmDeleteIdea.name}" from local storage?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteIdea(null)}
                className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteSingle(confirmDeleteIdea)}
                className="h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmBatchDelete && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-gray-900">Delete Selected Projects?</h3>
            <p className="text-xs text-gray-600">
              Delete {selectedIds.size} selected {selectedIds.size === 1 ? 'project' : 'projects'} from local storage?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBatchDelete(false)}
                className="h-9 px-4 rounded-lg border border-gray-200 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBatchDelete}
                className="h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
              >
                Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-3 text-xs font-medium">
          <span>{toastMsg}</span>
          {undoBuffer.length > 0 && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="px-2.5 py-1 rounded-md bg-white text-gray-900 font-semibold flex items-center gap-1 hover:bg-gray-100"
            >
              <RotateCcw size={12} /> Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
};
