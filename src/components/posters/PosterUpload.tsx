import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, ImagePlus, UploadCloud, X } from 'lucide-react';
import { SupabaseImageStorage } from '../../services/SupabaseImageStorage';
import { generateWebpThumbnail } from '../../services/thumbnailGenerator';
import { useAuth } from '../../hooks/useAuth';
import type { PosterTheme } from '../../models/Poster';

const themes: { value: PosterTheme; label: string }[] = [
  { value: 'sports', label: 'Sports' },
  { value: 'cinema-entertainment', label: 'Cinema & Entertainment' },
  { value: 'world-events', label: 'World Events' },
  { value: 'technology', label: 'Technology' },
  { value: 'achievements', label: 'Achievements' },
  { value: 'culture-lifestyle', label: 'Culture & Lifestyle' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'other', label: 'Other' },
];

const imageStorage = new SupabaseImageStorage();
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface PosterUploadProps {
  onUploaded: () => void;
  onClose?: () => void;
  simulated?: boolean;
}

export default function PosterUpload({ onUploaded, onClose, simulated = false }: PosterUploadProps) {
  const { accessToken, profile } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [theme, setTheme] = useState<PosterTheme | ''>('');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const submittingRef = useRef(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    setMessage('');
    setSubmitted(false);
    setError(false);
    if (selected && (!allowedTypes.has(selected.type) || selected.size > 5 * 1024 * 1024)) {
      setError(true);
      setMessage('Choose a JPEG, PNG or WebP image up to 5 MB.');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (simulated || submittingRef.current || loading) return;
    submittingRef.current = true;
    const form = event.currentTarget;

    try {
      if (!accessToken || !profile) {
        setError(true);
        setMessage('Please sign in with your @kpriet.ac.in Google account.');
        return;
      }

      if (!profile.fullName.trim()) {
        setError(true);
        setMessage('Your Google profile must include a full name to upload.');
        return;
      }

      if (!file || !theme) {
        setError(true);
        setMessage('Choose your image and select a theme.');
        return;
      }

      if (!allowedTypes.has(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
        setError(true);
        setMessage('Choose a JPEG, PNG or WebP image up to 5 MB.');
        return;
      }

      try {
        const bitmap = await createImageBitmap(file);
        const validDimensions = bitmap.width === 1080 && bitmap.height === 1350;
        bitmap.close();
        if (!validDimensions) {
          setError(true);
          setMessage('Your poster must be exactly 1080 × 1350 pixels.');
          return;
        }
      } catch {
        setError(true);
        setMessage('That file could not be opened as an image.');
        return;
      }

      setLoading(true);
      setProgress(0);
      setMessage('');
      setSubmitted(false);
      setError(false);

      const thumbnail = await generateWebpThumbnail(file);
      await imageStorage.upload(
        file,
        theme,
        accessToken,
        file.name,
        thumbnail,
        setProgress,
      );
      setSubmitted(true);
      setFile(null);
      setTheme('');
      form.reset();
      onUploaded();
    } catch (err) {
      setError(true);
      setSubmitted(false);
      setMessage(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  }

  return (
    <section className="upload-card" aria-labelledby="upload-heading">
      <div className="upload-header">
        <div className="upload-heading-row">
          <span className="upload-icon"><ImagePlus size={20} aria-hidden="true" /></span>
          <div>
            <p className="eyebrow">2026 Rewind Wall</p>
            <h2 id="upload-heading">Add to Wall</h2>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="upload-close"
            onClick={onClose}
            aria-label="Close upload form"
            disabled={loading}
          >
            <X size={20} />
          </button>
        )}
      </div>

      {submitted ? (
        <div className="submission-confirmation" role="status">
          <CheckCircle2 size={28} className="submission-confirmation-icon" aria-hidden="true" />
          <h3>Poster submitted for approval!</h3>
          <p>
            Your poster has been successfully submitted and is awaiting admin approval. It will
            appear on the 2026 Rewind Wall once approved.
          </p>
          {onClose && (
            <button type="button" className="upload-submit" onClick={onClose}>
              Done
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="upload-intro">
            Share a 1080 × 1350 px memory poster. Uploads close at 10 PM IST on Dec 31.
          </p>
          {simulated && (
            <p className="simulation-notice" role="status">
              Development preview only · uploads are disabled
            </p>
          )}

          <form onSubmit={handleSubmit} className="upload-form">
            <label className="upload-dropzone" htmlFor="poster-image">
              <UploadCloud size={24} aria-hidden="true" />
              <span>{file ? file.name : 'Choose your poster'}</span>
              <small>JPEG, PNG or WebP · 1080 × 1350 px · Up to 5 MB</small>
              <input
                id="poster-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={loading || simulated}
                required
              />
            </label>

            <label className="field-label" htmlFor="poster-theme">Choose a theme</label>
            <select
              id="poster-theme"
              value={theme}
              onChange={(event) => setTheme(event.target.value as PosterTheme | '')}
              disabled={loading || simulated}
              required
            >
              <option value="">Select a theme</option>
              {themes.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            {loading && (
              <div className="upload-progress" role="status" aria-label={`Uploading ${progress}%`}>
                <div className="upload-progress-track">
                  <span style={{ width: `${progress}%` }} />
                </div>
                <span>{progress < 100 ? `Uploading · ${progress}%` : 'Submitting for approval…'}</span>
              </div>
            )}
            {message && (
              <p className={`form-message ${error ? 'is-error' : 'is-success'}`} role="status">
                {message}
              </p>
            )}

            <button className="upload-submit" type="submit" disabled={loading || simulated}>
              {simulated ? 'Upload disabled in preview' : loading ? 'Submitting…' : 'Submit for Approval'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
