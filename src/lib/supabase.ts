"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import type { Activity } from "./types";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(URL && KEY);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  if (!client) client = createBrowserClient(URL!, KEY!);
  return client;
}

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => setUser(data.user));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/**
 * Two-way sync of the journal. Local-first: the device copy is the working set,
 * the server keeps a durable copy per user (RLS-isolated). Conflicts resolve
 * by most recent updatedAt. Segment ids that are not in the server catalog
 * are skipped server-side (the FK would reject them) but kept locally.
 */
export async function syncActivities(local: Activity[]): Promise<Activity[]> {
  const sb = supabase();
  if (!sb) return local;
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return local;

  const { data: rows, error } = await sb
    .from("activities")
    .select("*, activity_segments(segment_id), gps_tracks(points)")
    .order("date");
  if (error) throw error;

  const remote: Activity[] = (rows ?? []).map((r) => ({
    id: r.id,
    createdAt: Date.parse(r.created_at),
    updatedAt: Date.parse(r.updated_at),
    date: r.date,
    title: r.title,
    segmentIds: (r.activity_segments ?? []).map((s: { segment_id: string }) => s.segment_id),
    durationMin: r.duration_min,
    distanceKm: r.distance_km == null ? null : Number(r.distance_km),
    notes: r.notes ?? "",
    rating: r.rating,
    companions: r.companions ?? "",
    photoIds: [],
    source: r.source,
    track: r.gps_tracks?.points ?? null,
  }));

  const merged = new Map<string, Activity>();
  for (const a of remote) merged.set(a.id, a);
  const toPush: Activity[] = [];
  for (const a of local) {
    const r = merged.get(a.id);
    if (!r || a.updatedAt > r.updatedAt) {
      merged.set(a.id, { ...a, photoIds: a.photoIds });
      toPush.push(a);
    } else {
      merged.set(a.id, { ...r, photoIds: a.photoIds }); // photos stay on device
    }
  }

  for (const a of toPush) {
    const { error: e1 } = await sb.from("activities").upsert({
      id: a.id,
      date: a.date,
      title: a.title,
      duration_min: a.durationMin,
      distance_km: a.distanceKm,
      notes: a.notes,
      rating: a.rating,
      companions: a.companions,
      source: a.source,
      updated_at: new Date(a.updatedAt).toISOString(),
    });
    if (e1) throw e1;
    await sb.from("activity_segments").delete().eq("activity_id", a.id);
    if (a.segmentIds.length) {
      const { data: known } = await sb.from("trail_segments").select("id").in("id", a.segmentIds);
      const ids = new Set((known ?? []).map((k) => k.id));
      const rowsSeg = a.segmentIds.filter((s) => ids.has(s)).map((segment_id) => ({ activity_id: a.id, segment_id }));
      if (rowsSeg.length) await sb.from("activity_segments").insert(rowsSeg);
    }
    if (a.track?.length) await sb.from("gps_tracks").upsert({ activity_id: a.id, points: a.track });
  }
  return [...merged.values()];
}

export async function deleteRemoteActivity(id: string) {
  const sb = supabase();
  if (!sb) return;
  const { data: u } = await sb.auth.getUser();
  if (u.user) await sb.from("activities").delete().eq("id", id);
}
