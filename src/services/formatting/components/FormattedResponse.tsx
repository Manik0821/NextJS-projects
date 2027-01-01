/**
 * FormattedResponse Component
 * 
 * Main component for rendering formatted AI responses.
 * Takes raw text, parses it into blocks, and renders each block appropriately.
 */

import React from "react";
import { formatResponse } from "../formatter";
import { BlockRenderer } from "./BlockRenderer";
import { FormattedBlock, FormattedResponse as FormattedResponseType } from "../types";

interface FormattedResponseProps {
  text: string;
  blocks?: FormattedBlock[];
  options?: {
    bulletStyle?: "dash" | "asterisk" | "checklist";
    headingStyle?: "h1" | "h2" | "h3";
    maxLineLength?: number;
    preserveWhitespace?: boolean;
    escapeHtml?: boolean;
  };
  className?: string;
}

export const FormattedResponse: React.FC<FormattedResponseProps> = ({
  text,
  blocks: providedBlocks,
  options,
  className = "",
}) => {
  const formatted = providedBlocks
    ? { blocks: providedBlocks, rawText: text }
    : formatResponse(text);

  return (
    <div className={`formatted-response ${className}`}>
      {formatted.blocks.map((block, index) => (
        <BlockRenderer
          key={index}
          block={block}
          escapeHtml={options?.escapeHtml ?? true}
        />
      ))}
    </div>
  );
};

export { formatResponse };
export type { FormattedResponseType };
