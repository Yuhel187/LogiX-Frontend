"use client";

import { useState } from "react";
import { Camera, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { PodPhotoView } from "../schemas/pod.schema";
import { formatPodFileSize } from "../utils/pod-upload";

interface PodPhotoViewerProps {
  photo: PodPhotoView;
  label?: string;
  compact?: boolean;
}

export function PodPhotoViewer({
  photo,
  label,
  compact = false,
}: PodPhotoViewerProps) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 px-2 text-xs"
          onClick={() => setOpen(true)}
        >
          <Camera className="size-3.5" aria-hidden="true" />
          <span>{t("transport.pod.viewPhoto")}</span>
        </Button>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-2.5">
          <div className="flex min-w-0 items-center gap-3">
            {/* Signed Cloudinary URLs are short-lived, so render directly via img */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.url}
              alt={t("transport.pod.photoAlt")}
              loading="lazy"
              className="size-12 shrink-0 cursor-pointer rounded-md border object-cover"
              onClick={() => setOpen(true)}
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground">
                {t("transport.pod.attachedTitle")}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {photo.capturedAt
                  ? formatDateTime(photo.capturedAt, locale)
                  : photo.format.toUpperCase()}
                {photo.bytes ? ` · ${formatPodFileSize(photo.bytes)}` : ""}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5 text-xs"
            onClick={() => setOpen(true)}
          >
            <Camera className="size-3.5" aria-hidden="true" />
            <span>{t("transport.pod.viewPhoto")}</span>
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-6 pt-5 pb-4">
            <DialogTitle className="flex items-center gap-2">
              <Camera className="size-4 text-primary" aria-hidden="true" />
              <span>{t("transport.pod.dialogTitle")}</span>
            </DialogTitle>
            <DialogDescription>
              {[
                label,
                photo.capturedAt ? formatDateTime(photo.capturedAt, locale) : null,
                photo.bytes ? formatPodFileSize(photo.bytes) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto bg-muted/20 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.url}
              alt={t("transport.pod.photoAlt")}
              className="mx-auto max-h-[65vh] w-auto rounded-lg border object-contain"
            />
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-3">
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a href={photo.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span>{t("transport.pod.openOriginal")}</span>
              </a>
            </Button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              {t("transport.pod.close")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
