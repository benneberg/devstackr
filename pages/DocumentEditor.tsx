import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Download,
  Copy,
  Eye,
  Wand2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  X,
  Edit2,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  DocumentSection,
  DocumentStatus,
  IdeaItem,
  Pipeline,
  StructuredDocument,
} from '../types';
import {
  DocAssistService,
  DocReviewResult,
  DocumentService,
  IdeaService,
  generateId,
  slugify,
  triggerFileDownload,
} from '../lib/ideaVaultDb';
import { PIPELINES } from '../data/tools';
import { useUser } from '../contexts/UserContext';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export const DocumentEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useUser();

  const [doc, setDoc] = useState<StructuredDocument | null>(null);
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [mobilePane, setMobilePane] = useState<'outline' | 'editor'>('editor');

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);

  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [showFullPreview, setShowFullPreview] = useState(false);
  const [includeFrontMatter, setIncludeFrontMatter] = useState(true);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [aiTab, setAiTab] = useState<'draft' | 'review'>('draft');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraftText, setAiDraftText] = useState<string | null>(null);
  const [aiReview, setAiReview] = useState<DocReviewResult | null>(null);

  const autosaveTimer = useRef<number | null>(null);
  const latestDocRef = useRef<StructuredDocument | null>(null);

  const customPipelines: Pipeline[] = useMemo(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('custom_pipelines') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }, []);
  const allPipelines = useMemo(() => [...PIPELINES, ...customPipelines], [customPipelines]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    Promise.all([DocumentService.getById(id), IdeaService.getAll()])
      .then(([loadedDoc, loadedIdeas]) => {
        if (cancelled) return;
        if (!loadedDoc) {
          setLoadError('Document not found in IndexedDB.');
          setLoading(false);
          return;
        }
        setDoc(loadedDoc);
        latestDocRef.current = loadedDoc;
        setIdeas(loadedIdeas);
        const firstEnabled =
          loadedDoc.sections.find((s) => s.enabled) || loadedDoc.sections[0];
        if (firstEnabled) setActiveSectionId(firstEnabled.id);
        setLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setLoadError(err?.message || 'Failed to open document.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [id]);

  const persistDocument = async (nextDoc: StructuredDocument) => {
    setSaveState('saving');
    setSaveError(null);
    try {
      const saved = await DocumentService.save(nextDoc);
      if (latestDocRef.current?.id === saved.id) {
        setDoc((curr) => (curr ? { ...curr, updatedAt: saved.updatedAt } : saved));
      }
      setSaveState('saved');
    } catch (err: any) {
      setSaveState('error');
      setSaveError(err?.message || 'Failed to persist document.');
    }
  };

  const scheduleUpdate = (updater: (prev: StructuredDocument) => StructuredDocument, immediate = false) => {
    setDoc((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      latestDocRef.current = next;
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
      if (immediate) {
        void persistDocument(next);
      } else {
        setSaveState('saving');
        autosaveTimer.current = window.setTimeout(() => {
          if (latestDocRef.current) {
            void persistDocument(latestDocRef.current);
          }
        }, 650);
      }
      return next;
    });
  };

  const activeSection = useMemo(() => {
    if (!doc) return null;
    return doc.sections.find((s) => s.id === activeSectionId) || doc.sections[0] || null;
  }, [doc, activeSectionId]);

  const linkedIdea = useMemo(() => {
    if (!doc || doc.relationships.ideaIds.length === 0) return null;
    return ideas.find((i) => i.id === doc.relationships.ideaIds[0]) || null;
  }, [doc, ideas]);

  const assembledMarkdown = useMemo(() => {
    if (!doc) return '';
    return DocumentService.assembleMarkdown(doc, includeFrontMatter);
  }, [doc, includeFrontMatter]);

  const handleAddCustomSection = () => {
    const newId = generateId('sec');
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: [
          ...prev.sections,
          {
            id: newId,
            title: `Custom Section ${prev.sections.length + 1}`,
            description: 'Custom section added to this document.',
            guidance: '',
            required: false,
            enabled: true,
            order: prev.sections.length,
            content: '',
            isCustom: true,
          },
        ],
      }),
      true
    );
    setActiveSectionId(newId);
    setMobilePane('editor');
  };

  const handleToggleSection = (sec: DocumentSection) => {
    if (sec.required) return;
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) =>
          s.id === sec.id ? { ...s, enabled: !s.enabled } : s
        ),
      }),
      true
    );
  };

  const handleMoveSection = (index: number, dir: -1 | 1) => {
    if (!doc) return;
    const target = index + dir;
    if (target < 0 || target >= doc.sections.length) return;
    scheduleUpdate((prev) => {
      const copy = [...prev.sections];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return {
        ...prev,
        sections: copy.map((s, idx) => ({ ...s, order: idx })),
      };
    }, true);
  };

  const handleCommitRename = (secId: string) => {
    const clean = renameValue.trim();
    if (clean) {
      scheduleUpdate(
        (prev) => ({
          ...prev,
          sections: prev.sections.map((s) => (s.id === secId ? { ...s, title: clean } : s)),
        }),
        true
      );
    }
    setRenamingSectionId(null);
  };

  const handleDraftWithAi = async () => {
    if (!doc || !activeSection) return;
    setAiLoading(true);
    setAiError(null);
    setAiDraftText(null);
    try {
      const linkedPipelineNames = (linkedIdea?.linkedPipelineIds || [])
        .map((pid) => allPipelines.find((p) => p.id === pid)?.name)
        .filter((n): n is string => Boolean(n));
      const linkedWorksetNames = (linkedIdea?.linkedWorksetIds || [])
        .map((wid) => user?.worksets.find((w) => w.id === wid)?.name)
        .filter((n): n is string => Boolean(n));

      const draft = await DocAssistService.draftSection({
        documentTitle: doc.title,
        documentType: doc.templateSnapshot.name || doc.type,
        section: activeSection,
        projectContext: linkedIdea
          ? {
              name: linkedIdea.name,
              status: linkedIdea.status,
              category: linkedIdea.category,
              shortDescription: linkedIdea.shortDescription,
              notes: linkedIdea.notes,
              tags: linkedIdea.tags,
              linkedPipelines: linkedPipelineNames,
              linkedWorksets: linkedWorksetNames,
            }
          : undefined,
      });
      setAiDraftText(draft);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate section draft.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleReviewWithAi = async () => {
    if (!doc) return;
    setAiLoading(true);
    setAiError(null);
    setAiReview(null);
    try {
      const review = await DocAssistService.reviewCompleteness({
        documentTitle: doc.title,
        documentType: doc.templateSnapshot.name || doc.type,
        sections: doc.sections,
      });
      setAiReview(review);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to run document completeness review.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiDraft = (mode: 'replace' | 'append') => {
    if (!activeSection || !aiDraftText) return;
    scheduleUpdate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) => {
          if (s.id !== activeSection.id) return s;
          const nextContent =
            mode === 'replace'
              ? aiDraftText
              : s.content.trim()
              ? `${s.content.trimEnd()}\n\n${aiDraftText}`
              : aiDraftText;
          return { ...s, content: nextContent };
        }),
      }),
      true
    );
    setAiDraftText(null);
  };

  if (loading) {
    return (
      <div className="space-y-4 pb-16">
        <div className="h-10 w-72 bg-gray-200 rounded-lg animate-pulse" />
        <div className="h-[520px] bg-white border border-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (loadError || !doc) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-10 text-center space-y-4">
        <p className="text-sm text-gray-700">{loadError || 'Document unavailable.'}</p>
        <Link
          to="/documents"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium"
        >
          <ArrowLeft size={14} /> Back to Documents
        </Link>
      </div>
    );
  }

  const enabledSections = doc.sections.filter((s) => s.enabled);
  const completedCount = enabledSections.filter((s) => s.content.trim().length > 0).length;

  return (
    <div className="space-y-5 pb-16">
      <div className="bg-white border border-gray-200 rounded-xl p-4 sm:px-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => navigate('/documents')}
              className="w-9 h-9 rounded-lg border border-gray-200 text-gray-600 hover:text-gray-900 hover:bg-gray-50 flex items-center justify-center shrink-0 mt-0.5"
              aria-label="Back to documents"
            >
              <ArrowLeft size={16} />
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <input
                type="text"
                value={doc.title}
                onChange={(e) =>
                  scheduleUpdate((prev) => ({ ...prev, title: e.target.value }))
                }
                aria-label="Document title"
                className="w-full text-xl font-bold text-gray-900 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-blue-500 focus:outline-none pb-0.5"
              />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 tabular-nums">
                <span>{doc.templateSnapshot.name}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {completedCount}/{enabledSections.length} sections complete
                </span>
                <span aria-hidden="true">·</span>
                {saveState === 'saving' ? (
                  <span className="text-amber-600 font-medium inline-flex items-center gap-1">
                    <Loader2 size={11} className="animate-spin" /> Saving...
                  </span>
                ) : saveState === 'error' ? (
                  <button
                    type="button"
                    onClick={() => persistDocument(doc)}
                    className="text-red-600 font-medium inline-flex items-center gap-1 underline"
                  >
                    <AlertCircle size={11} /> {saveError || 'Save failed'} — Retry
                  </button>
                ) : (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 size={11} /> Saved
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={doc.status}
              onChange={(e) =>
                scheduleUpdate(
                  (prev) => ({ ...prev, status: e.target.value as DocumentStatus }),
                  true
                )
              }
              aria-label="Document status"
              className="h-9 px-3 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 capitalize"
            >
              <option value="draft">Draft</option>
              <option value="in-review">In Review</option>
              <option value="accepted">Accepted</option>
              <option value="archived">Archived</option>
            </select>

            <select
              value={doc.relationships.ideaIds[0] || ''}
              onChange={(e) => {
                const nextIdeaId = e.target.value;
                scheduleUpdate(
                  (prev) => ({
                    ...prev,
                    relationships: {
                      ...prev.relationships,
                      ideaIds: nextIdeaId ? [nextIdeaId] : [],
                    },
                  }),
                  true
                );
              }}
              aria-label="Linked project"
              className="h-9 px-3 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 max-w-[180px]"
            >
              <option value="">No project link</option>
              {ideas.map((idea) => (
                <option key={idea.id} value={idea.id}>
                  Project: {idea.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowFullPreview(true)}
              className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Eye size={14} /> Full Preview
            </button>

            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  assembledMarkdown,
                  `${slugify(doc.title)}.md`,
                  'text/markdown;charset=utf-8'
                )
              }
              className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download size={14} /> Export .md
            </button>

            <button
              type="button"
              onClick={() => setShowAiDrawer((prev) => !prev)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                showAiDrawer
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-900 text-white hover:bg-black'
              }`}
            >
              <Wand2 size={14} /> AI Assist
            </button>
          </div>
        </div>

        <div className="flex lg:hidden items-center gap-1 p-1 bg-gray-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setMobilePane('outline')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${
              mobilePane === 'outline' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
            }`}
          >
            Outline ({doc.sections.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('editor')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${
              mobilePane === 'editor' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
            }`}
          >
            Section Editor
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside
          className={`lg:col-span-4 bg-white border border-gray-200 rounded-xl overflow-hidden ${
            mobilePane === 'outline' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-900">Document Outline</span>
            <button
              type="button"
              onClick={handleAddCustomSection}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              <Plus size={14} /> Add Section
            </button>
          </div>

          <div className="divide-y divide-gray-100 max-h-[65vh] overflow-y-auto">
            {doc.sections.map((sec, idx) => {
              const isActive = activeSection?.id === sec.id;
              const isFilled = sec.content.trim().length > 0;
              return (
                <div
                  key={sec.id}
                  className={`px-3 py-2.5 transition-colors ${
                    isActive ? 'bg-blue-50/70' : 'hover:bg-gray-50'
                  } ${!sec.enabled ? 'opacity-55' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {renamingSectionId === sec.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRename(sec.id);
                              if (e.key === 'Escape') setRenamingSectionId(null);
                            }}
                            className="flex-1 h-7 px-2 bg-white border border-blue-400 rounded text-xs focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCommitRename(sec.id)}
                            className="w-7 h-7 rounded bg-gray-900 text-white flex items-center justify-center"
                          >
                            <Check size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSectionId(sec.id);
                            setMobilePane('editor');
                          }}
                          className="w-full text-left"
                        >
                          <div className="text-xs font-semibold text-gray-900 truncate tabular-nums">
                            {idx + 1}. {sec.title}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            {sec.required ? 'Required' : sec.enabled ? 'Optional' : 'Disabled'}
                            <span aria-hidden="true"> · </span>
                            <span className={isFilled ? 'text-emerald-700' : 'text-gray-400'}>
                              {isFilled ? 'Filled' : 'Empty'}
                            </span>
                          </div>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingSectionId(sec.id);
                          setRenameValue(sec.title);
                        }}
                        title="Rename section"
                        className="w-7 h-7 rounded text-gray-400 hover:text-gray-900 hover:bg-white flex items-center justify-center"
                      >
                        <Edit2 size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveSection(idx, -1)}
                        title="Move up"
                        className="w-7 h-7 rounded text-gray-400 hover:text-gray-900 hover:bg-white disabled:opacity-25 flex items-center justify-center"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === doc.sections.length - 1}
                        onClick={() => handleMoveSection(idx, 1)}
                        title="Move down"
                        className="w-7 h-7 rounded text-gray-400 hover:text-gray-900 hover:bg-white disabled:opacity-25 flex items-center justify-center"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={sec.required}
                        onClick={() => handleToggleSection(sec)}
                        title={
                          sec.required
                            ? 'Required section cannot be disabled'
                            : sec.enabled
                            ? 'Disable section'
                            : 'Enable section'
                        }
                        className={`px-2 h-7 rounded text-[11px] font-medium transition-colors ${
                          sec.required
                            ? 'text-gray-400 cursor-not-allowed'
                            : sec.enabled
                            ? 'text-gray-700 hover:bg-white'
                            : 'text-blue-600 hover:bg-white'
                        }`}
                      >
                        {sec.required ? <Lock size={12} /> : sec.enabled ? 'On' : 'Off'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        <section
          className={`lg:col-span-8 space-y-4 ${
            mobilePane === 'editor' ? 'block' : 'hidden lg:block'
          }`}
        >
          {activeSection ? (
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-gray-500">
                    {activeSection.required ? 'Required Section' : 'Optional Section'}
                    {!activeSection.enabled && ' · Currently disabled in export'}
                  </div>
                  <h2 className="text-lg font-semibold text-gray-900 truncate">
                    {activeSection.title}
                  </h2>
                </div>

                <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg w-fit shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditorMode('write')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      editorMode === 'write'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                      editorMode === 'preview'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Preview
                  </button>
                </div>
              </div>

              {(activeSection.description || activeSection.guidance) && (
                <div className="mx-5 mt-4 p-3.5 bg-gray-50 border border-gray-200 rounded-lg space-y-1">
                  <div className="text-[11px] font-medium text-gray-500">
                    Editor Guidance (excluded from Markdown export)
                  </div>
                  {activeSection.description && (
                    <p className="text-xs font-medium text-gray-800">{activeSection.description}</p>
                  )}
                  {activeSection.guidance && (
                    <p className="text-xs text-gray-600 leading-relaxed">{activeSection.guidance}</p>
                  )}
                </div>
              )}

              <div className="p-5">
                {editorMode === 'write' ? (
                  <textarea
                    value={activeSection.content}
                    onChange={(e) => {
                      const val = e.target.value;
                      scheduleUpdate((prev) => ({
                        ...prev,
                        sections: prev.sections.map((s) =>
                          s.id === activeSection.id ? { ...s, content: val } : s
                        ),
                      }));
                    }}
                    placeholder={`Write "${activeSection.title}" in Markdown...`}
                    className="w-full min-h-[380px] p-4 bg-white border border-gray-200 rounded-xl font-mono text-xs sm:text-sm leading-relaxed text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
                  />
                ) : (
                  <div className="min-h-[380px] p-4 bg-gray-50/40 border border-gray-200 rounded-xl">
                    <MarkdownRenderer content={activeSection.content} />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
              Add a section from the Outline pane to start writing.
            </div>
          )}

          {showAiDrawer && (
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-blue-600" />
                  <h3 className="text-sm font-semibold text-gray-900">AI Document Assistant</h3>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAiTab('draft')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                        aiTab === 'draft' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                      }`}
                    >
                      Draft Section
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiTab('review')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                        aiTab === 'review' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                      }`}
                    >
                      Completeness Review
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAiDrawer(false)}
                    className="w-8 h-8 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {aiError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {aiError}
                  </div>
                )}

                {aiTab === 'draft' ? (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-gray-600 leading-relaxed">
                        Generate a structured Markdown draft for{' '}
                        <span className="font-semibold text-gray-900">{activeSection?.title}</span>
                        {linkedIdea ? ` grounded in project "${linkedIdea.name}"` : ''}. Suggestions never overwrite your editor until you confirm.
                      </p>
                      <button
                        type="button"
                        disabled={aiLoading || !activeSection}
                        onClick={handleDraftWithAi}
                        className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {aiLoading ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
                        {aiLoading ? 'Drafting...' : 'Generate Draft'}
                      </button>
                    </div>

                    {aiDraftText && (
                      <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-gray-900">
                            Proposed Section Draft
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => applyAiDraft('append')}
                              className="h-8 px-3 rounded-md border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                            >
                              Append
                            </button>
                            <button
                              type="button"
                              onClick={() => applyAiDraft('replace')}
                              className="h-8 px-3 rounded-md bg-gray-900 text-white text-xs font-medium hover:bg-black"
                            >
                              Replace Section
                            </button>
                            <button
                              type="button"
                              onClick={() => setAiDraftText(null)}
                              className="h-8 px-2.5 rounded-md text-xs text-gray-500 hover:text-gray-900"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                        <pre className="p-3 bg-white border border-gray-200 rounded-lg font-mono text-xs whitespace-pre-wrap text-gray-800 max-h-64 overflow-y-auto">
                          {aiDraftText}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-gray-600 leading-relaxed">
                        Audit enabled sections for missing assumptions, technical risks, and open decisions before sharing or accepting this document.
                      </p>
                      <button
                        type="button"
                        disabled={aiLoading}
                        onClick={handleReviewWithAi}
                        className="h-9 px-4 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {aiLoading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                        {aiLoading ? 'Reviewing...' : 'Run Review'}
                      </button>
                    </div>

                    {aiReview && (
                      <div className="space-y-4 border border-gray-200 rounded-xl p-4 bg-gray-50">
                        <div>
                          <div className="text-xs font-semibold text-gray-900 mb-1">Summary</div>
                          <p className="text-xs text-gray-700 leading-relaxed">{aiReview.summary}</p>
                        </div>

                        {aiReview.strengths.length > 0 && (
                          <div>
                            <div className="text-xs font-semibold text-gray-900 mb-1">Strengths</div>
                            <ul className="list-disc pl-5 text-xs text-gray-700 space-y-1">
                              {aiReview.strengths.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {aiReview.gaps.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs font-semibold text-gray-900">
                              Identified Gaps ({aiReview.gaps.length})
                            </div>
                            <div className="divide-y divide-gray-200 border border-gray-200 rounded-lg bg-white">
                              {aiReview.gaps.map((g, i) => {
                                const matchingSec = doc.sections.find(
                                  (s) => s.title.toLowerCase() === g.sectionTitle.toLowerCase()
                                );
                                return (
                                  <div key={i} className="p-3 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-gray-900">
                                        {g.sectionTitle}
                                      </span>
                                      {matchingSec && (
                                        <button
                                          type="button"
                                          onClick={() => setActiveSectionId(matchingSec.id)}
                                          className="text-[11px] font-medium text-blue-600 hover:underline"
                                        >
                                          Jump to section
                                        </button>
                                      )}
                                    </div>
                                    <p className="text-xs text-red-700">{g.issue}</p>
                                    <p className="text-xs text-gray-600">{g.recommendation}</p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {showFullPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-3xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Assembled Document Preview</h3>
                <label className="inline-flex items-center gap-1.5 text-xs text-gray-500 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeFrontMatter}
                    onChange={(e) => setIncludeFrontMatter(e.target.checked)}
                  />
                  Include YAML front matter metadata in export
                </label>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(assembledMarkdown);
                    setCopiedMsg('Copied');
                    window.setTimeout(() => setCopiedMsg(null), 2000);
                  }}
                  className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5"
                >
                  <Copy size={14} /> {copiedMsg || 'Copy Markdown'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      assembledMarkdown,
                      `${slugify(doc.title)}.md`,
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="h-9 px-3.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5"
                >
                  <Download size={14} /> Download .md
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullPreview(false)}
                  className="w-9 h-9 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <MarkdownRenderer content={DocumentService.assembleMarkdown(doc, false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
