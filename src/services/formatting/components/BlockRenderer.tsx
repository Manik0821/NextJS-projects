/**
 * BlockRenderer Component
 * 
 * Renders individual formatted blocks based on their type.
 * Supports headings, bullet lists, numbered lists, paragraphs, blockquotes, code blocks, etc.
 */

import React from "react";
import { FormattedBlock } from "../types";

interface BlockRendererProps {
  block: FormattedBlock;
  escapeHtml?: boolean;
}

const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

const processInlineFormatting = (text: string, escape: boolean): string => {
  let processed = text;
  
  if (escape) {
    processed = escapeHtml(processed);
  }
  
  // Bold: **text**
  processed = processed.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  
  // Italic: *text*
  processed = processed.replace(/\*(.+?)\*/g, "<em>$1</em>");
  
  // Links: [text](url)
  processed = processed.replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  
  return processed;
};

export const BlockRenderer: React.FC<BlockRendererProps> = ({
  block,
  escapeHtml: shouldEscape = true,
}) => {
  const { type, content, children, metadata } = block;
  const processedContent = processInlineFormatting(content, shouldEscape);

  switch (type) {
    case "heading-1":
      return (
        <h1 className="text-3xl font-bold text-slate-900 mb-4 mt-6">
          {processedContent}
        </h1>
      );
    
    case "heading-2":
      return (
        <h2 className="text-2xl font-bold text-slate-900 mb-3 mt-5">
          {processedContent}
        </h2>
      );
    
    case "heading-3":
      return (
        <h3 className="text-xl font-bold text-slate-900 mb-2 mt-4">
          {processedContent}
        </h3>
      );
    
    case "bullet-list":
      return (
        <ul className="list-disc pl-6 mb-4 mt-2 text-slate-700 space-y-1">
          {children?.map((child, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="text-indigo-600 font-bold">•</span>
              <span dangerouslySetInnerHTML={{ __html: processInlineFormatting(child.content, shouldEscape) }} />
            </li>
          ))}
        </ul>
      );
    
    case "numbered-list":
      return (
        <ol className="list-decimal pl-6 mb-4 mt-2 text-slate-700 space-y-1">
          {children?.map((child, index) => (
            <li key={index} dangerouslySetInnerHTML={{ __html: processInlineFormatting(child.content, shouldEscape) }} />
          ))}
        </ol>
      );
    
    case "paragraph":
      return (
        <p className="mb-3 text-slate-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: processedContent }} />
      );
    
    case "blockquote":
      return (
        <blockquote className="border-l-4 border-indigo-500 pl-4 py-2 my-4 bg-slate-50 italic text-slate-700">
          {processedContent}
        </blockquote>
      );
    
    case "code-block":
      return (
        <div className="bg-slate-900 text-slate-100 p-4 rounded-lg mb-4 font-mono text-sm overflow-x-auto">
          {metadata?.language ? (
            <div className="text-xs text-slate-400 mb-2 uppercase">{metadata.language}</div>
          ) : null}
          <pre className="whitespace-pre-wrap">{content}</pre>
        </div>
      );
    
    case "horizontal-rule":
      return (
        <hr className="my-6 border-t border-slate-200" />
      );
    
    case "empty":
      return null;
    
    default:
      return (
        <p className="mb-3 text-slate-700">{processedContent}</p>
      );
  }
};
