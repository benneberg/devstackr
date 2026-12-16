import React, { useState, useRef } from 'react';
import { Sparkles, Globe, Bot, User, Send, Loader2, Code2, Terminal, ShieldAlert } from 'lucide-react';
import { MarkdownRenderer } from '../common/MarkdownRenderer';

const EXPERTS = [
  { id: 'web-scraper', name: 'Scraper Expert', role: 'Web Data Extraction', icon: Globe, color: 'text-blue-600' },
  { id: 'security-analyst', name: 'Security Analyst', role: 'Vulnerability Research', icon: ShieldAlert, color: 'text-red-600' },
  { id: 'devops-engineer', name: 'DevOps Engineer', role: 'Infrastructure & CI/CD', icon: Terminal, color: 'text-emerald-600' },
  { id: 'frontend-architect', name: 'Frontend Architect', role: 'UI/UX & Performance', icon: Code2, color: 'text-indigo-600' },
];

const SPEED_MODES = [
  { id: 'fast', name: 'Fast Response', description: 'Low latency concise answers.' },
  { id: 'deep', name: 'Deep Reasoning', description: 'Thorough multi-step analysis.' },
] as const;

export const ScraperExpert: React.FC = () => {
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedExpert, setSelectedExpert] = useState(EXPERTS[0]);
  const [selectedMode, setSelectedMode] = useState<(typeof SPEED_MODES)[number]>(SPEED_MODES[0]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      const response = await fetch('/api/gemini/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expertId: selectedExpert.id,
          speedMode: selectedMode.id,
          message: userMessage,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Request failed (${response.status})`);
      }

      const text =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply
          : "I couldn't generate a response for that prompt.";
      setMessages((prev) => [...prev, { role: 'assistant', content: text }]);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to reach assistant endpoint.';
      setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${errMsg}` }]);
    } finally {
      setIsLoading(false);
      setTimeout(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
      }, 100);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col h-[700px]">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gray-900 rounded-lg flex items-center justify-center text-white">
            <Bot size={20} />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">Expert Engineering Assistant</h2>
            <p className="text-xs text-gray-500 font-medium">Specialized domain guidance for engineering tasks</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="text-xs font-medium bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedMode.id}
            onChange={(e) =>
              setSelectedMode(SPEED_MODES.find((m) => m.id === e.target.value) || SPEED_MODES[0])
            }
          >
            {SPEED_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden flex-col sm:flex-row">
        {/* Expert Selector */}
        <div className="w-full sm:w-64 border-b sm:border-b-0 sm:border-r border-gray-200 bg-gray-50/50 p-4 space-y-4 overflow-y-auto shrink-0">
          <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block px-2">
            Select Expert
          </label>
          <div className="space-y-1">
            {EXPERTS.map((expert) => (
              <button
                key={expert.id}
                onClick={() => setSelectedExpert(expert)}
                className={`w-full text-left p-2.5 rounded-lg transition-colors flex items-center gap-3 border ${
                  selectedExpert.id === expert.id
                    ? 'bg-white border-gray-200 text-gray-900'
                    : 'border-transparent hover:bg-white/70 text-gray-700'
                }`}
              >
                <expert.icon size={18} className={expert.color} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-gray-900">{expert.name}</div>
                  <div className="text-xs text-gray-500 truncate">{expert.role}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-gray-200 hidden sm:block">
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
              <div className="flex items-center gap-2 text-blue-700 mb-1">
                <Sparkles size={12} />
                <span className="text-xs font-semibold">Expert Mode</span>
              </div>
              <p className="text-xs text-blue-700 leading-relaxed">
                Switching experts updates the persona and domain context for subsequent questions.
              </p>
            </div>
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-white min-w-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8">
                <div className={`w-14 h-14 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-center mb-4 ${selectedExpert.color}`}>
                  <selectedExpert.icon size={28} />
                </div>
                <h3 className="text-base font-semibold text-gray-900 mb-1.5">
                  {selectedExpert.name}
                </h3>
                <p className="text-gray-500 text-sm max-w-xs">
                  Ask anything about {selectedExpert.role.toLowerCase()}.
                </p>
              </div>
            ) : (
              messages.map((msg, i) => (
                <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div
                    className={`max-w-[80%] p-3.5 rounded-xl text-sm ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-50 text-gray-800 border border-gray-200'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                  <Bot size={16} className="text-gray-400" />
                </div>
                <div className="bg-gray-50 px-4 py-3 rounded-xl border border-gray-200 flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-blue-600" />
                  <span className="text-xs font-medium text-gray-500">Thinking...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="p-4 border-t border-gray-200">
            <div className="relative flex items-center gap-2">
              <input
                type="text"
                placeholder={`Ask the ${selectedExpert.name.toLowerCase()}...`}
                className="flex-1 pl-4 pr-12 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors outline-none"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
                className="absolute right-1.5 p-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:hover:bg-blue-600"
              >
                <Send size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
