'use client';

import React, { useState } from 'react';
import { Lock, Maximize2, X } from 'lucide-react';

interface SignedPhoto {
  path: string;
  url: string;
}

interface SignedPhotoGalleryProps {
  photos: SignedPhoto[];
  emptyText?: string;
}

export function SignedPhotoGallery({
  photos,
  emptyText = 'No photographs attached.',
}: SignedPhotoGalleryProps) {
  const [activePhoto, setActivePhoto] = useState<SignedPhoto | null>(null);

  if (!photos || photos.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-civic-border-strong bg-slate-50/70 p-4 text-xs text-civic-subtle">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, idx) => (
          <button
            key={photo.path}
            type="button"
            onClick={() => setActivePhoto(photo)}
            className="group relative aspect-video overflow-hidden rounded-lg border border-civic-border bg-slate-100 text-left focus:outline-none focus:ring-2 focus:ring-civic-cyan"
          >
            {/* Using native img for short-lived Supabase signed URLs */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.url}
              alt={`Attachment ${idx + 1}`}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
              <Maximize2 className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
              <Lock className="h-2.5 w-2.5" />
              Private
            </span>
          </button>
        ))}
      </div>

      {activePhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setActivePhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-xl bg-white p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActivePhoto(null)}
              aria-label="Close image preview"
              className="absolute right-4 top-4 rounded-full bg-black/70 p-2 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePhoto.url}
              alt="Full size private attachment"
              className="max-h-[82vh] w-full rounded-lg object-contain bg-slate-950"
            />
          </div>
        </div>
      )}
    </>
  );
}
