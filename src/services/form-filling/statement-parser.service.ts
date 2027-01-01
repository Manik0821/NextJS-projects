/**
 * Statement Parser Service
 * 
 * Parses bulk user statements into structured form answers.
 * Uses heuristic matching + semantic analysis for entity extraction.
 */

import { FormQuestion } from "@/types/form";
import { ParsedAnswer, ParseResult } from "@/types/form-filling";

/**
 * Parse a bulk user statement into form answers
 */
export function parseStatement(
  statement: string,
  questions: FormQuestion[]
): ParseResult {
  const normalizedStatement = statement.trim();
  const answers: ParsedAnswer[] = [];
  const usedQuestionIds = new Set<string>();
  const unmapped: string[] = [];

  // Split statement into segments (by common delimiters)
  const segments = splitIntoSegments(normalizedStatement);

  // Try to map each segment to a question
  for (const segment of segments) {
    const match = matchSegmentToQuestion(segment, questions, usedQuestionIds);
    if (match) {
      answers.push(match);
      usedQuestionIds.add(match.questionId);
    } else if (segment.length > 2) {
      // Only track substantial unmapped segments
      unmapped.push(segment);
    }
  }

  // Find missing required questions
  const missingRequired = questions
    .filter((q) => q.required && !usedQuestionIds.has(q.id))
    .map((q) => q.id);

  return { answers, unmapped, missingRequired };
}

/**
 * Split statement into logical segments
 * Handles: commas, semicolons, "and", periods, newlines
 * Ignores apostrophes in contractions (I'm, don't, etc.)
 */
