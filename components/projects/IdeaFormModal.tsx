import React, { useEffect, useState } from 'react';
import { X, Plus, Upload, Trash2, Link2, Layers, Zap } from 'lucide-react';
import {
  IdeaCustomLink,
  IdeaImage,
  IdeaItem,
  IdeaStage,
  Pipeline,
} from '../../types';
import { IdeaService, generateId } from '../../lib/ideaVaultDb';

interface IdeaFormModalProps {
  isOpen: boolean;
  initialIdea: IdeaItem | null;
  availablePipelines: Pipeline[];
  availableWorksets: { id: string; name: string; tools: string[] }[];
  onClose: () => void;
  onSave: (saved: IdeaItem) => Promise<void> | void;
}

const STAGES: IdeaStage[] = ['Spark', 'Prototyping', 'Building', 'Shipped', 'Archived'];

export const IdeaFormModal: React.FC<IdeaFormModalProps> = ({
  isOpen,
  initialIdea,
  availablePipelines,
  availableWorksets,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [status, setStatus] = useState<string>('Spark');
  const [category, setCategory] = useState('Engineering');
  const [shortDescription, setShortDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [githubUrl, setGithubUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [customLinks, setCustomLinks] = useState<IdeaCustomLink[]>([]);
  const [images, setImages] = useState<IdeaImage[]>([]);
  const [linkedPipelineIds, setLinkedPipelineIds] = useState<string[]>([]);
  const [linkedWorksetIds, setLinkedWorksetIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (initialIdea) {
      setName(initialIdea.name || '');
      setStatus(initialIdea.status || 'Spark');
      setCategory(initialIdea.category || 'Engineering');
      setShortDescription(initialIdea.shortDescription || '');
      setNotes(initialIdea.notes || '');
      setTags(initialIdea.tags || []);
      setGithubUrl(initialIdea.githubUrl || '');
      setDemoUrl(initialIdea.demoUrl || '');
      setCustomLinks(initialIdea.customLinks ? [...initialIdea.customLinks] : []);
      setImages(initialIdea.images ? [...initialIdea.images] : []);
      setLinkedPipelineIds(initialIdea.linkedPipelineIds ? [...initialIdea.linkedPipelineIds] : []);
      setLinkedWorksetIds(initialIdea.linkedWorksetIds ? [...initialIdea.linkedWorksetIds] : []);
    } else {
      setName('');
      setStatus('Spark');
      setCategory('Engineering');
      setShortDescription('');
      setNotes('');
      setTags([]);
      setGithubUrl('');
      setDemoUrl('');
      setCustomLinks([]);
      setImages([]);
      setLinkedPipelineIds([]);
      setLinkedWorksetIds([]);
    }
    setTagInput('');
  }, [isOpen, initialIdea]);

  if (!isOpen) return null;

  const commitTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#+/, '').replace(/,/g, '');
    if (clean && !tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setIsCompressing(true);
    setErrorMsg(null);
    try {
      const compressed: IdeaImage[] = [];
      for (const f of files) {
        compressed.push(await IdeaService.compressImageFile(f));
      }
      setImages((prev) => [...prev, ...compressed]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to process uploaded image.');
    } finally {
      setIsCompressing(false);
      e.target.value = '';
    }
  };

  const togglePipeline = (pid: string) => {
    setLinkedPipelineIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const toggleWorkset = (wid: string) => {
    setLinkedWorksetIds((prev) =>
      prev.includes(wid) ? prev.filter((id) => id !== wid) : [...prev, wid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Project or idea name is required.');
      return;
    }

    const pendingTag = tagInput.trim().toLowerCase().replace(/^#+/, '').replace(/,/g, '');
    const finalTags = pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags;

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const saved = await IdeaService.save({
        ...(initialIdea || {}),
        id: initialIdea?.id || generateId('idea'),
        name: name.trim(),
        status,
        category: category.trim() || 'General',
        shortDescription: shortDescription.trim(),
        notes: notes.trim(),
        tags: finalTags,
        githubUrl: githubUrl.trim(),
        demoUrl: demoUrl.trim(),
        customLinks: customLinks
          .map((l) => ({ label: l.label.trim() || 'Reference', url: l.url.trim() }))
          .filter((l) => l.url.length > 0),
        images,
        docs: initialIdea?.docs || [],
        linkedPipelineIds,
        linkedWorksetIds,
        linkedDocumentIds: initialIdea?.linkedDocumentIds || [],
      });
      await onSave(saved);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save idea to IndexedDB.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
          <h2 className="text-lg font-semibold text-gray-900">
            {initialIdea ? 'Edit Project / Idea' : 'New Project / Idea'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center transition-colors"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form id="idea-vault-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Edge KV Sync Engine"
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Architecture, CLI, SaaS..."
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">Lifecycle Stage</label>
            <div className="flex flex-wrap gap-1 p-1 bg-gray-100 rounded-lg w-fit">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    status === st
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">Short Summary</label>
            <input
              type="text"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="One-sentence elevator pitch or technical problem statement"
              className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">Detailed Notes</label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Core hypotheses, architectural constraints, target stack, open questions..."
              className="w-full p-3 bg-white border border-gray-200 rounded-lg text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">Tags</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitTag();
                  }
                }}
                placeholder="Type a tag and press Enter"
                className="flex-1 h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <button
                type="button"
                onClick={commitTag}
                className="px-4 h-10 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Add Tag
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1 text-xs text-gray-600 font-mono">
                {tags.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 bg-gray-50 border border-gray-200 px-2 py-0.5 rounded">
                    #{t}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((item) => item !== t))}
                      className="text-gray-400 hover:text-red-600 ml-0.5"
                      aria-label={`Remove tag ${t}`}
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">GitHub Repository URL</label>
              <input
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/..."
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">Live Demo / Preview URL</label>
              <input
                type="url"
                value={demoUrl}
                onChange={(e) => setDemoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-gray-700 flex items-center gap-1.5">
                <Link2 size={14} className="text-gray-400" />
                Additional Links
              </label>
              <button
                type="button"
                onClick={() => setCustomLinks((prev) => [...prev, { label: '', url: '' }])}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <Plus size={14} /> Add Link
              </button>
            </div>
            {customLinks.map((link, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Label (e.g. Figma)"
                  value={link.label}
                  onChange={(e) =>
                    setCustomLinks((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                    )
                  }
                  className="w-1/3 h-10 px-3 bg-white border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
                />
                <input
                  type="url"
                  placeholder="https://..."
                  value={link.url}
                  onChange={(e) =>
                    setCustomLinks((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item))
                    )
                  }
                  className="flex-1 h-10 px-3 bg-white border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setCustomLinks((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-10 h-10 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                  aria-label="Remove link"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          {(availablePipelines.length > 0 || availableWorksets.length > 0) && (
            <div className="pt-2 border-t border-gray-100 space-y-4">
              {availablePipelines.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-700 flex items-center gap-1.5">
                    <Zap size={14} className="text-gray-400" />
                    Linked DevTools Pipelines (PoC Workflows)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {availablePipelines.map((p) => {
                      const active = linkedPipelineIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => togglePipeline(p.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-gray-900 text-white border-gray-900'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {availableWorksets.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-700 flex items-center gap-1.5">
                    <Layers size={14} className="text-gray-400" />
                    Linked DevTools Worksets
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {availableWorksets.map((w) => {
                      const active = linkedWorksetIds.includes(w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => toggleWorkset(w.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          {w.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-gray-100 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-gray-700">Reference Screenshots & Diagrams</label>
              <span className="text-xs text-gray-400">
                {isCompressing ? 'Compressing...' : 'Client-side JPEG compression'}
              </span>
            </div>
            <label className="flex flex-col items-center justify-center w-full h-24 rounded-xl border border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50/20 cursor-pointer transition-colors">
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                <Upload size={16} className="text-gray-400" />
                <span>Upload screenshots, architecture sketches, or mockups</span>
              </div>
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />
            </label>
            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 pt-1">
                {images.map((img) => (
                  <div key={img.id} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                    <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((item) => item.id !== img.id))}
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-gray-900/80 text-white hover:bg-red-600 flex items-center justify-center text-xs"
                      aria-label={`Remove ${img.name}`}
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-gray-700 text-xs font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="idea-vault-form"
            disabled={isSaving || isCompressing}
            className="h-10 px-5 rounded-lg bg-gray-900 hover:bg-black text-white text-xs font-medium transition-colors disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : initialIdea ? 'Save Changes' : 'Create Idea'}
          </button>
        </div>
      </div>
    </div>
  );
};
