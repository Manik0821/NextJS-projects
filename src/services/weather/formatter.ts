/**
 * Weather Message Formatter
 * 
 * Formats raw weather data into human-readable messages,
 * similar to the Delhi weekly summary format shown in the prompt.
 */

export interface DailyForecast {
  date: string;
  high: number;    // High temperature in °C
  low: number;     // Low temperature in °C
  rain?: number;   // Rain in mm (optional)
  description?: string;
}

export interface WeeklyWeather {
  city: string;
  forecasts: DailyForecast[];
}

/**
 * Formats a week's worth of weather data into a human-readable message.
 * Uses bullet points for clean, scannable output.
 * 
 * @param weather - Weekly weather data for a city
 * @returns Formatted message string (bullet-point format, empty if no data)
 */
export function formatWeeklyWeather(weather: WeeklyWeather): string {
  const { city, forecasts } = weather;
  
  if (!city || !forecasts || forecasts.length === 0) {
    return '';
  }

  // Build each day's summary as bullet points
  const bulletPoints = forecasts.map((forecast, index) => {
    const dayName = getDayName(index);
    const rainStr = forecast.rain !== undefined
      ? forecast.rain > 0 
        ? forecast.rain > 1 ? `(rain ${forecast.rain}mm)` : `(light rain ${forecast.rain}mm)` 
        : '(no rain)'
      : '';
    
    return `- **${dayName}:** High ${forecast.high}°C, Low ${forecast.low}°C ${rainStr}`;
  });

  return bulletPoints.join('\n');
}

function getDayName(index: number): string {
  const days = ['Dec 24', 'Dec 25', 'Dec 26', 'Dec 28', 'Dec 29', 'Dec 30'];
  return index < days.length ? days[index] : `Day ${index + 1}`;
}

export function formatCurrentWeather(city: string, temperature: number, humidity: number, windSpeed: number, conditions?: string): string {
  const conditionStr = conditions ? `, ${conditions}` : '';
  return `Current conditions in ${city}: ${temperature}°C, ${humidity}% humidity, ${windSpeed} km/h wind${conditionStr}`;
}

export function formatDailyForecast(day: DailyForecast): string {
  const rainStr = day.rain !== undefined
    ? day.rain > 0 
      ? day.rain > 1 ? `(rain ${day.rain}mm)` : `(light rain ${day.rain}mm)` 
      : '(no rain)'
    : '';
  
  return `${getDayNameFromIndex(0)}: High ${day.high}°C, Low ${day.low}°C ${rainStr}`;
}

function getDayNameFromIndex(index: number): string {
  const days = ['Dec 24', 'Dec 25', 'Dec 26', 'Dec 27', 'Dec 28', 'Dec 29', 'Dec 30'];
  return index < days.length ? days[index] : `Day ${index + 1}`;
}
