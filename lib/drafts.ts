import type { Work } from "./types";

/** What is typed or chosen in each submit box right now, by part id. Lives only in this browser tab. */
export const workDrafts = new Map<string, Work>();

/** When this person last did something themselves, so the app doesn't announce it back to them. */
export const lastAction = { at: 0 };

const WITH = "proviso_with";
/** Whose number the new deal is for, between the "who" and "what" pages. */
export const dealWith = {
  get: () => sessionStorage.getItem(WITH) ?? "",
  set: (phone: string) => (phone ? sessionStorage.setItem(WITH, phone) : sessionStorage.removeItem(WITH)),
};

/** Lets the voice button use the camera on the page that is open. */
export const camera: { current: { isOpen: () => boolean; open: () => Promise<void>; take: () => Promise<void> } | null } = { current: null };
