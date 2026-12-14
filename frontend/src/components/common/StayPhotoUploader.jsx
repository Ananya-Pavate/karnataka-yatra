// ==============================================================================
// Multi-Photo Uploader for Stay Owners & Admins
// Supports JPG, PNG, WebP (max 5 MB each, up to 10 photos per stay).
// Requires "I own the rights to these photos" confirmation before upload.
// ==============================================================================
import { useState } from 'react';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../api/client';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 10;

export default function StayPhotoUploader({ resortId, resortName, onUploaded }) {
  const [files, setFiles] = useState([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleFileSelect = (e) => {
    setErr('');
    setMsg('');
    const picked = Array.from(e.target.files || []);
    if (picked.length > MAX_FILES) {
      setErr(`You can select up to ${MAX_FILES} photos at a time.`);
      return;
    }
    for (const f of picked) {
      if (!ALLOWED_TYPES.includes(f.type)) {
        setErr(`Unsupported file type "${f.name}". Use JPG, PNG, or WebP only.`);
        return;
      }
      if (f.size > MAX_SIZE_BYTES) {
        setErr(`"${f.name}" exceeds 5 MB. Please choose a smaller image.`);
        return;
      }
    }
    setFiles(picked);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (files.length === 0) {
      setErr('Please choose at least one JPG, PNG, or WebP photo.');
      return;
    }
    if (!rightsConfirmed) {
      setErr('Please check "I own the rights to these photos" to proceed.');
      return;
    }

    const formData = new FormData();
    formData.append('rightsConfirmed', 'true');
    files.forEach((f) => formData.append('photos', f));

    setBusy(true);
    try {
      const { data } = await api.post(`/resorts/${resortId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMsg(data.message || `Uploaded ${files.length} photo(s) for ${resortName}.`);
      setFiles([]);
      setRightsConfirmed(false);
      if (onUploaded) onUploaded(data.resort);
    } catch (error) {
      setErr(error.response?.data?.message || 'Photo upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleUpload} className="mt-2 rounded-xl border border-hampi-200 bg-hampi-50/70 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-hampi-900 flex items-center gap-1.5">
          <Upload className="h-3.5 w-3.5 text-ghats-700" />
          Upload Property Photos (JPG/PNG/WebP, max 5 MB, up to 10)
        </span>
      </div>
      <input
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="block w-full text-xs text-hampi-700 file:mr-2 file:rounded-lg file:border-0 file:bg-hampi-900 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-mysore-400"
      />
      <label className="flex items-center gap-2 cursor-pointer text-[11px] font-medium text-hampi-800">
        <input
          type="checkbox"
          checked={rightsConfirmed}
          onChange={(e) => setRightsConfirmed(e.target.checked)}
          className="h-3.5 w-3.5 rounded accent-hampi-900"
        />
        I own the rights to these photos
      </label>
      <button
        type="submit"
        disabled={busy || files.length === 0 || !rightsConfirmed}
        className="rounded-lg bg-ghats-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-ghats-800 disabled:opacity-45"
      >
        {busy ? 'Uploading...' : `Upload ${files.length || ''} Photo${files.length === 1 ? '' : 's'}`}
      </button>
      {msg && (
        <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {msg}
        </p>
      )}
      {err && (
        <p className="flex items-center gap-1 text-[11px] font-semibold text-red-700" role="alert">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {err}
        </p>
      )}
    </form>
  );
}
