"use client";

import { useState } from "react";

export interface UseWeatherAIReturn {
  aiCity: string;
  setAiCity: (city: string) => void;
  canShowAI: boolean;
}

export function useWeatherAI(): UseWeatherAIReturn {
  const [aiCity, setAiCity] = useState("");

  const canShowAI = Boolean(aiCity);

  return {
    aiCity,
    setAiCity,
    canShowAI,
  };
}
