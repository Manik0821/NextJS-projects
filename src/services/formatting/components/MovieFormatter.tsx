/**
 * MovieFormatter Component
 * 
 * Formats movie data into clean bullet-point display.
 * Used before showing movie insights to users.
 */

import React from "react";

interface MovieFormatterProps {
  title: string;
  year: string;
  rating: number;
  overview: string;
  media_type: string;
  poster_path?: string;
}

export const MovieFormatter: React.FC<MovieFormatterProps> = ({
  title,
  year,
  rating,
  overview,
  media_type,
  poster_path,
}) => {
  return (
    <div className="movie-formatted bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
      <div className="flex flex-col md:flex-row gap-6 mb-6">
        {poster_path && (
          <img
            src={`https://image.tmdb.org/t/p/w500${poster_path}`}
            alt={title}
            className="w-48 h-72 object-cover rounded-lg shadow-md"
          />
        )}
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">
            {title}
          </h1>
          <div className="flex items-center gap-4 text-slate-600 mb-4">
            <span className="font-medium">Year:</span>
            <span>{year}</span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
              {media_type}
            </span>
            <span className="font-bold text-indigo-600">
              ⭐ {rating}/10
            </span>
          </div>
        </div>
      </div>

      <h3 className="text-lg font-bold text-slate-900 mb-3">
        Overview
      </h3>
      <p className="text-slate-700 leading-relaxed mb-6">
        {overview}
      </p>

      <div className="bg-slate-50 rounded-lg p-4">
        <h3 className="text-sm font-bold text-slate-700 uppercase mb-2 tracking-wider">
          Key Details
        </h3>
        <ul className="list-disc pl-6 space-y-1 text-slate-700 text-sm">
          <li>
            <span className="font-medium">Title:</span> {title}
          </li>
          <li>
            <span className="font-medium">Year:</span> {year}
          </li>
          <li>
            <span className="font-medium">Rating:</span> {rating}/10
          </li>
          <li>
            <span className="font-medium">Type:</span> {media_type}
          </li>
        </ul>
      </div>
    </div>
  );
};
