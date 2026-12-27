import type { Work } from "./types";

/** What is typed or chosen in each submit box right now, by part id. Lives only in this browser tab. */
export const workDrafts = new Map<string, Work>();

/** True while this person is doing something themselves, so the app doesn't announce it back to them.
 *  When it ends, "proviso:changed" is sent, and only what happens after that counts as news. */
export const ownAction = { busy: false };
export function endOwnAction() {
  ownAction.busy = false;
  window.dispatchEvent(new Event("proviso:changed"));
}

const WITH = "proviso_with";
/** Whose number the new deal is for, between the "who" and "what" pages. */
export const dealWith = {
  get: () => sessionStorage.getItem(WITH) ?? "",
  set: (phone: string) => (phone ? sessionStorage.setItem(WITH, phone) : sessionStorage.removeItem(WITH)),
};

/** Lets the voice button use the camera on the page that is open. */
export const camera: { current: { isOpen: () => boolean; open: () => Promise<void>; take: () => Promise<void> } | null } = { current: null };
