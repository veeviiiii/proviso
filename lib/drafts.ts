import type { Work } from "./types";

/** What is typed or chosen in each submit box right now, by part id. Lives only in this browser tab. */
export const workDrafts = new Map<string, Work>();
