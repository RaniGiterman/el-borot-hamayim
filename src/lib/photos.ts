"use client";
import { createStore, del, get, set } from "idb-keyval";
import { uid } from "./store";

const store = typeof indexedDB !== "undefined" ? createStore("ebh-photos", "photos") : undefined;

/** Downscale to max 1600px JPEG so photos stay light on-device. */
export async function savePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("ניתן להעלות קבצי תמונה בלבד");
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale),
    h = Math.round(bmp.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("שמירת התמונה נכשלה"))), "image/jpeg", 0.86));
  const id = uid();
  await set(id, blob, store);
  return id;
}

export async function getPhoto(id: string): Promise<Blob | undefined> {
  return get(id, store);
}

export async function deletePhoto(id: string): Promise<void> {
  await del(id, store);
}
