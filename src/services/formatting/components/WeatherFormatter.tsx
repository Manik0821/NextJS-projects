/**
 * WeatherFormatter Component
 * 
 * Formats weather data into clean bullet-point display.
 * Used before showing weather insights to users.
 */

import React from "react";
import { WeatherDataPoint } from "../types";

interface WeatherFormatterProps {
  city: string;
  forecasts: WeatherDataPoint[];
  showSummary?: boolean;
}

export const WeatherFormatter: React.FC<WeatherFormatterProps> = ({
  city,
  forecasts,
  showSummary = true,
}) => {
  if (!forecasts || forecasts.length === 0) {
    return (
      <div className="text-slate-500 text-sm italic">
        No weather data available for {city}.
      </div>
    );
  }

  const hasRain = forecasts.some((f) => f.rain && f.rain > 0);
  const rainyDays = forecasts.filter((f) => f.rain && f.rain > 0);

  return (
    <div className="weather-formatted bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900 mb-4">
        Weather in {city}
      </h2>

      <ul className="list-disc pl-6 mb-6 space-y-2 text-slate-700">
        {forecasts.map((forecast, index) => {
          const rainStr =
            forecast.rain && forecast.rain > 0
              ? forecast.rain > 1
                ? `(rain ${forecast.rain}mm)`
                : `(light rain ${forecast.rain}mm)`
              : "(no rain)";

          return (
            <li key={index} className="flex items-start gap-2">
              <span className="text-indigo-600 font-bold">•</span>
              <span className="font-medium">{forecast.day}:</span>{" "}
              <span className="font-semibold">
                High {forecast.high}°C, Low {forecast.low}°C
              </span>{" "}
              <span className={forecast.rain && forecast.rain > 0 ? "text-red-600" : "text-green-600"}>
                {rainStr}
              </span>
            </li>
          );
        })}
      </ul>

      {showSummary && hasRain && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mt-4">
          <p className="text-amber-800 text-sm font-medium">
            🌧️ Rain expected on {rainyDays.length} day(s):{" "}
            {rainyDays.map((d) => d.day).join(", ")}
          </p>
        </div>
      )}

      {showSummary && !hasRain && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-4">
          <p className="text-green-800 text-sm font-medium">
            ☀️ No rain expected during this period.
          </p>
        </div>
      )}
    </div>
  );
};
