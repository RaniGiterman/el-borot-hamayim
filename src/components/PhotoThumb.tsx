"use client";
import { useEffect, useState } from "react";
import { getPhoto } from "@/lib/photos";

export function usePhotoUrl(id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let u: string | null = null;
    let alive = true;
    getPhoto(id).then((b) => {
      if (!alive || !b) return;
      u = URL.createObjectURL(b);
      setUrl(u);
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}

export default function PhotoThumb({ id, className = "" }: { id: string; className?: string }) {
  const url = usePhotoUrl(id);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className={className} /> : <div className={`${className} bg-sand`} aria-hidden="true" />;
}
