"use client";
import { useSyncExternalStore } from "react";
import type { Activity, AppState } from "./types";

const KEY = "ebh:state:v1";

export const initialState: AppState = { version: 1, onboarded: false, profileName: "", activities: [] };

let state: AppState = initialState;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = migrate(JSON.parse(raw));
  } catch {
    /* corrupted storage: start clean rather than crash */
  }
}

export function migrate(raw: unknown): AppState {
  const r = (raw ?? {}) as Partial<AppState>;
  return {
    version: 1,
    onboarded: !!r.onboarded,
    profileName: typeof r.profileName === "string" ? r.profileName : "",
    activities: Array.isArray(r.activities) ? r.activities.filter(validActivity) : [],
  };
}

export function validActivity(a: unknown): a is Activity {
  const x = a as Activity;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    Array.isArray(x.segmentIds)
  );
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* quota — photos live in IndexedDB, so this is rare */
  }
}

function set(next: AppState) {
  state = next;
  persist();
  listeners.forEach((l) => l());
}

export function getState(): AppState {
  load();
  return state;
}

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY && e.newValue) {
      state = migrate(JSON.parse(e.newValue));
      listeners.forEach((x) => x());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, () => initialState);
}

/** True once the client store has been read (avoids onboarding flash). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ---------- actions ----------
export const actions = {
  completeOnboarding(name?: string) {
    set({ ...getState(), onboarded: true, profileName: name?.trim() || getState().profileName });
  },
  resetOnboarding() {
    set({ ...getState(), onboarded: false });
  },
  setName(profileName: string) {
    set({ ...getState(), profileName: profileName.slice(0, 60) });
  },
  addActivity(a: Omit<Activity, "id" | "createdAt" | "updatedAt">): Activity {
    const now = Date.now();
    const act: Activity = { ...a, segmentIds: [...new Set(a.segmentIds)], id: uid(), createdAt: now, updatedAt: now };
    set({ ...getState(), activities: [...getState().activities, act] });
    return act;
  },
  updateActivity(id: string, patch: Partial<Activity>) {
    set({
      ...getState(),
      activities: getState().activities.map((a) =>
        a.id === id
          ? { ...a, ...patch, segmentIds: [...new Set(patch.segmentIds ?? a.segmentIds)], id, updatedAt: Date.now() }
          : a,
      ),
    });
  },
  deleteActivity(id: string) {
    set({ ...getState(), activities: getState().activities.filter((a) => a.id !== id) });
  },
  replaceActivities(activities: Activity[]) {
    set({ ...getState(), activities: activities.filter(validActivity) });
  },
  importAll(raw: unknown) {
    const next = migrate(raw);
    set({ ...next, onboarded: true });
  },
};
