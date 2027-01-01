// src/models/tasks.ts

import { MODELS } from "./models";

export const TASK_CONFIG = {
  classifier: {
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0,
    maxTokens: 2048,
  },

  chat: {
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0.3,
    maxTokens: 2048,
  },

  reasoning: {
    model: MODELS.NEMOTRON_LIGHTNING,
    temperature: 0,
    maxTokens: 2048,
  },
} as const;