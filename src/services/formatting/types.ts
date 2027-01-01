/**
 * Formatting Service Types
 * 
 * Defines types for markdown-to-component mapping and response formatting.
 */

export type BlockType = 
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'bullet-list'
  | 'numbered-list'
  | 'paragraph'
  | 'blockquote'
  | 'code-block'
  | 'horizontal-rule'
  | 'bold-text'
  | 'italic-text'
  | 'link'
  | 'image'
  | 'table'
  | 'empty';

export interface FormattedBlock {
  type: BlockType;
  content: string;
  children?: FormattedBlock[];
  level?: number;
  metadata?: Record<string, any>;
}

export interface FormattedResponse {
  blocks: FormattedBlock[];
  rawText: string;
  hasBullets: boolean;
  hasHeadings: boolean;
  hasBold: boolean;
  wordCount: number;
}

export interface FormattingOptions {
  bulletStyle?: 'dash' | 'asterisk' | 'checklist';
  headingStyle?: 'h1' | 'h2' | 'h3';
  maxLineLength?: number;
  preserveWhitespace?: boolean;
  escapeHtml?: boolean;
}

export interface WeatherDataPoint {
  day: string;
  high: number;
  low: number;
  rain?: number;
  conditions?: string;
}

export interface MovieDataPoint {
  title: string;
  year: string;
  rating: number;
  overview: string;
  media_type: string;
  poster_path?: string;
}

export interface FormattedWeather {
  city: string;
  dataPoints: WeatherDataPoint[];
  summary: string;
}

export interface FormattedMovie {
  title: string;
  year: string;
  rating: number;
  overview: string;
  media_type: string;
  keyPoints: string[];
}
