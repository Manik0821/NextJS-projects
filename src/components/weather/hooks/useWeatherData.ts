"use client";

import { useCallback, useState } from "react";

export interface WeatherData {
  current: any;
  hourly: any;
  daily: any;
}

export interface UseWeatherDataReturn {
  currentData: any;
  forecastData: any;
  historicalData: any;
  loading: boolean;
  error: string | null;
  fetchWeather: (city: string) => Promise<void>;
  clearWeather: () => void;
}

export function useWeatherData(): UseWeatherDataReturn {
  const [currentData, setCurrentData] = useState<any>(null);
  const [forecastData, setForecastData] = useState<any>(null);
  const [historicalData, setHistoricalData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = useCallback(async (city: string) => {
    const targetCity = city.trim();
    if (!targetCity) return;

    setLoading(true);
    setError(null);

    try {
      const [currentRes, forecastRes, historicalRes] =
        await Promise.all([
          fetch(`/api/weather/current?name=${encodeURIComponent(targetCity)}`),
          fetch(`/api/weather/forecast?name=${encodeURIComponent(targetCity)}`),
          fetch(`/api/weather/historical?name=${encodeURIComponent(targetCity)}`),
        ]);

      const current = await currentRes.json();
      const forecast = await forecastRes.json();
      const historical = await historicalRes.json();

      setCurrentData(current);
      setForecastData(forecast);
      setHistoricalData(historical);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch weather data");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearWeather = useCallback(() => {
    setCurrentData(null);
    setForecastData(null);
    setHistoricalData(null);
    setError(null);
    setLoading(false);
  }, []);

  return {
    currentData,
    forecastData,
    historicalData,
    loading,
    error,
    fetchWeather,
    clearWeather,
  };
}
