import React from 'react';
import Markdown from 'react-markdown';
import { safeExternalUrl } from '../../lib/ideaVaultDb';

interface MarkdownRendererProps {
  content: string;
  emptyPlaceholder?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  emptyPlaceholder = 'No Markdown content yet.',
}) => {
  if (!content || !content.trim()) {
    return <p className="text-sm text-gray-400 italic">{emptyPlaceholder}</p>;
  }

  return (
    <div className="text-sm text-gray-800 leading-relaxed space-y-3">
      <Markdown
        urlTransform={(url) => safeExternalUrl(url) || ''}
        components={{
          h1: ({ children }) => (
            <h1 className="text-xl font-bold text-gray-900 tracking-tight pt-2 pb-1 border-b border-gray-200">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold text-gray-900 tracking-tight pt-3 pb-1">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-gray-900 pt-2">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="text-sm text-gray-700 leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-sm text-gray-700">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-600 italic">
              {children}
            </blockquote>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="block bg-gray-900 text-gray-100 font-mono text-xs p-3.5 rounded-lg overflow-x-auto leading-relaxed">
                  {children}
                </code>
              );
            }
            return (
              <code className="bg-gray-100 text-gray-800 font-mono text-xs px-1.5 py-0.5 rounded">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-2">{children}</pre>,
          a: ({ href, children }) => {
            const verified = href ? safeExternalUrl(href) : null;
            if (!verified) {
              return <span className="text-gray-500 underline">{children}</span>;
            }
            return (
              <a
                href={verified}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline font-medium"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto border border-gray-200 rounded-lg my-3">
              <table className="w-full text-left text-xs border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-gray-50 border-b border-gray-200">{children}</thead>,
          th: ({ children }) => <th className="px-3 py-2 font-semibold text-gray-900">{children}</th>,
          td: ({ children }) => <td className="px-3 py-2 border-t border-gray-100 text-gray-700">{children}</td>,
          hr: () => <hr className="border-gray-200 my-4" />,
        }}
      >
        {content}
      </Markdown>
    </div>
  );
};
