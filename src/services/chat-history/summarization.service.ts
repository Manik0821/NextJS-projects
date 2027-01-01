/**
 * Summarization Service
 * 
 * Compresses chat exchanges into 1-line summaries with key facts.
 * Uses heuristic extraction (no additional LLM calls) for efficiency.
 */

import { ChatMessage, DataStoreEntry, SummarizationResult } from "@/types/chat-history";

/**
 * Summarize a single exchange (user + assistant pair)
 * Extracts large objects to data store, generates summaries and key facts
 */
export function summarizeExchange(
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
  dataStore: Map<string, DataStoreEntry>
): SummarizationResult {
  // Extract large objects to data store
  const dataRefs = extractLargeObjects(userMsg, assistantMsg, dataStore);
  
  // Generate 1-line summaries
  const userSummary = generateSummary(userMsg.content, 'query');
  const assistantSummary = generateSummary(assistantMsg.content, 'response');
  
  // Extract key facts
  const keyFacts = extractKeyFacts(userMsg.content, assistantMsg.content);
  
  return { userSummary, assistantSummary, keyFacts, dataRefs };
}

/**
 * Generate a 1-line summary of a message
 */
function generateSummary(text: string, type: 'query' | 'response'): string {
  if (!text || !text.trim()) {
    return type === 'query' ? 'User asked: (empty)' : 'AI responded: (empty)';
  }
  
  // Get first meaningful sentence
  const sentences = text
    .split(/[.!?]+/)
    .map(s => s.trim())
    .filter(s => s.length > 10);
  
  const firstSentence = sentences[0] || text.substring(0, 120);
  
  // Extract key entities
  const entities = extractEntities(text);
  const entitySuffix = entities.length > 0 ? ` [${entities.join(', ')}]` : '';
  
  const prefix = type === 'query' ? 'User asked' : 'AI responded';
  const summary = `${prefix}: ${firstSentence}${entitySuffix}`;
  
  // Cap at ~150 chars for token efficiency
  return summary.length > 150 ? summary.substring(0, 147) + '...' : summary;
}

/**
 * Extract key entities from text (emails, form IDs, cities, etc.)
 */
function extractEntities(text: string): string[] {
  const entities: string[] = [];
  
  // Email addresses
  const emails = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (emails) entities.push(...emails.slice(0, 2));
  
  // Form IDs (24-char hex)
  const formIds = text.match(/[a-f0-9]{24}/gi);
  if (formIds) entities.push(...formIds.slice(0, 2).map(id => `form:${id}`));
  
  // City names (capitalized words, common pattern)
  const cityMatch = text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g);
  if (cityMatch) {
    const cities = cityMatch.filter(c => 
      /^(?:New|San|Los|Las|Santa|Fort|Port|St|Mount|Lake|North|South|East|West)\s/.test(c) ||
      ['London', 'Paris', 'Tokyo', 'New York', 'Berlin', 'Sydney', 'Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Hyderabad', 'Pune', 'Kolkata'].includes(c)
    );
    if (cities.length) entities.push(...cities.slice(0, 2));
  }
  
  // Numbers that might be IDs or counts
  const numbers = text.match(/\b\d{4,}\b/g);
  if (numbers) entities.push(...numbers.slice(0, 1).map(n => `id:${n}`));
  
  return [...new Set(entities)]; // Deduplicate
}

/**
 * Extract key facts from an exchange
 */
function extractKeyFacts(userText: string, assistantText: string): string[] {
  const facts: string[] = [];
  const combined = (userText + ' ' + assistantText).toLowerCase();
  
  // Form-related facts
  if (/submit|submitted|filled|fill/.test(combined)) {
    if (/success|submitted|recorded/.test(assistantText)) {
      facts.push('Form submitted successfully');
    } else if (/error|failed/.test(assistantText)) {
      facts.push('Form submission failed');
    } else {
      facts.push('Form filling initiated');
    }
  }
  
  if (/form.*schema|schema.*form|questions.*form/.test(combined)) {
    facts.push('Form schema retrieved');
  }
  
  if (/validate|validation/.test(combined)) {
    facts.push('Response validated');
  }
  
  // Weather facts
  if (/weather|temperature|forecast|humidity|wind/.test(userText)) {
    const city = extractCity(userText);
    if (city) {
      facts.push(`Weather checked for ${city}`);
    } else {
      facts.push('Weather query made');
    }
  }
  
  // Movie facts
  if (/movie|film|tmdb|recommend/.test(userText)) {
    facts.push('Movie query made');
  }
  
  // Scheduler facts
  if (/schedule|task|calendar|event/.test(userText)) {
    facts.push('Scheduler interaction');
  }
  
  // Confirmation/decision facts
  if (/confirm|confirmed|yes|approved|proceed/.test(assistantText)) {
    facts.push('User confirmed action');
  }
  
  if (/cancel|abort|stop|never mind/.test(userText)) {
    facts.push('User cancelled action');
  }
  
  // Data retrieval facts
  if (/retrieve|fetch|get|show.*response|list.*response/.test(userText)) {
    facts.push('Data retrieval requested');
  }
  
  // AI form building
  if (/create.*form|build.*form|generate.*form|add.*question/.test(userText)) {
    facts.push('AI form building used');
  }
  
  // Limit to top 5 facts
  return facts.slice(0, 5);
}

/**
 * Extract city name from text (simple heuristic)
 */
