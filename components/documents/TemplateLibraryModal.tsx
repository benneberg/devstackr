import React, { useState } from 'react';
import { X, Copy, Plus, Trash2, ArrowUp, ArrowDown, Lock, FileText } from 'lucide-react';
import { DocumentTemplate, TemplateSection } from '../../types';
import { TemplateService, generateId } from '../../lib/ideaVaultDb';

interface TemplateLibraryModalProps {
  isOpen: boolean;
  templates: DocumentTemplate[];
  onClose: () => void;
  onTemplatesChanged: () => Promise<void>;
  onUseTemplate: (template: DocumentTemplate) => void;
}

const CATEGORIES = ['All', 'research', 'architecture', 'engineering', 'development'];

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  templates,
  onClose,
  onTemplatesChanged,
  onUseTemplate,
}) => {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<DocumentTemplate | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const filtered = templates.filter(
    (t) => categoryFilter === 'All' || t.category === categoryFilter
  );

  const active = selectedTemplate || filtered[0] || null;

  const handleDuplicate = async (tpl: DocumentTemplate) => {
    setErrorMsg(null);
    try {
      const copy = await TemplateService.duplicate(tpl.id);
      await onTemplatesChanged();
      setSelectedTemplate(copy);
      setEditingTemplate(copy);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to duplicate template.');
    }
  };

  const startNewTemplate = () => {
    const now = new Date().toISOString();
    setEditingTemplate({
      id: '',
      schemaVersion: 1,
      version: 1,
      name: 'New Custom Template',
      category: 'engineering',
      description: 'Custom structured engineering document template.',
      isBuiltIn: false,
      createdAt: now,
      updatedAt: now,
      sections: [
        {
          id: generateId('sec'),
          title: 'Overview',
          description: 'Summarize scope and objectives.',
          guidance: 'Explain what this document covers and who should review it.',
          required: true,
          enabledByDefault: true,
          order: 0,
        },
      ],
    });
  };

  const handleSaveCustom = async () => {
    if (!editingTemplate) return;
    if (!editingTemplate.name.trim()) {
      setErrorMsg('Template name is required.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const saved = await TemplateService.saveCustom(editingTemplate);
      await onTemplatesChanged();
      setEditingTemplate(null);
      setSelectedTemplate(saved);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save custom template.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCustom = async (tpl: DocumentTemplate) => {
    setErrorMsg(null);
    try {
      await TemplateService.deleteCustom(tpl.id);
      await onTemplatesChanged();
      setSelectedTemplate(null);
      setEditingTemplate(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Cannot delete template.');
    }
  };

  const updateEditSection = (idx: number, patch: Partial<TemplateSection>) => {
    if (!editingTemplate) return;
    setEditingTemplate({
      ...editingTemplate,
      sections: editingTemplate.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    });
  };

  const moveEditSection = (idx: number, dir: -1 | 1) => {
    if (!editingTemplate) return;
    const target = idx + dir;
    if (target < 0 || target >= editingTemplate.sections.length) return;
    const copy = [...editingTemplate.sections];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setEditingTemplate({
      ...editingTemplate,
      sections: copy.map((s, i) => ({ ...s, order: i })),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-5xl h-[86vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Document Template Library</h2>
            <p className="text-xs text-gray-500">
              12 built-in engineering templates plus your custom structures
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={startNewTemplate}
              className="h-9 px-3.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus size={14} /> New Custom Template
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-gray-200 flex flex-col overflow-hidden shrink-0">
            <div className="p-3 border-b border-gray-100 flex items-center gap-1 overflow-x-auto">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                    categoryFilter === cat
                      ? 'bg-gray-900 text-white'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {filtered.map((tpl) => {
                const isSelected = active?.id === tpl.id && !editingTemplate;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setEditingTemplate(null);
                      setSelectedTemplate(tpl);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-gray-900 truncate">{tpl.name}</span>
                      {tpl.isBuiltIn && <Lock size={12} className="text-gray-400 shrink-0" />}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5 tabular-nums">
                      <span className="capitalize">{tpl.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{tpl.sections.length} sections</span>
                      {!tpl.isBuiltIn && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-blue-600">Custom</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {editingTemplate ? (
              <div className="space-y-5 max-w-2xl">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-gray-900">
                    {editingTemplate.id ? 'Edit Custom Template' : 'Create Custom Template'}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTemplate(null)}
                      className="h-9 px-3 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveCustom}
                      className="h-9 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Template'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-medium text-gray-700">Template Name</label>
                    <input
                      type="text"
                      value={editingTemplate.name}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })}
                      className="w-full h-10 px-3 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-700">Category</label>
                    <select
                      value={editingTemplate.category}
                      onChange={(e) => setEditingTemplate({ ...editingTemplate, category: e.target.value })}
                      className="w-full h-10 px-3 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="research">Research</option>
                      <option value="architecture">Architecture</option>
                      <option value="engineering">Engineering</option>
                      <option value="development">Development</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-gray-700">Description</label>
                  <input
                    type="text"
                    value={editingTemplate.description}
                    onChange={(e) => setEditingTemplate({ ...editingTemplate, description: e.target.value })}
                    className="w-full h-10 px-3 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-900">Sections</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTemplate({
                          ...editingTemplate,
                          sections: [
                            ...editingTemplate.sections,
                            {
                              id: generateId('sec'),
                              title: 'New Section',
                              description: '',
                              guidance: '',
                              required: false,
                              enabledByDefault: true,
                              order: editingTemplate.sections.length,
                            },
                          ],
                        })
                      }
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <Plus size={14} /> Add Section
                    </button>
                  </div>

                  {editingTemplate.sections.map((sec, idx) => (
                    <div key={sec.id} className="p-4 border border-gray-200 rounded-xl space-y-3 bg-gray-50/50">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) => updateEditSection(idx, { title: e.target.value })}
                          placeholder="Section title"
                          className="flex-1 h-9 px-3 bg-white border border-gray-200 rounded-lg text-sm font-medium focus:outline-none focus:border-blue-500"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveEditSection(idx, -1)}
                            className="w-8 h-8 rounded-lg text-gray-500 hover:bg-white disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editingTemplate.sections.length - 1}
                            onClick={() => moveEditSection(idx, 1)}
                            className="w-8 h-8 rounded-lg text-gray-500 hover:bg-white disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={editingTemplate.sections.length <= 1}
                            onClick={() =>
                              setEditingTemplate({
                                ...editingTemplate,
                                sections: editingTemplate.sections
                                  .filter((_, i) => i !== idx)
                                  .map((s, i) => ({ ...s, order: i })),
                              })
                            }
                            className="w-8 h-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-white disabled:opacity-30 flex items-center justify-center"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={sec.description}
                        onChange={(e) => updateEditSection(idx, { description: e.target.value })}
                        placeholder="Short purpose description"
                        className="w-full h-9 px-3 bg-white border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
                      />
                      <textarea
                        rows={2}
                        value={sec.guidance}
                        onChange={(e) => updateEditSection(idx, { guidance: e.target.value })}
                        placeholder="Writing guidance prompt (shown in editor, omitted from Markdown export)"
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-lg text-xs focus:outline-none focus:border-blue-500 resize-none"
                      />
                      <div className="flex items-center gap-4 text-xs text-gray-600">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sec.required}
                            onChange={(e) =>
                              updateEditSection(idx, {
                                required: e.target.checked,
                                enabledByDefault: e.target.checked ? true : sec.enabledByDefault,
                              })
                            }
                          />
                          Required section
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sec.enabledByDefault}
                            disabled={sec.required}
                            onChange={(e) => updateEditSection(idx, { enabledByDefault: e.target.checked })}
                          />
                          Enabled by default
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : active ? (
              <div className="space-y-6 max-w-2xl">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-gray-200">
                  <div>
                    <div className="text-xs text-gray-500 capitalize mb-1">
                      {active.category}
                      <span aria-hidden="true"> · </span>
                      {active.isBuiltIn ? 'Built-in template' : 'Custom template'}
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">v{active.version}</span>
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900">{active.name}</h3>
                    <p className="text-sm text-gray-600 mt-1">{active.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(active)}
                      className="h-9 px-3 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Copy size={14} /> Duplicate
                    </button>
                    {!active.isBuiltIn && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingTemplate(JSON.parse(JSON.stringify(active)))}
                          className="h-9 px-3 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 whitespace-nowrap shrink-0"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(active)}
                          className="h-9 px-3 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                        >
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onUseTemplate(active)}
                      className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <FileText size={14} /> Use Template
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-gray-700">
                    Section Structure ({active.sections.length})
                  </div>
                  <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl bg-white">
                    {active.sections.map((sec, i) => (
                      <div key={sec.id} className="p-4 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-gray-900 tabular-nums">
                            {i + 1}. {sec.title}
                          </span>
                          <span className="text-xs text-gray-500">
                            {sec.required
                              ? 'Required'
                              : sec.enabledByDefault
                              ? 'Optional (on)'
                              : 'Optional (off)'}
                          </span>
                        </div>
                        {sec.description && (
                          <p className="text-xs text-gray-600">{sec.description}</p>
                        )}
                        {sec.guidance && (
                          <p className="text-xs text-gray-400 italic">Guidance: {sec.guidance}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