function splitIntoSegments(statement: string): string[] {
  // Split by common delimiters, but preserve quoted strings
  // Don't treat apostrophes in contractions as quotes
  const segments: string[] = [];
  let current = "";
  let inQuotes = false;
  let quoteChar = "";

  for (let i = 0; i < statement.length; i++) {
    const char = statement[i];
    const nextChar = statement[i + 1];
    const prevChar = statement[i - 1];

    // Detect quote characters, but ignore apostrophes in contractions
    // An apostrophe is a quote if: it's at start/end of word, or next to space/punctuation
    const isApostropheInContraction = 
      char === "'" && 
      /[a-zA-Z]/.test(prevChar) && 
      /[a-zA-Z]/.test(nextChar);

    if ((char === '"' || (char === "'" && !isApostropheInContraction)) && !inQuotes) {
      inQuotes = true;
      quoteChar = char;
      current += char;
    } else if (char === quoteChar && inQuotes) {
      inQuotes = false;
      quoteChar = "";
      current += char;
    } else if (!inQuotes && isDelimiter(char, nextChar, statement, i)) {
      if (current.trim()) {
        segments.push(current.trim());
      }
      current = "";
      // Skip "and" delimiter
      if (char === "a" && nextChar === "n" && statement[i + 2] === "d") {
        i += 2; // Skip "and"
      }
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    segments.push(current.trim());
  }

  // If no segments found, treat whole statement as one
  return segments.length > 0 ? segments : [statement];
}

/**
 * Check if character is a segment delimiter
 * Avoids splitting on periods in email addresses, URLs, or abbreviations
 */
function isDelimiter(
  char: string,
  nextChar: string,
  statement: string,
  index: number
): boolean {
  if (char === "," || char === ";" || char === "\n") {
    return true;
  }

  if (char === ".") {
    // Don't split on period if it's part of an email, URL, or abbreviation
    const prevChar = statement[index - 1];
    const nextNextChar = statement[index + 1];
    
    // Part of email (something@something.something)
    if (/[a-zA-Z0-9]/.test(prevChar) && /[a-zA-Z]/.test(nextNextChar)) {
      return false;
    }
    // Part of URL (http:// or https://)
    if (prevChar === "/" && nextNextChar === "/") {
      return false;
    }
    // Common abbreviations (e.g., etc., Mr., Dr.)
    if (/[a-zA-Z]/.test(prevChar) && /[a-zA-Z]/.test(nextNextChar) && index < 5) {
      return false;
    }
    return true;
  }

  if (
    char === "a" &&
    nextChar === "n" &&
    statement[index + 2] === "d" &&
    isWordBoundary(statement, index - 1) &&
    isWordBoundary(statement, index + 3)
  ) {
    return true;
  }

  return false;
}

function isWordBoundary(str: string, index: number): boolean {
  if (index < 0 || index >= str.length) return true;
  const char = str[index];
  return !/[a-zA-Z0-9_]/.test(char);
}

/**
 * Match a statement segment to the best question
 */
function matchSegmentToQuestion(
  segment: string,
  questions: FormQuestion[],
  usedQuestionIds: Set<string>
): ParsedAnswer | null {
  const availableQuestions = questions.filter((q) => !usedQuestionIds.has(q.id));
  if (availableQuestions.length === 0) return null;

  // Try exact option match first (highest confidence)
  const optionMatch = matchByOption(segment, availableQuestions);
  if (optionMatch) return optionMatch;

  // Try email detection
  const emailMatch = matchByEmail(segment, availableQuestions);
  if (emailMatch) return emailMatch;

  // Try name detection
  const nameMatch = matchByName(segment, availableQuestions);
  if (nameMatch) return nameMatch;

  // Try semantic matching by question title/keywords
  const semanticMatch = matchBySemantics(segment, availableQuestions);
  if (semanticMatch) return semanticMatch;

  // Fallback: assign to first unanswered question (low confidence)
  const fallback = availableQuestions[0];
  return {
    questionId: fallback.id,
    value: fallback.type === "checkbox" ? [segment] : segment,
    confidence: 0.3,
    reasoning: `Fallback assignment to "${fallback.title}"`,
  };
}

/**
 * Match segment to question by checking if it matches an option
 */
function matchByOption(
  segment: string,
  questions: FormQuestion[]
): ParsedAnswer | null {
  const normalizedSegment = segment.toLowerCase().trim();

  for (const q of questions) {
    if (!["multiple_choice", "dropdown", "checkbox"].includes(q.type)) continue;

    for (const option of q.options) {
      if (option.toLowerCase() === normalizedSegment) {
        return {
          questionId: q.id,
          value: q.type === "checkbox" ? [option] : option,
          confidence: 0.95,
          reasoning: `Exact match to option "${option}"`,
        };
      }
      // Partial match
      if (
        option.toLowerCase().includes(normalizedSegment) ||
        normalizedSegment.includes(option.toLowerCase())
      ) {
        return {
          questionId: q.id,
          value: q.type === "checkbox" ? [option] : option,
          confidence: 0.8,
          reasoning: `Partial match to option "${option}"`,
        };
      }
    }
  }
  return null;
}

/**
 * Match segment to email question
 * Extracts email from segment even if surrounded by other text
 */
function matchByEmail(
  segment: string,
  questions: FormQuestion[]
): ParsedAnswer | null {
  // Extract email from segment
  const emailRegex = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  const match = segment.match(emailRegex);
  if (!match) return null;
  const email = match[0];

  const emailQuestion = questions.find(
    (q) =>
      q.type === "short_text" &&
      (q.title.toLowerCase().includes("email") ||
        q.title.toLowerCase().includes("e-mail"))
  );

  if (emailQuestion) {
    return {
      questionId: emailQuestion.id,
      value: email,
      confidence: 0.98,
      reasoning: "Valid email format detected",
    };
  }
  return null;
}

/**
 * Match segment to name question
 */
function matchByName(
  segment: string,
  questions: FormQuestion[]
): ParsedAnswer | null {
  // Simple heuristic: 2-3 words, capitalized, no special chars
  const nameRegex = /^[A-Z][a-z]+(?:\s[A-Z][a-z]+){1,2}$/;
  if (!nameRegex.test(segment.trim())) return null;

  const nameQuestion = questions.find(
    (q) =>
      q.type === "short_text" &&
      (q.title.toLowerCase().includes("name") ||
        q.title.toLowerCase().includes("full name") ||
        q.title.toLowerCase().includes("your name"))
  );

  if (nameQuestion) {
    return {
      questionId: nameQuestion.id,
      value: segment.trim(),
      confidence: 0.85,
      reasoning: "Name-like format detected",
    };
  }
  return null;
}

/**
 * Match segment by semantic similarity to question title
 */
function matchBySemantics(
  segment: string,
  questions: FormQuestion[]
): ParsedAnswer | null {
  const segmentLower = segment.toLowerCase();
  let bestMatch: ParsedAnswer | null = null;
  let bestScore = 0;

  for (const q of questions) {
    const score = calculateSemanticScore(segmentLower, q);
    if (score > bestScore && score > 0.4) {
      bestScore = score;
      bestMatch = {
        questionId: q.id,
        value: q.type === "checkbox" ? [segment] : segment,
        confidence: score,
        reasoning: `Semantic match to "${q.title}" (score: ${score.toFixed(2)})`,
      };
    }
  }

  return bestMatch;
}

/**
 * Calculate semantic similarity score between segment and question
 */
function calculateSemanticScore(segment: string, question: FormQuestion): number {
  const questionWords = question.title
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const segmentWords = segment.split(/\s+/).filter((w) => w.length > 2);

  if (questionWords.length === 0 || segmentWords.length === 0) return 0;

  let matches = 0;
  for (const qWord of questionWords) {
    for (const sWord of segmentWords) {
      if (sWord.includes(qWord) || qWord.includes(sWord)) {
        matches++;
        break;
      }
    }
  }

  return matches / Math.max(questionWords.length, segmentWords.length);
}

/**
 * Generate answers from persona description
 */
export async function generateFromPersona(
  personaDescription: string,
  questions: FormQuestion[]
): Promise<ParsedAnswer[]> {
  // This would typically call an LLM. For now, use heuristic generation.
  // In production, replace with actual LLM call.
  return generateHeuristicAnswers(personaDescription, questions);
}

/**
 * Heuristic answer generation based on persona keywords
 */
function generateHeuristicAnswers(
  persona: string,
  questions: FormQuestion[]
): ParsedAnswer[] {
  const personaLower = persona.toLowerCase();
  const isPositive = /love|like|great|good|happy|satisfied|excellent|amazing/.test(
    personaLower
  );
  const isNegative = /hate|dislike|bad|poor|frustrat|angry|disappoint|terrible/.test(
    personaLower
  );
  const isTechnical = /develop|engineer|code|api|technical|programmer/.test(
    personaLower
  );
  const isDetailed = /detail|thorough|comprehensive|in-depth/.test(personaLower);

  return questions.map((q) => {
    let value: string | string[];
    let confidence = 0.6;
    let reasoning = `Generated from persona: "${persona}"`;

    if (q.type === "short_text") {
      if (q.title.toLowerCase().includes("name")) {
        value = isTechnical ? "Alex Chen" : "Jordan Smith";
      } else if (q.title.toLowerCase().includes("email")) {
        value = isTechnical ? "alex.chen@dev.example" : "jordan.smith@example.com";
      } else {
        value = isDetailed ? "Detailed response based on experience" : "My answer";
      }
    } else if (q.type === "paragraph") {
      value = isDetailed
        ? "I have extensive experience with this topic. The key strengths are... [detailed response]"
        : "Here's my feedback on this topic.";
    } else if (["multiple_choice", "dropdown"].includes(q.type)) {
      // Pick positive/negative option based on sentiment
      const positiveOptions = q.options.filter((o) =>
        /good|great|excellent|satisfied|happy|yes|agree|5|4/.test(o.toLowerCase())
      );
      const negativeOptions = q.options.filter((o) =>
        /bad|poor|dissatisfied|unhappy|no|disagree|1|2/.test(o.toLowerCase())
      );

      if (isPositive && positiveOptions.length > 0) {
        value = positiveOptions[0];
        confidence = 0.8;
      } else if (isNegative && negativeOptions.length > 0) {
        value = negativeOptions[0];
        confidence = 0.8;
      } else {
        value = q.options[0];
      }
    } else if (q.type === "checkbox") {
      // Select 1-2 options
      const count = isDetailed ? 2 : 1;
      value = q.options.slice(0, count);
    } else {
      value = q.options[0] || "";
    }

    return {
      questionId: q.id,
      value,
      confidence,
      reasoning,
    };
  });
}