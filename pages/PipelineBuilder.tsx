import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { PIPELINES, TOOLS } from '../data/tools';
import { Pipeline, PipelineStep, PipelineContext, Tool, getToolReadiness } from '../types';
import { runPipeline, validatePipeline } from '../lib/pipelineService';
import { PipelinePlanner } from '../src/services/pipelineService';
import { CertificationSystem } from '../src/services/certificationService';
import { DocumentService, TemplateService } from '../lib/ideaVaultDb';
import { 
  Play, 
  ChevronRight, 
  Plus, 
  Trash2, 
  Settings2, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Zap, 
  Wand2,
  Copy,
  ChevronDown,
  ChevronUp,
  Search,
  Clock,
  Info,
  ShieldCheck,
  Sparkles,
  FileText
} from 'lucide-react';

export const PipelineBuilder: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [initialInput, setInitialInput] = useState('');
  const [context, setContext] = useState<PipelineContext | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState<{ isValid: boolean; errors: string[] }>({ isValid: true, errors: [] });
  
  const [isAddingStep, setIsAddingStep] = useState(false);
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [diffStepId, setDiffStepId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isExportingPoc, setIsExportingPoc] = useState(false);

  const categories = ['All', ...Array.from(new Set(TOOLS.map(t => t.category)))];

  const renderStabilityBadge = (tool: Tool) => {
    const cert = tool.certification || CertificationSystem.evaluateTool(tool);
    const readiness = getToolReadiness(tool);
    const status = cert?.status || readiness.stability;

    if (status === 'stable') {
      return (
        <span 
          id={`tool-badge-stable-${tool.id}`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 tracking-tight"
          title={`Stability: Stable (${Math.round(cert.score * 100)}% quality score)`}
        >
          <ShieldCheck size={11} className="text-emerald-600" />
          <span>Stable</span>
        </span>
      );
    }

    if (status === 'certified') {
      return (
        <span 
          id={`tool-badge-certified-${tool.id}`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 tracking-tight"
          title={`Stability: Certified (${Math.round(cert.score * 100)}% quality score)`}
        >
          <CheckCircle2 size={11} className="text-blue-600" />
          <span>Certified</span>
        </span>
      );
    }

    if (status === 'candidate') {
      return (
        <span 
          id={`tool-badge-candidate-${tool.id}`}
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 tracking-tight"
          title="Stability: Candidate (Under verification)"
        >
          <Zap size={11} className="text-purple-600" />
          <span>Candidate</span>
        </span>
      );
    }

    return (
      <span 
        id={`tool-badge-draft-${tool.id}`}
        className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 tracking-tight"
        title="Stability: Alpha/Draft"
      >
        <AlertCircle size={11} className="text-amber-600" />
        <span>Draft</span>
      </span>
    );
  };

  useEffect(() => {
    if (pipeline) {
      setValidation(validatePipeline(pipeline));
    }
  }, [pipeline]);

  useEffect(() => {
    if (id) {
      const found = PIPELINES.find(p => p.id === id);
      if (found) {
        setPipeline(JSON.parse(JSON.stringify(found))); // Deep clone
      } else {
        navigate('/tools');
      }
    } else {
      setPipeline({
        id: `custom-${Date.now()}`,
        name: "New Pipeline",
        description: "Custom workflow built by you.",
        steps: []
      });
    }
  }, [id, navigate]);

  const handleRun = async () => {
    if (!pipeline || pipeline.steps.length === 0) return;
    
    setIsRunning(true);
    setError(null);
    setContext(null);
    
    try {
      const result = await runPipeline(
        pipeline, 
        initialInput,
        (stepId) => setActiveStepId(stepId),
        (stepId, output) => {}
      );
      setContext(result);
    } catch (err: any) {
      setError(err.message || "An error occurred during pipeline execution.");
    } finally {
      setIsRunning(false);
      setActiveStepId(null);
    }
  };

  const addStep = (toolId: string) => {
    if (!pipeline) return;
    const tool = TOOLS.find(t => t.id === toolId);
    if (!tool) return;

    const newStep: PipelineStep = {
      id: `step-${Date.now()}`,
      toolId: toolId,
      title: tool.name
    };

    setPipeline({
      ...pipeline,
      steps: [...pipeline.steps, newStep]
    });
    setIsAddingStep(false);
    setSearchTerm('');
  };

  const removeStep = (stepId: string) => {
    if (!pipeline) return;
    setPipeline({
      ...pipeline,
      steps: pipeline.steps.filter(s => s.id !== stepId)
    });
  };

  const moveStep = (index: number, direction: 'up' | 'down') => {
    if (!pipeline) return;
    const newSteps = [...pipeline.steps];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    if (targetIndex < 0 || targetIndex >= newSteps.length) return;
    
    [newSteps[index], newSteps[targetIndex]] = [newSteps[targetIndex], newSteps[index]];
    setPipeline({ ...pipeline, steps: newSteps });
  };

  const updateStepConfig = (stepId: string, key: string, value: any) => {
    if (!pipeline) return;
    setPipeline({
      ...pipeline,
      steps: pipeline.steps.map(s => s.id === stepId ? {
        ...s,
        config: { ...s.config, [key]: value }
      } : s)
    });
  };

  const handleAutoBuild = async () => {
    if (!initialInput.trim()) return;
    
    setIsRunning(true);
    setError(null);
    try {
      const capabilities = await PipelinePlanner.decomposeIntent(initialInput);
      const plan = PipelinePlanner.createPlan(capabilities);
      
      if (plan.steps.length > 0) {
        const newPipeline: Pipeline = {
          id: `auto-${Date.now()}`,
          name: "AI Generated Pipeline",
          description: `Capabilities: ${capabilities.join(" → ")}`,
          steps: plan.steps.map((s, i) => ({
            id: `step-${i}-${Date.now()}`,
            toolId: s.tool.id,
            title: s.tool.name
          }))
        };
        setPipeline(newPipeline);
        if (plan.warnings.length > 0) {
          setError(`Pipeline built with warnings: ${plan.warnings.join(" ")}`);
        }
      } else {
        setError("AI could not determine a valid tool sequence for this input.");
      }
    } catch (err: any) {
      setError(`Auto-build failed: ${err.message}`);
    } finally {
      setIsRunning(false);
    }
  };

  const handleSave = () => {
    if (!pipeline) return;
    const savedPipelines = JSON.parse(localStorage.getItem('custom_pipelines') || '[]');
    const existingIndex = savedPipelines.findIndex((p: any) => p.id === pipeline.id);
    
    if (existingIndex >= 0) {
      savedPipelines[existingIndex] = pipeline;
    } else {
      savedPipelines.push(pipeline);
    }
    
    localStorage.setItem('custom_pipelines', JSON.stringify(savedPipelines));
    setSaveNotice('Saved locally');
    window.setTimeout(() => setSaveNotice(null), 2500);
  };

  const handleCreatePocReport = async () => {
    if (!pipeline || !context) return;
    setIsExportingPoc(true);
    try {
      const templates = await TemplateService.getAll();
      const pocTemplate = templates.find((t) => t.id === 'poc-report') || templates[0];
      if (!pocTemplate) return;

      const stepListMd = pipeline.steps
        .map((s, idx) => `${idx + 1}. **${s.title || s.toolId}** (\`${s.toolId}\`)`)
        .join('\n');

      const resultsMd = pipeline.steps
        .map((s, idx) => {
          const out = context.stepOutputs[s.id];
          if (out === undefined) return '';
          const duration = context.stepMetrics[s.id]?.duration;
          const formatted = typeof out === 'string' ? out : JSON.stringify(out, null, 2);
          return `### Step ${idx + 1}: ${s.title || s.toolId}${duration !== undefined ? ` (${duration}ms)` : ''}\n\n\`\`\`\n${formatted}\n\`\`\``;
        })
        .filter(Boolean)
        .join('\n\n');

      const created = await DocumentService.createFromTemplate({
        template: pocTemplate,
        title: `${pipeline.name} — PoC Report`,
        pipelineIds: [pipeline.id],
        initialContentBySection: {
          hypothesis: `Validate pipeline "${pipeline.name}" (${pipeline.description || 'custom DevTools workflow'}).`,
          setup: `Executed in DevTools Pipeline Builder:\n\n${stepListMd}\n\n**Initial Input:**\n\`\`\`\n${initialInput || '[Empty]'}\n\`\`\``,
          results: resultsMd || 'No step outputs captured.',
        },
      });
      navigate(`/documents/${created.id}`);
    } catch (err: any) {
      setError(err?.message || 'Failed to create PoC report.');
    } finally {
      setIsExportingPoc(false);
    }
  };

  if (!pipeline) return null;

  const filteredTools = TOOLS.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         t.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (t.capabilities && t.capabilities.some(c => c.toLowerCase().includes(searchTerm.toLowerCase())));
    const matchesCategory = activeCategory === 'All' || t.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
           <div className="flex items-center gap-2 text-blue-600 font-bold text-xs uppercase tracking-widest mb-1">
             <Zap size={14} fill="currentColor" /> Pipeline Builder
           </div>
           <h1 className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tight">{pipeline.name}</h1>
           <p className="text-gray-500 text-sm mt-1">{pipeline.description}</p>
        </div>
        <div className="flex items-center gap-3">
           {!validation.isValid && (
             <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold border border-amber-100">
               <AlertCircle size={14} />
               {validation.errors.length} Issues
             </div>
           )}
           {saveNotice && (
             <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
               {saveNotice}
             </span>
           )}
           <button 
             id="pipeline-save-button"
             onClick={handleSave}
             className="p-2 bg-white border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
             title="Save Pipeline"
           >
              <Copy size={18} />
           </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input & Steps */}
        <div className="lg:col-span-7 space-y-6">
          {/* Initial Input Card with Fast Generate Action on Mobile/Desktop */}
          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm md:text-base">
                <ArrowRight size={18} className="text-blue-600" /> Initial Input & Intent
              </h3>
              <button 
                id="pipeline-clear-input-button"
                onClick={() => setInitialInput('')}
                className="text-xs text-gray-500 hover:text-red-600 font-medium"
              >
                Clear
              </button>
            </div>
            
            <div className="p-4 md:p-6 space-y-4">
              <textarea 
                id="pipeline-initial-input"
                className="w-full h-32 md:h-36 p-4 font-mono text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none bg-gray-50/30"
                placeholder="Paste payload (JSON, URL, Text) or describe what to do (e.g., 'Parse CSV and extract emails')..."
                value={initialInput}
                onChange={(e) => setInitialInput(e.target.value)}
              />

              {/* Mobile-First AI Generate Bar directly next to Input */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1 border-t border-gray-100">
                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <Sparkles size={14} className="text-blue-600 flex-shrink-0" />
                  <span>AI capability decomposition ready</span>
                </div>
                <button
                  id="pipeline-generate-trigger-primary"
                  onClick={handleAutoBuild}
                  disabled={isRunning || !initialInput.trim()}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs md:text-sm font-semibold rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                >
                  {isRunning ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
                  <span>Generate Pipeline with AI</span>
                </button>
              </div>
            </div>
          </div>

          {/* Steps List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h3 className="font-bold text-gray-900 flex items-center gap-2">
                Pipeline Steps ({pipeline.steps.length})
              </h3>
              <span className="text-xs text-gray-400 font-medium">Auto-verified types</span>
            </div>
            
            {pipeline.steps.map((step, index) => {
              const tool = TOOLS.find(t => t.id === step.toolId);
              const isActive = activeStepId === step.id;
              const hasOutput = context?.stepOutputs[step.id];
              
              return (
                <div 
                  key={step.id} 
                  id={`pipeline-step-${step.id}`}
                  className={`relative bg-white border rounded-2xl transition-all ${
                    isActive ? 'border-blue-500 ring-4 ring-blue-50 shadow-lg' : 'border-gray-200 shadow-sm'
                  }`}
                >
                  <div className="p-4 flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center font-bold text-gray-500 text-sm">
                      {index + 1}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <h4 className="font-bold text-gray-900 text-sm md:text-base truncate">{step.title}</h4>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100">
                          {tool?.category}
                        </span>
                        {tool && renderStabilityBadge(tool)}
                      </div>
                      <p className="text-xs text-gray-500 truncate">
                        {tool?.description} 
                        {tool && ` • Reliability: ${Math.round(getToolReadiness(tool).reliability * 100)}%`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button 
                        id={`step-config-${step.id}`}
                        onClick={() => setExpandedStepId(expandedStepId === step.id ? null : step.id)}
                        className={`p-1.5 rounded-lg transition-colors ${expandedStepId === step.id ? 'bg-blue-50 text-blue-600' : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'}`}
                        title="Step Settings"
                      >
                        <Settings2 size={16} />
                      </button>
                      <button 
                        id={`step-move-up-${step.id}`}
                        onClick={() => moveStep(index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-50 rounded-lg disabled:opacity-30"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button 
                        id={`step-move-down-${step.id}`}
                        onClick={() => moveStep(index, 'down')}
                        disabled={index === pipeline.steps.length - 1}
                        className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-50 rounded-lg disabled:opacity-30"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <button 
                        id={`step-delete-${step.id}`}
                        onClick={() => removeStep(step.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Step Status Indicator */}
                  {isActive && (
                    <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-8 bg-blue-500 rounded-r-full animate-pulse" />
                  )}
                  {hasOutput && !isActive && (
                    <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-8 bg-green-500 rounded-r-full" />
                  )}

                  {/* Step Settings Panel */}
                  {expandedStepId === step.id && (
                    <div className="border-t border-gray-100 p-4 bg-gray-50/50 rounded-b-2xl animate-in slide-in-from-top-2">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Step Configuration</h5>
                          <div className="flex gap-2">
                            {tool?.inputTypes.map(type => (
                              <span key={type} className="text-[8px] font-bold px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded uppercase">In: {type}</span>
                            ))}
                            {tool?.outputTypes.map(type => (
                              <span key={type} className="text-[8px] font-bold px-1.5 py-0.5 bg-green-100 text-green-700 rounded uppercase">Out: {type}</span>
                            ))}
                          </div>
                        </div>
                        
                        {tool?.parameters && tool.parameters.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {tool.parameters.map(param => (
                              <div key={param.id} className="space-y-1">
                                <label className="text-xs font-medium text-gray-700 flex items-center gap-1">
                                  {param.name}
                                  {param.description && (
                                    <span className="group relative">
                                      <Info size={10} className="text-gray-400" />
                                      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-32 p-2 bg-gray-900 text-white text-[10px] rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                                        {param.description}
                                      </span>
                                    </span>
                                  )}
                                </label>
                                {param.type === 'select' ? (
                                  <select 
                                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-base md:text-xs focus:outline-none focus:border-blue-400"
                                    value={step.config?.[param.id] ?? param.default}
                                    onChange={(e) => updateStepConfig(step.id, param.id, e.target.value)}
                                  >
                                    {param.options?.map(opt => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                ) : param.type === 'number' ? (
                                  <input 
                                    type="number"
                                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-base md:text-xs focus:outline-none focus:border-blue-400"
                                    value={step.config?.[param.id] ?? param.default}
                                    onChange={(e) => updateStepConfig(step.id, param.id, parseInt(e.target.value))}
                                  />
                                ) : (
                                  <input 
                                    type="text"
                                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-base md:text-xs focus:outline-none focus:border-blue-400"
                                    value={step.config?.[param.id] ?? param.default}
                                    onChange={(e) => updateStepConfig(step.id, param.id, e.target.value)}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-gray-400 italic">No configurable parameters for this tool.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add Step Modal/Selector */}
            {isAddingStep ? (
              <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xl animate-in zoom-in-95">
                <div className="flex flex-col gap-4 mb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input 
                      id="search-tools-input"
                      autoFocus
                      type="text" 
                      placeholder="Search by tool name, category, or capability..." 
                      className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-base focus:outline-none focus:border-blue-400"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 custom-scrollbar no-scrollbar">
                    {categories.map(cat => (
                      <button
                        key={cat}
                        onClick={() => setActiveCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                          activeCategory === cat 
                            ? 'bg-blue-600 text-white' 
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-2 custom-scrollbar">
                  {filteredTools.length > 0 ? (
                    filteredTools.map(t => (
                      <button 
                        key={t.id}
                        id={`add-tool-step-${t.id}`}
                        onClick={() => addStep(t.id)}
                        className="w-full text-left p-2.5 rounded-xl hover:bg-blue-50/70 border border-transparent hover:border-blue-100 flex items-center justify-between group transition-colors"
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-bold text-sm text-gray-900 group-hover:text-blue-700 truncate">{t.name}</span>
                            <span className="text-[10px] text-gray-400 font-medium">({t.category})</span>
                            {renderStabilityBadge(t)}
                          </div>
                          <div className="text-xs text-gray-500 truncate">{t.description}</div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          {t.run ? (
                            <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">Ready</span>
                          ) : (
                            <span className="text-[10px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded font-semibold">UI Only</span>
                          )}
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="py-8 text-center text-gray-400 text-sm italic">
                      No tools found matching your search.
                    </div>
                  )}
                </div>
                <button 
                  id="cancel-add-step-button"
                  onClick={() => setIsAddingStep(false)}
                  className="w-full mt-4 py-2 text-sm font-bold text-gray-500 hover:text-gray-900"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <button 
                  id="pipeline-add-step-button"
                  onClick={() => setIsAddingStep(true)}
                  className="w-full py-4 border-2 border-dashed border-gray-200 rounded-2xl text-gray-400 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50/30 transition-all flex items-center justify-center gap-2 font-bold"
                >
                  <Plus size={20} /> Add Step
                </button>

                {/* Primary Execution Bar */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button 
                    id="pipeline-run-button"
                    onClick={handleRun}
                    disabled={isRunning || pipeline.steps.length === 0}
                    className="flex-1 px-6 py-4 bg-gray-900 text-white font-bold rounded-2xl hover:bg-gray-800 transition-all flex items-center justify-center gap-3 shadow-xl shadow-gray-900/20 disabled:opacity-50 active:scale-95"
                  >
                    {isRunning ? <Loader2 size={20} className="animate-spin" /> : <Play size={20} fill="currentColor" />}
                    <span className="text-base md:text-lg">Run Pipeline ({pipeline.steps.length} Steps)</span>
                  </button>
                  
                  <button 
                    id="pipeline-generate-trigger-secondary"
                    onClick={handleAutoBuild}
                    disabled={isRunning || !initialInput.trim()}
                    className="px-5 py-4 bg-blue-50 text-blue-700 font-bold rounded-2xl hover:bg-blue-100 transition-all flex items-center justify-center gap-2 disabled:opacity-50 active:scale-95 text-sm md:text-base"
                    title="Auto-build pipeline using AI"
                  >
                    <Wand2 size={18} />
                    <span>Auto-Build</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Results */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm h-full flex flex-col min-h-[500px] lg:min-h-[600px]">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm md:text-base">
                <CheckCircle2 size={18} className="text-green-600" /> Execution Output
              </h3>
              {context && (
                <div className="flex items-center gap-3">
                  <button
                    id="pipeline-save-poc-report-button"
                    onClick={handleCreatePocReport}
                    disabled={isExportingPoc}
                    className="text-xs text-gray-700 hover:text-gray-900 font-semibold flex items-center gap-1 disabled:opacity-50"
                  >
                    <FileText size={12} /> {isExportingPoc ? 'Creating...' : 'Save to PoC Report'}
                  </button>
                  <button 
                    id="pipeline-copy-output-button"
                    onClick={() => {
                      const lastStep = pipeline.steps[pipeline.steps.length - 1];
                      const output = context.stepOutputs[lastStep.id];
                      navigator.clipboard.writeText(typeof output === 'string' ? output : JSON.stringify(output, null, 2));
                    }}
                    className="text-xs text-blue-600 hover:underline font-bold flex items-center gap-1"
                  >
                    <Copy size={12} /> Copy Final
                  </button>
                </div>
              )}
            </div>
            
            <div className="flex-1 p-4 md:p-6 overflow-y-auto bg-gray-900 text-gray-100 font-mono text-xs md:text-sm custom-scrollbar">
              {isRunning ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-4 py-16">
                  <Loader2 size={32} className="animate-spin text-blue-500" />
                  <p className="animate-pulse">Executing pipeline steps...</p>
                </div>
              ) : error ? (
                <div className="flex items-start gap-3 text-red-400 p-2">
                  <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold mb-1">Execution Notice</p>
                    <p className="text-xs opacity-80 whitespace-pre-wrap">{error}</p>
                  </div>
                </div>
              ) : context ? (
                <div className="space-y-8">
                  {pipeline.steps.map((step, i) => {
                    const output = context.stepOutputs[step.id];
                    const metrics = context.stepMetrics[step.id];
                    if (!output) return null;
                    
                    return (
                      <div key={step.id} className="space-y-2">
                        <div className="flex items-center justify-between border-b border-gray-800 pb-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                              Step {i + 1}: {step.title}
                            </span>
                            {metrics && (
                              <span className="text-[10px] text-gray-500 flex items-center gap-1">
                                <Clock size={10} /> {metrics.duration}ms
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <button 
                              onClick={() => setDiffStepId(diffStepId === step.id ? null : step.id)}
                              className={`text-[10px] font-bold transition-colors ${diffStepId === step.id ? 'text-blue-400' : 'text-gray-500 hover:text-gray-300'}`}
                            >
                              {diffStepId === step.id ? 'HIDE DIFF' : 'SHOW DIFF'}
                            </button>
                            <span className="text-[10px] text-green-500 font-bold">SUCCESS</span>
                          </div>
                        </div>
                        
                        {diffStepId === step.id ? (
                          <div className="grid grid-cols-2 gap-4 text-[11px]">
                            <div className="space-y-1">
                              <div className="text-[9px] text-gray-400 font-bold uppercase">Input</div>
                              <pre className="p-2 bg-gray-800/50 rounded border border-gray-800 overflow-x-auto text-[10px]">
                                {i === 0 ? initialInput : context.stepOutputs[pipeline.steps[i-1].id]}
                              </pre>
                            </div>
                            <div className="space-y-1">
                              <div className="text-[9px] text-blue-400 font-bold uppercase">Output</div>
                              <pre className="p-2 bg-blue-900/20 rounded border border-blue-900/30 overflow-x-auto text-[10px]">
                                {typeof output === 'string' ? output : JSON.stringify(output, null, 2)}
                              </pre>
                            </div>
                          </div>
                        ) : (
                          <pre className="whitespace-pre-wrap break-all opacity-90 text-[11px] md:text-xs">
                            {typeof output === 'string' ? output : JSON.stringify(output, null, 2)}
                          </pre>
                        )}
                      </div>
                    );
                  })}
                  <div className="pt-4 border-t border-gray-800 text-center">
                    <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">End of Pipeline</span>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-gray-500 text-center space-y-4 py-16">
                  <Play size={40} className="opacity-20" />
                  <p className="max-w-[220px] text-xs">Configure your steps or use AI Auto-Build to generate and run your workflow.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
