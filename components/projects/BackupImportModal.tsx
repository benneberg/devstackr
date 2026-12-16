import React, { useRef, useState } from 'react';
import { X, Upload, Download, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  BackupService,
  ImportConflictStrategy,
  ParsedBackupPreview,
} from '../../lib/ideaVaultDb';
import { IdeaItem } from '../../types';

interface BackupImportModalProps {
  isOpen: boolean;
  ideas: IdeaItem[];
  onClose: () => void;
  onDataChanged: () => Promise<void>;
  onClearAll?: () => Promise<void>;
}

export const BackupImportModal: React.FC<BackupImportModalProps> = ({
  isOpen,
  ideas,
  onClose,
  onDataChanged,
  onClearAll,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ParsedBackupPreview | null>(null);
  const [strategy, setStrategy] = useState<ImportConflictStrategy>('copy');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = BackupService.parseBackupJson(String(ev.target?.result || ''));
        setPreview(parsed);
      } catch (err: any) {
        setPreview(null);
        setErrorMessage(err?.message || 'Invalid JSON backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyImport = async () => {
    if (!preview) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const counts = await BackupService.applyImport(preview, strategy);
      await onDataChanged();
      setPreview(null);
      setStatusMessage(
        `Imported ${counts.ideasImported} projects, ${counts.documentsImported} documents, and ${counts.templatesImported} custom templates.`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to apply import.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">IdeaVault Backup & Import</h2>
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              setConfirmClear(false);
              onClose();
            }}
            className="w-10 h-10 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 flex items-center justify-center"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-gray-600 leading-relaxed">
            Projects, compressed screenshots, structured documents, and custom templates persist locally in IndexedDB. Export portable backups or import IdeaVault v1/v2 JSON bundles below.
          </p>

          {statusMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {preview ? (
            <div className="space-y-4 border border-gray-200 rounded-xl p-4 bg-gray-50">
              <div>
                <div className="text-xs font-semibold text-gray-900">Ready to Import</div>
                <p className="text-xs text-gray-600 mt-0.5">{preview.rawCountLabel}</p>
              </div>

              <div className="space-y-2">
                {(
                  [
                    {
                      value: 'copy',
                      title: 'Import as new copies',
                      desc: 'Assigns fresh IDs so existing records are untouched.',
                    },
                    {
                      value: 'overwrite',
                      title: 'Overwrite matching IDs',
                      desc: 'Updates matching IDs and adds any new records.',
                    },
                    {
                      value: 'skip',
                      title: 'Skip existing IDs',
                      desc: 'Only imports records whose IDs do not exist locally.',
                    },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white border border-gray-200 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="backup-strategy"
                      checked={strategy === opt.value}
                      onChange={() => setStrategy(opt.value)}
                      className="mt-0.5 accent-gray-900"
                    />
                    <div>
                      <div className="text-xs font-medium text-gray-900">{opt.title}</div>
                      <div className="text-[11px] text-gray-500">{opt.desc}</div>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApplyImport}
                  className="h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black disabled:opacity-50"
                >
                  {busy ? 'Importing...' : 'Confirm Import'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-11 px-4 rounded-xl bg-gray-900 text-white text-xs font-medium flex items-center justify-between hover:bg-black transition-colors"
              >
                <span>Import IdeaVault JSON (v1 or v2 Backup)</span>
                <Upload size={16} />
              </button>

              <button
                type="button"
                onClick={() => BackupService.exportAllV2()}
                className="w-full h-11 px-4 rounded-xl bg-white border border-gray-200 text-gray-800 text-xs font-medium flex items-center justify-between hover:bg-gray-50 transition-colors"
              >
                <span>Export Full IdeaVault v2 Backup (Projects + Docs + Templates)</span>
                <Download size={16} className="text-gray-500" />
              </button>

              <button
                type="button"
                disabled={ideas.length === 0}
                onClick={() => BackupService.exportIdeasV1(ideas)}
                className="w-full h-11 px-4 rounded-xl bg-white border border-gray-200 text-gray-800 text-xs font-medium flex items-center justify-between hover:bg-gray-50 transition-colors disabled:opacity-40"
              >
                <span>Export Projects Only (IdeaVault v1 Compatible)</span>
                <Download size={16} className="text-gray-500" />
              </button>

              {onClearAll && ideas.length > 0 && (
                <div className="pt-3 border-t border-gray-100">
                  {confirmClear ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                      <span className="text-xs text-red-800 font-medium">
                        Clear all {ideas.length} projects from IndexedDB?
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onClearAll();
                            setConfirmClear(false);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                        >
                          Clear All
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="w-full h-10 px-4 rounded-xl border border-red-200 text-red-600 text-xs font-medium flex items-center justify-between hover:bg-red-50 transition-colors"
                    >
                      <span>Clear Local Projects Store</span>
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
