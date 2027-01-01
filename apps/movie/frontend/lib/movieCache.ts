import { MovieOption } from "@movie/frontend/lib/types/movie";

export const searchCache: Record<
  string,
  MovieOption[]
> = {};

export const detailsCache: Record<
  string,
  any
> = {};