function extractCity(text: string): string | null {
  // Common city patterns
  const cityPatterns = [
    /(?:in|for|at)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g,
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+weather/g,
    /weather\s+(?:in|for)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/g,
  ];
  
  for (const pattern of cityPatterns) {
    const matches = [...text.matchAll(pattern)];
    for (const match of matches) {
      const city = match[1]?.trim();
      if (city && city.length > 1 && !/^(?:the|a|an|for|in|at|on|with|from|to|of|and|or|but)$/i.test(city)) {
        return city;
      }
    }
  }
  
  return null;
}

/**
 * Extract large objects from messages and store in data store
 * Returns references to stored data
 */
function extractLargeObjects(
  userMsg: ChatMessage,
  assistantMsg: ChatMessage,
  dataStore: Map<string, DataStoreEntry>
): string[] {
  const refs: string[] = [];
  const combined = userMsg.content + '\n' + assistantMsg.content;
  
  // Detect form data (JSON-like structures with form fields)
  if (hasFormData(combined)) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dataStore.set(id, {
      id,
      type: 'form',
      data: extractFormData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
    });
    refs.push(id);
  }
  
  // Detect weather data
  if (hasWeatherData(combined)) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dataStore.set(id, {
      id,
      type: 'weather',
      data: extractWeatherData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
    refs.push(id);
  }
  
  // Detect movie data
  if (hasMovieData(combined)) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dataStore.set(id, {
      id,
      type: 'movie',
      data: extractMovieData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
    refs.push(id);
  }
  
  // Detect large JSON objects
  if (hasLargeJson(combined)) {
    const id = `data_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dataStore.set(id, {
      id,
      type: 'json',
      data: extractJsonData(combined),
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });
    refs.push(id);
  }
  
  return refs;
}

/**
 * Check if text contains form data
 */
function hasFormData(text: string): boolean {
  return /form.*\{|questions.*\[|"title"\s*:|"type"\s*:|"required"\s*:/.test(text);
}

/**
 * Extract form data from text
 */
function extractFormData(text: string): any {
  try {
    // Try to find JSON-like structures
    const jsonMatches = text.match(/\{[\s\S]*?\}/g);
    if (jsonMatches) {
      for (const match of jsonMatches) {
        try {
          const parsed = JSON.parse(match);
          if (parsed.title || parsed.questions || parsed.formId) {
            return parsed;
          }
        } catch {
          // Not valid JSON, continue
        }
      }
    }
  } catch {
    // Ignore parsing errors
  }
  return { raw: text.substring(0, 500) };
}

/**
 * Check if text contains weather data
 */
function hasWeatherData(text: string): boolean {
  return /temperature|humidity|wind|forecast|weather/.test(text.toLowerCase()) && 
         (/\d+°?[CF]/.test(text) || /\{[\s\S]*temperature[\s\S]*\}/.test(text));
}

/**
 * Extract weather data from text
 */
function extractWeatherData(text: string): any {
  const data: any = {};
  
  // Extract temperature
  const tempMatch = text.match(/(\d+(?:\.\d+)?)\s*°?[CF]/);
  if (tempMatch) data.temperature = tempMatch[1];
  
  // Extract humidity
  const humidityMatch = text.match(/humidity[:\s]+(\d+(?:\.\d+)?)\s*%?/i);
  if (humidityMatch) data.humidity = humidityMatch[1];
  
  // Extract wind
  const windMatch = text.match(/wind[:\s]+(\d+(?:\.\d+)?)\s*(?:kmh|mph|m\/s)?/i);
  if (windMatch) data.wind = windMatch[1];
  
  // Extract forecast JSON if present
  const jsonMatch = text.match(/\{[\s\S]*(?:forecast|daily|hourly)[\s\S]*\}/);
  if (jsonMatch) {
    try {
      data.forecast = JSON.parse(jsonMatch[0]);
    } catch {
      data.forecastRaw = jsonMatch[0].substring(0, 1000);
    }
  }
  
  return Object.keys(data).length > 0 ? data : { raw: text.substring(0, 500) };
}

/**
 * Check if text contains movie data
 */
function hasMovieData(text: string): boolean {
  return /movie|film|tmdb|rating|overview|genre/.test(text.toLowerCase()) &&
         (/\{[\s\S]*title[\s\S]*\}/.test(text) || /\d+\/\d+/.test(text));
}

/**
 * Extract movie data from text
 */
function extractMovieData(text: string): any {
  const data: any = {};
  
  // Extract rating
  const ratingMatch = text.match(/(\d+(?:\.\d+)?)\s*\/\s*10/);
  if (ratingMatch) data.rating = ratingMatch[1];
  
  // Extract title
  const titleMatch = text.match(/"title"\s*:\s*"([^"]+)"/);
  if (titleMatch) data.title = titleMatch[1];
  
  return Object.keys(data).length > 0 ? data : { raw: text.substring(0, 500) };
}

/**
 * Check if text contains large JSON
 */
function hasLargeJson(text: string): boolean {
  return /\{[\s\S]{200,}\}/.test(text);
}

/**
 * Extract JSON data from text
 */
function extractJsonData(text: string): any {
  const jsonMatches = text.match(/\{[\s\S]{200,}\}/g);
  if (jsonMatches) {
    for (const match of jsonMatches) {
      try {
        return JSON.parse(match);
      } catch {
        // Continue to next match
      }
    }
  }
  return { raw: text.substring(0, 500) };
}