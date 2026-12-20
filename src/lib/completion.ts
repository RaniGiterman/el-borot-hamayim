"use client";
import { actions, getState, today } from "./store";

export type ToggleResult = { kind: "added"; activityId: string } | { kind: "removed" } | { kind: "in-activity"; activityId: string };

/**
 * Marks a single segment as completed by logging a minimal "quick" journal entry,
 * or reverses it. Completions that belong to a full journal entry are never
 * silently removed — the caller is pointed at that entry instead.
 */
export function toggleSegment(segmentId: string): ToggleResult {
  const acts = getState().activities.filter((a) => a.segmentIds.includes(segmentId));
  if (!acts.length) {
    const a = actions.addActivity({
      date: today(),
      title: null,
      segmentIds: [segmentId],
      durationMin: null,
      distanceKm: null,
      notes: "",
      rating: null,
      companions: "",
      photoIds: [],
      source: "quick",
      track: null,
    });
    return { kind: "added", activityId: a.id };
  }
  const full = acts.find((a) => a.source !== "quick" || a.segmentIds.length > 1);
  if (full) return { kind: "in-activity", activityId: full.id };
  acts.forEach((a) => actions.deleteActivity(a.id));
  return { kind: "removed" };
}

/** Logs several segments as one hike (one journal entry). */
export function markTogether(segmentIds: string[]): string {
  const a = actions.addActivity({
    date: today(),
    title: null,
    segmentIds,
    durationMin: null,
    distanceKm: null,
    notes: "",
    rating: null,
    companions: "",
    photoIds: [],
    source: "manual",
    track: null,
  });
  return a.id;
}
