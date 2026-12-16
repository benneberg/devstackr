import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, ExternalLink, Lightbulb } from 'lucide-react';
import { IdeaItem } from '../../types';
import { IdeaService } from '../../lib/ideaVaultDb';

export const IdeaVaultTool: React.FC = () => {
  const navigate = useNavigate();
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategory, setQuickCategory] = useState('Engineering');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const items = await IdeaService.getAll();
    setIdeas(items);
  };

  useEffect(() => {
    load();
  }, []);

  const handleQuickCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setSaving(true);
    try {
      const saved = await IdeaService.save({
        name: quickTitle.trim(),
        category: quickCategory.trim() || 'Engineering',
        status: 'Spark',
      });
      setQuickTitle('');
      await load();
      navigate(`/projects/${saved.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gray-900 text-white flex items-center justify-center shrink-0">
            <Lightbulb size={18} />
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-900">IdeaVault Quick Capture</h3>
            <p className="text-xs text-gray-500">
              Capture an idea spark directly into IndexedDB or open the full Projects workspace
            </p>
          </div>
        </div>

        <Link
          to="/projects"
          className="h-9 px-3.5 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          Open Projects Workspace <ExternalLink size={13} />
        </Link>
      </div>

      <form onSubmit={handleQuickCapture} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Capture a project idea or PoC hypothesis..."
          className="flex-1 h-10 px-3 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
        />
        <input
          type="text"
          value={quickCategory}
          onChange={(e) => setQuickCategory(e.target.value)}
          placeholder="Category"
          className="w-full sm:w-40 h-10 px-3 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={saving || !quickTitle.trim()}
          className="h-10 px-4 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-black inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Plus size={14} /> {saving ? 'Saving...' : 'Capture Spark'}
        </button>
      </form>

      <div className="space-y-2">
        <div className="text-xs font-medium text-gray-500 tabular-nums">
          Recent Projects & Ideas ({ideas.length})
        </div>
        {ideas.length === 0 ? (
          <p className="text-xs text-gray-400 italic py-4">
            No ideas captured yet. Use the form above or import JSON in the Projects workspace.
          </p>
        ) : (
          <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
            {ideas.slice(0, 6).map((idea) => (
              <Link
                key={idea.id}
                to={`/projects/${idea.id}`}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-gray-900 truncate">{idea.name}</div>
                  <div className="text-xs text-gray-500">
                    {idea.status}
                    <span aria-hidden="true"> · </span>
                    {idea.category}
                  </div>
                </div>
                <span className="text-xs font-medium text-blue-600 shrink-0">Open &rarr;</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
