"use client";

import { useEffect, useRef, useState } from "react";
import { isShareCancellation } from "@/lib/domain/invoice-share";

type ShareInvoiceButtonProps = {
  whatsAppHref: string;
  linkText: string;
  ariaLabel: string;
  shareText: string;
  shareAriaLabel: string;
  pdfUrl: string;
  fileName: string;
  title: string;
  message: string;
  className: string;
};

type ShareMode = { kind: "link" } | { kind: "share"; file: File };

const PDF_MIME_TYPE = "application/pdf";

function canShareFiles(files: File[]): boolean {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
    return false;
  }
  return navigator.canShare({ files });
}

export function ShareInvoiceButton({
  whatsAppHref,
  linkText,
  ariaLabel,
  shareText,
  shareAriaLabel,
  pdfUrl,
  fileName,
  title,
  message,
  className,
}: ShareInvoiceButtonProps) {
  const [mode, setMode] = useState<ShareMode>({ kind: "link" });
  const [isSharing, setIsSharing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (notice) linkRef.current?.focus();
  }, [notice]);

  useEffect(() => {
    if (!canShareFiles([new File([], fileName, { type: PDF_MIME_TYPE })])) return;

    const controller = new AbortController();

    async function preparePdf() {
      try {
        const response = await fetch(pdfUrl, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const blob = await response.blob();
        const file = new File([blob], fileName, { type: PDF_MIME_TYPE });
        if (controller.signal.aborted || !canShareFiles([file])) return;
        setMode({ kind: "share", file });
      } catch {}
    }

    void preparePdf();
    return () => controller.abort();
  }, [pdfUrl, fileName]);

  async function handleShare(file: File) {
    setIsSharing(true);
    setNotice(null);
    try {
      await navigator.share({ files: [file], text: message, title });
    } catch (error) {
      if (!isShareCancellation(error)) {
        setMode({ kind: "link" });
        setNotice(
          "No se ha podido compartir el PDF. Pulsa de nuevo el botón para enviar el mensaje por WhatsApp sin el archivo adjunto.",
        );
      }
    } finally {
      setIsSharing(false);
    }
  }

  return (
    <>
      {mode.kind === "share" ? (
        <button
          type="button"
          onClick={() => void handleShare(mode.file)}
          disabled={isSharing}
          aria-label={shareAriaLabel}
          className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {shareText}
        </button>
      ) : (
        <a
          ref={linkRef}
          href={whatsAppHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={ariaLabel}
          className={className}
        >
          {linkText}
        </a>
      )}
      {notice && (
        <p
          role="alert"
          className="basis-full rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        >
          {notice}
        </p>
      )}
    </>
  );
}
