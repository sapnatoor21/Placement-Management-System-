import React, { useEffect, useState } from 'react';
import {
  CloudUpload,
  Download,
  Eye,
  History,
  Link2,
  Lock,
  Trash2,
  Copy,
  Check,
  Replace,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|png|jpe?g|webp|gif)$/i;

export default function PrivateCloudPage() {
  const { showToast } = useAuth();
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [folder, setFolder] = useState('My Files');
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [replacingId, setReplacingId] = useState('');
  const [versions, setVersions] = useState({});
  const [previewItem, setPreviewItem] = useState(null);

  // Inline share/delete states (no window.prompt / window.confirm)
  const [shareOpenId, setShareOpenId] = useState('');
  const [sharePerm, setSharePerm] = useState('view');
  const [shareLinks, setShareLinks] = useState({});
  const [copiedId, setCopiedId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');

  const loadFiles = async () => {
    try {
      const result = await api.files.list();
      setFiles(Array.isArray(result) ? result : []);
    } catch (error) {
      showToast(error.message || 'Unable to load your files.', 'error');
    }
  };

  useEffect(() => {
    loadFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const validateFile = (file) => {
    if (!file) return 'Choose a file to upload.';
    if (file.size > MAX_BYTES) return 'File exceeds the 25 MB maximum size limit.';
    if (!ALLOWED_EXT_RE.test(file.name || '')) {
      return 'Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, PNG, JPG, WEBP, GIF.';
    }
    return '';
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    const validationError = validateFile(selectedFile);
    if (validationError) {
      showToast(validationError, 'error');
      return;
    }

    setBusy(true);
    setUploadPct(0);
    try {
      await api.files.uploadWithProgress(selectedFile, folder.trim() || 'My Files', (pct) => {
        setUploadPct(pct);
      });
      setSelectedFile(null);
      setUploadPct(100);
      event.currentTarget.reset();
      await loadFiles();
      showToast('File uploaded securely to Cloudinary.', 'success');
    } catch (error) {
      showToast(error.message || 'File upload failed.', 'error');
    } finally {
      setBusy(false);
      setTimeout(() => setUploadPct(0), 700);
    }
  };

  const handlePreview = (fileItem) => {
    const lower = String(fileItem.name || '').toLowerCase();
    const ext = lower.includes('.') ? lower.split('.').pop() : 'pdf';
    setPreviewItem({
      url: api.files.previewUrl(fileItem._id),
      title: fileItem.name,
      filename: fileItem.name,
      fileType: ext,
    });
  };

  const handleDownload = async (fileId) => {
    try {
      const result = await api.files.download(fileId);
      if (!result?.url) throw new Error('A secure download link was not returned.');
      const a = document.createElement('a');
      a.href = result.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (error) {
      showToast(error.message || 'Unable to download this file.', 'error');
    }
  };

  const handleCreateShare = async (fileId) => {
    try {
      const result = await api.files.share(fileId, sharePerm);
      if (!result?.shareUrl) throw new Error('A share link was not returned.');
      setShareLinks((prev) => ({ ...prev, [fileId]: result.shareUrl }));
      try {
        await navigator.clipboard.writeText(result.shareUrl);
        setCopiedId(fileId);
        setTimeout(() => setCopiedId(''), 1800);
        showToast('Secure share link created and copied.', 'success');
      } catch {
        showToast('Secure share link created below.', 'success');
      }
    } catch (error) {
      showToast(error.message || 'Unable to create a share link.', 'error');
    }
  };

  const handleCopyShare = async (fileId, url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(fileId);
      setTimeout(() => setCopiedId(''), 1800);
      showToast('Share link copied.', 'success');
    } catch {
      showToast('Copy failed. Select and copy the URL manually.', 'error');
    }
  };

  const handleRevoke = async (fileId) => {
    try {
      await api.files.revoke(fileId);
      setShareLinks((prev) => {
        const next = { ...prev };
        delete next[fileId];
        return next;
      });
      setShareOpenId('');
      showToast('File share link revoked.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to revoke the share link.', 'error');
    }
  };

  const handleToggleVersions = async (fileId) => {
    if (versions[fileId]) {
      setVersions((current) => ({ ...current, [fileId]: null }));
      return;
    }

    try {
      const versionList = await api.files.versions(fileId);
      setVersions((current) => ({ ...current, [fileId]: versionList }));
    } catch (error) {
      showToast(error.message || 'Unable to load file versions.', 'error');
    }
  };

  const handleRestoreVersion = async (fileId, versionNumber) => {
    try {
      await api.files.restoreVersion(fileId, versionNumber);
      setVersions((current) => ({ ...current, [fileId]: null }));
      await loadFiles();
      showToast('Selected version restored as a new version.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to restore this version.', 'error');
    }
  };

  const handleAddVersion = async (fileId, event) => {
    const nextFile = event.target.files?.[0];
    if (!nextFile) return;
    const validationError = validateFile(nextFile);
    if (validationError) {
      showToast(validationError, 'error');
      event.target.value = '';
      return;
    }

    setReplacingId(fileId);
    try {
      await api.files.addVersion(fileId, nextFile);
      setVersions((current) => ({ ...current, [fileId]: null }));
      await loadFiles();
      showToast('Document replaced and new version saved in Cloudinary.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to replace document.', 'error');
    } finally {
      setReplacingId('');
      event.target.value = '';
    }
  };

  const handleDelete = async (fileId) => {
    try {
      await api.files.remove(fileId);
      setConfirmDeleteId('');
      await loadFiles();
      showToast('File deleted from MongoDB and Cloudinary.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to delete this file.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DCE8F7] bg-white p-5">
        <h3 className="font-bold text-[#16345C]">Personal Private Cloud</h3>
        <p className="mt-1 text-sm text-slate-500">
          Store resumes, academic documents, and certificates privately on Cloudinary. Files are scoped to your account and delivered through authorized previews and short-lived signed links.
        </p>

        <form onSubmit={handleUpload} className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <input
            required
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp,.gif"
            onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
            className="rounded-xl border border-[#DCE8F7] p-3 text-sm"
          />
          <input
            value={folder}
            onChange={(event) => setFolder(event.target.value)}
            placeholder="Folder (e.g. Certificates)"
            className="rounded-xl border border-[#DCE8F7] p-3 text-sm"
          />
          <button
            type="submit"
            disabled={!selectedFile || busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#102B50] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            <CloudUpload size={16} />
            {busy ? `Uploading ${uploadPct}%…` : 'Upload file'}
          </button>
        </form>

        {(busy || uploadPct > 0) && (
          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#3154B8] transition-all duration-150"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {uploadPct < 100 ? `Uploading to Cloudinary (${uploadPct}%)…` : 'Finalizing record in MongoDB…'}
            </p>
          </div>
        )}

        <p className="mt-2 text-xs text-slate-400">
          Maximum file size: 25 MB. Allowed: PDF (header-verified), DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, PNG/JPG/WEBP/GIF.
        </p>
      </section>

      <section className="space-y-3">
        {files.length > 0 ? (
          files.map((fileItem) => (
            <article key={fileItem._id} className="rounded-2xl border border-[#DCE8F7] bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-all font-semibold text-[#16345C]">{fileItem.name}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {fileItem.folder} · {(Number(fileItem.bytes || 0) / 1024 / 1024).toFixed(2)} MB · {fileItem.versions?.length || 1} version(s)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePreview(fileItem)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F7] bg-[#F4F7FF] px-3 py-2 text-xs font-semibold text-[#3154B8] hover:bg-[#E7EEFF]"
                    title="Preview document"
                  >
                    <Eye size={14} /> Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(fileItem._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs text-[#16345C] hover:bg-slate-50"
                    title="Download"
                  >
                    <Download size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareOpenId((curr) => (curr === fileItem._id ? '' : fileItem._id))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs text-[#16345C] hover:bg-slate-50"
                    title="Share link"
                  >
                    <Link2 size={14} />
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs text-[#16345C] hover:bg-slate-50">
                    <Replace size={13} />
                    {replacingId === fileItem._id ? 'Replacing…' : 'Replace'}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp,.gif"
                      disabled={replacingId === fileItem._id}
                      className="hidden"
                      onChange={(event) => handleAddVersion(fileItem._id, event)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => handleToggleVersions(fileItem._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs text-[#16345C] hover:bg-slate-50"
                    title="Version history"
                  >
                    <History size={14} />
                  </button>
                  {confirmDeleteId === fileItem._id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(fileItem._id)}
                        className="rounded-lg bg-rose-600 px-2.5 py-2 text-[11px] font-bold text-white"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId('')}
                        className="rounded-lg border px-2 py-2 text-[11px] text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(fileItem._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs text-rose-600 hover:bg-rose-50"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {shareOpenId === fileItem._id && (
                <div className="mt-3 space-y-2 rounded-xl border border-[#DCE8F7] bg-[#F8FAFF] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="font-semibold text-[#16345C]">
                        Permission:
                        <select
                          value={sharePerm}
                          onChange={(e) => setSharePerm(e.target.value)}
                          className="ml-2 rounded-lg border border-[#DCE8F7] bg-white px-2 py-1 text-xs"
                        >
                          <option value="view">View</option>
                          <option value="download">Download</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCreateShare(fileItem._id)}
                        className="rounded-lg bg-[#3154B8] px-3 py-1.5 font-semibold text-white"
                      >
                        Create Link
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevoke(fileItem._id)}
                        className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700"
                      >
                        Revoke
                      </button>
                    </div>
                    <button type="button" onClick={() => setShareOpenId('')} className="text-slate-500 hover:text-slate-800">
                      <X size={14} />
                    </button>
                  </div>
                  {shareLinks[fileItem._id] && (
                    <div className="flex items-center gap-2 rounded-lg border bg-white p-2">
                      <input
                        readOnly
                        value={shareLinks[fileItem._id]}
                        className="min-w-0 flex-1 bg-transparent font-mono text-[11px] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyShare(fileItem._id, shareLinks[fileItem._id])}
                        className="inline-flex items-center gap-1 rounded bg-[#102B50] px-2 py-1 text-[10px] font-semibold text-white"
                      >
                        {copiedId === fileItem._id ? <Check size={11} /> : <Copy size={11} />}
                        {copiedId === fileItem._id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {Array.isArray(versions[fileItem._id]) && (
                <div className="mt-3 space-y-2 border-t pt-3">
                  {versions[fileItem._id].length ? (
                    versions[fileItem._id].map((versionItem) => (
                      <div key={versionItem._id || versionItem.version} className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-slate-500">
                          Version {versionItem.version} · {new Date(versionItem.createdAt).toLocaleString()} · {(Number(versionItem.bytes || 0) / 1024).toFixed(0)} KB
                        </p>
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(fileItem._id, versionItem.version)}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Restore
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-500">No version history is available.</p>
                  )}
                </div>
              )}
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-slate-500">
            <Lock className="mx-auto mb-2" />
            No files uploaded yet.
          </div>
        )}
      </section>

      <PdfViewerModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        url={previewItem?.url || ''}
        title={previewItem?.title || 'Document Preview'}
        filename={previewItem?.filename || 'document.pdf'}
        fileType={previewItem?.fileType || 'pdf'}
      />
    </div>
  );
}
