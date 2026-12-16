import React, { useEffect, useState } from 'react';
import { X, FileText, Lock, Check } from 'lucide-react';
import { DocumentTemplate, IdeaItem, StructuredDocument } from '../../types';
import { DocumentService } from '../../lib/ideaVaultDb';

interface NewDocumentModalProps {
  isOpen: boolean;
  templates: DocumentTemplate[];
  ideas: IdeaItem[];
  defaultTemplateId?: string;
  defaultIdeaId?: string;
  defaultPipelineIds?: string[];
  onClose: () => void;
  onCreated: (doc: StructuredDocument) => void;
}

export const NewDocumentModal: React.FC<NewDocumentModalProps> = ({
  isOpen,
  templates,
  ideas,
  defaultTemplateId,
  defaultIdeaId,
  defaultPipelineIds = [],
  onClose,
  onCreated,
}) => {
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('engineering-rfc');
  const [title, setTitle] = useState('');
  const [linkedIdeaId, setLinkedIdeaId] = useState<string>('');
  const [enabledSections, setEnabledSections] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedTemplate =
    templates.find((t) => t.id === selectedTemplateId) || templates[0] || null;

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const initialTplId =
      defaultTemplateId && templates.some((t) => t.id === defaultTemplateId)
        ? defaultTemplateId
        : templates[0]?.id || 'engineering-rfc';
    setSelectedTemplateId(initialTplId);
    setLinkedIdeaId(defaultIdeaId || '');

    const ideaName = defaultIdeaId
      ? ideas.find((i) => i.id === defaultIdeaId)?.name
      : undefined;
    const tplName = templates.find((t) => t.id === initialTplId)?.name || 'Document';
    setTitle(ideaName ? `${ideaName} — ${tplName}` : '');
  }, [isOpen, defaultTemplateId, defaultIdeaId, templates, ideas]);

  useEffect(() => {
    if (!selectedTemplate) return;
    const nextMap: Record<string, boolean> = {};
    for (const sec of selectedTemplate.sections) {
      nextMap[sec.id] = sec.required ? true : sec.enabledByDefault;
    }
    setEnabledSections(nextMap);
  }, [selectedTemplateId, templates]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate) {
      setErrorMsg('Please select a document template.');
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    try {
      const enabledIds = Object.entries(enabledSections)
        .filter(([, isOn]) => isOn)
        .map(([secId]) => secId);
      const doc = await DocumentService.createFromTemplate({
        template: selectedTemplate,
        title: title.trim() || `${selectedTemplate.name} Draft`,
        ideaIds: linkedIdeaId ? [linkedIdeaId] : [],
        pipelineIds: defaultPipelineIds,
        enabledSectionIds: enabledIds,
      });
      onCreated(doc);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create document.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileText size={18} className="text-blue-600" />
            <h2 className="text-base font-semibold text-gray-900">New Technical Document</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form id="new-doc-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-gray-700">1. Choose Template</label>
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
            {selectedTemplate && (
              <p className="text-xs text-gray-500">{selectedTemplate.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">2. Document Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={selectedTemplate ? `e.g. ${selectedTemplate.name}: Auth Sync` : 'Document title'}
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-gray-700">Link to Project (Optional)</label>
              <select
                value={linkedIdeaId}
                onChange={(e) => setLinkedIdeaId(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="">Standalone (No project link)</option>
                {ideas.map((idea) => (
                  <option key={idea.id} value={idea.id}>
                    {idea.name} ({idea.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTemplate && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-gray-700">
                  3. Initial Section Structure
                </label>
                <span className="text-xs text-gray-400">Editable anytime inside the workspace</span>
              </div>
              <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-60 overflow-y-auto">
                {selectedTemplate.sections.map((sec) => {
                  const isOn = Boolean(enabledSections[sec.id]);
                  return (
                    <label
                      key={sec.id}
                      className={`flex items-start gap-3 px-4 py-3 text-xs ${
                        sec.required ? 'bg-gray-50/70' : 'hover:bg-gray-50 cursor-pointer'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={sec.required}
                        onClick={() =>
                          setEnabledSections((prev) => ({
                            ...prev,
                            [sec.id]: !prev[sec.id],
                          }))
                        }
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isOn
                            ? 'bg-gray-900 border-gray-900 text-white'
                            : 'bg-white border-gray-300 text-transparent'
                        } ${sec.required ? 'opacity-70 cursor-not-allowed' : ''}`}
                        aria-label={`Toggle section ${sec.title}`}
                      >
                        <Check size={11} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 font-medium text-gray-900">
                          <span>{sec.title}</span>
                          {sec.required && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 font-normal">
                              <Lock size={10} /> Required
                            </span>
                          )}
                        </div>
                        {sec.description && (
                          <p className="text-gray-500 mt-0.5 leading-snug">{sec.description}</p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="new-doc-form"
            disabled={creating || !selectedTemplate}
            className="h-10 px-5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black disabled:opacity-50"
          >
            {creating ? 'Creating...' : 'Create Document'}
          </button>
        </div>
      </div>
    </div>
  );
};
