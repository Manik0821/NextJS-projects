/**
 * Formatting Service Index
 * 
 * Main entry point for all formatting utilities.
 * Provides formatted response components and utility functions.
 */

export { formatResponse } from "./formatter";
export { FormattedResponse } from "./components/FormattedResponse";
export { BlockRenderer } from "./components/BlockRenderer";
export { WeatherFormatter } from "./components/WeatherFormatter";
export { MovieFormatter } from "./components/MovieFormatter";

export type {
  FormattedResponse as FormattedResponseType,
  FormattedBlock,
  BlockType,
  FormattingOptions,
  WeatherDataPoint,
  MovieDataPoint,
  FormattedWeather,
  FormattedMovie,
} from "./types";

export {
  formatWeatherData,
  formatMovieData,
  escapeHtml,
  formatBold,
  formatItalic,
  formatLinks,
} from "./formatter";
