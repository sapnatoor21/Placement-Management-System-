import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  LoaderCircle,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
} from 'lucide-react';

const TOKEN_KEY = 'kmv_placement_auth_token';

/**
 * Reusable in-app PDF & document preview modal.
 * Fetches protected API resources with the user's Bearer token, checks MIME/signature,
 * handles corrupted/password-protected/non-PDF files honestly, and supports zoom/download/open.
 */
export const PdfViewerModal = ({
  open,
  onClose,
  url,
  title = 'Document Preview',
  filename = 'document.pdf',
  fileType = 'pdf',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState('');
  const [detectedType, setDetectedType] = useState(fileType);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    if (!open || !url) return undefined;
    let cancelled = false;
    let activeObjUrl = '';

    async function loadFile() {
      setLoading(true);
      setError('');
      setZoom(100);
      setBlobUrl('');
      try {
        const token = localStorage.getItem(TOKEN_KEY);
        const isSameOriginOrApi = url.startsWith('/') || url.startsWith(window.location.origin);
        const headers = isSameOriginOrApi && token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(url, { headers });
        if (!response.ok) {
          let message = `Unable to load document (HTTP ${response.status}).`;
          try {
            const errJson = await response.json();
            if (errJson?.message) message = errJson.message;
          } catch {}
          throw new Error(message);
        }

        const contentType = String(response.headers.get('content-type') || '').toLowerCase();
        const buffer = await response.arrayBuffer();
        if (!buffer || buffer.byteLength === 0) {
          throw new Error('This document file is empty or could not be read.');
        }

        const lowerName = String(filename || '').toLowerCase();
        const isPdf =
          contentType.includes('application/pdf') ||
          lowerName.endsWith('.pdf') ||
          fileType === 'pdf';
        const isImage =
          contentType.startsWith('image/') ||
          /\.(png|jpe?g|gif|webp)$/i.test(lowerName);

        if (isPdf) {
          const headerBytes = new Uint8Array(buffer.slice(0, 5));
          const headerStr = String.fromCharCode(...headerBytes);
          if (headerStr !== '%PDF-') {
            throw new Error(
              'The file does not appear to be a valid PDF document (it may be corrupted or an unsupported format). You can still try downloading the original file.'
            );
          }
          setDetectedType('pdf');
        } else if (isImage) {
          setDetectedType('image');
        } else {
          setDetectedType('other');
        }

        const mime = isPdf
          ? 'application/pdf'
          : isImage
            ? contentType || 'image/png'
            : contentType || 'application/octet-stream';
        const blob = new Blob([buffer], { type: mime });
        activeObjUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setBlobUrl(activeObjUrl);
        } else {
          URL.revokeObjectURL(activeObjUrl);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || 'Unable to preview this document.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFile();

    return () => {
      cancelled = true;
      if (activeObjUrl) URL.revokeObjectURL(activeObjUrl);
    };
  }, [open, url, filename, fileType]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = async () => {
    try {
      if (blobUrl) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename || 'document.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      const token = localStorage.getItem(TOKEN_KEY);
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) return;
      const blob = await response.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename || 'document.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
    } catch {}
  };

  const handleOpenNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#10143f]/70 p-2 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] bg-[#F8FAFF] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <FileText size={18} className="shrink-0 text-[#3154B8]" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-extrabold text-[#20245B]">{title}</h3>
              <p className="truncate text-[11px] text-[#66739A]">{filename}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {blobUrl && detectedType === 'pdf' && (
              <div className="mr-1 hidden items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-1 py-0.5 sm:flex">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 15))}
                  className="rounded p-1 text-[#20245B] hover:bg-[#EEF0FF]"
                  title="Zoom out"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="min-w-[42px] text-center text-[11px] font-bold tabular-nums text-[#20245B]">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(200, z + 15))}
                  className="rounded p-1 text-[#20245B] hover:bg-[#EEF0FF]"
                  title="Zoom in"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="rounded p-1 text-[#66739A] hover:bg-[#EEF0FF]"
                  title="Reset zoom"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}

            {blobUrl && (
              <button
                type="button"
                onClick={handleOpenNewTab}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF] whitespace-nowrap shrink-0"
              >
                <ExternalLink size={13} /> Open
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 rounded-lg bg-[#3154B8] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#264498] whitespace-nowrap shrink-0"
            >
              <Download size={13} /> Download
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg border border-[#DCE3F5] bg-white p-1.5 text-[#66739A] hover:bg-slate-100 hover:text-[#20245B]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-auto bg-[#EDF0F7] p-2 sm:p-4">
          {loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-xs font-semibold text-[#66739A]">
              <LoaderCircle size={26} className="animate-spin text-[#3154B8]" />
              <span>Loading secure document preview…</span>
            </div>
          )}

          {!loading && error && (
            <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-xs text-rose-900">
              <AlertCircle size={28} className="mx-auto text-rose-600" />
              <p className="mt-2 text-sm font-bold">Preview Unavailable</p>
              <p className="mt-1 leading-relaxed">{error}</p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
                >
                  <Download size={13} /> Download Original File
                </button>
              </div>
            </div>
          )}

          {!loading && !error && blobUrl && detectedType === 'pdf' && (
            <div className="flex h-full w-full justify-center overflow-auto">
              <iframe
                title={title}
                src={`${blobUrl}#zoom=${zoom}&toolbar=1`}
                style={{ width: `${Math.max(100, zoom)}%` }}
                className="h-full min-h-[540px] rounded-xl border border-[#DCE3F5] bg-white shadow-sm"
              />
            </div>
          )}

          {!loading && !error && blobUrl && detectedType === 'image' && (
            <div className="flex h-full items-center justify-center">
              <img
                src={blobUrl}
                alt={title}
                className="max-h-full max-w-full rounded-xl border border-[#DCE3F5] bg-white object-contain shadow-sm"
              />
            </div>
          )}

          {!loading && !error && blobUrl && detectedType === 'other' && (
            <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-[#DCE3F5] bg-white p-6 text-center">
              <FileText size={32} className="mx-auto text-[#3154B8]" />
              <h4 className="mt-2 text-sm font-bold text-[#20245B]">Inline preview is not supported for .{fileType} files</h4>
              <p className="mt-1 text-xs text-[#66739A]">
                Download the file to open it in Microsoft Word, LibreOffice, or a compatible viewer.
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
              >
                <Download size={13} /> Download {filename}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
