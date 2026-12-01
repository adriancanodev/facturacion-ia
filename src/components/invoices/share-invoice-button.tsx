"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  isPdfContentType,
  isShareCancellation,
  resolveShareButtonMode,
  type ShareCapability,
} from "@/lib/domain/invoice-share";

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

type PdfState = { status: "loading" } | { status: "ready"; file: File } | { status: "failed" };

const PDF_MIME_TYPE = "application/pdf";

function canShareFiles(files: File[]): boolean {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
    return false;
  }
  return navigator.canShare({ files });
}

function subscribeToCapability(): () => void {
  return () => {};
}

function getCapabilitySnapshot(): ShareCapability {
  return canShareFiles([new File([], "factura.pdf", { type: PDF_MIME_TYPE })]);
}

function getServerCapabilitySnapshot(): ShareCapability {
  return null;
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
  const capability = useSyncExternalStore(
    subscribeToCapability,
    getCapabilitySnapshot,
    getServerCapabilitySnapshot,
  );
  const [pdf, setPdf] = useState<PdfState>({ status: "loading" });
  const [isSharing, setIsSharing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const mode = resolveShareButtonMode(capability, pdf.status);

  useEffect(() => {
    if (notice) linkRef.current?.focus();
  }, [notice]);

  useEffect(() => {
    if (capability !== true) return;

    const controller = new AbortController();

    async function preparePdf() {
      try {
        const response = await fetch(pdfUrl, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok || !isPdfContentType(response.headers.get("content-type"))) {
          throw new Error("La respuesta no es un PDF.");
        }
        const blob = await response.blob();
        const file = new File([blob], fileName, { type: PDF_MIME_TYPE });
        if (controller.signal.aborted) return;
        setPdf(canShareFiles([file]) ? { status: "ready", file } : { status: "failed" });
      } catch {
        if (!controller.signal.aborted) setPdf({ status: "failed" });
      }
    }

    void preparePdf();
    return () => controller.abort();
  }, [capability, pdfUrl, fileName]);

  async function handleShare(file: File) {
    setIsSharing(true);
    setNotice(null);
    try {
      await navigator.share({ files: [file], text: message, title });
    } catch (error) {
      if (!isShareCancellation(error)) {
        setPdf({ status: "failed" });
        setNotice(
          "No se ha podido compartir el PDF. Pulsa de nuevo el botón para enviar el mensaje por WhatsApp sin el archivo adjunto.",
        );
      }
    } finally {
      setIsSharing(false);
    }
  }

  const whatsAppLink = (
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
  );

  if (mode === "pending") {
    return (
      <>
        <span aria-hidden="true" className={`${className} invisible`}>
          {linkText}
        </span>
        <noscript>{whatsAppLink}</noscript>
      </>
    );
  }

  const shareFile = pdf.status === "ready" ? pdf.file : null;

  return (
    <>
      {mode === "link" ? (
        whatsAppLink
      ) : (
        <button
          type="button"
          onClick={() => {
            if (shareFile) void handleShare(shareFile);
          }}
          disabled={mode === "share-preparing" || isSharing}
          aria-busy={mode === "share-preparing"}
          aria-label={shareAriaLabel}
          className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
        >
          {shareText}
        </button>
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
