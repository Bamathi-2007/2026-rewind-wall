import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isAdminEmail } from '../../services/authValidation';
import {
  fetchAdminSubmissions,
  filterSubmissions,
  formatIstTimestamp,
  moderateSubmission,
  retryAdminEmail,
  type AdminSubmission,
  type ApprovalStatus,
} from '../../services/adminModeration';

interface AdminReviewModalProps {
  onClose: () => void;
  onWallUpdated: () => void;
}

const FILTERS: { value: ApprovalStatus | 'all'; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'all', label: 'All' },
];

export default function AdminReviewModal({ onClose, onWallUpdated }: AdminReviewModalProps) {
  const { accessToken, profile } = useAuth();
  const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
  const [filter, setFilter] = useState<ApprovalStatus | 'all'>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AdminSubmission | null>(null);

  const isAuthorizedAdmin = Boolean(profile && accessToken && isAdminEmail(profile.email));

  const load = useCallback(async () => {
    if (!accessToken || !isAuthorizedAdmin) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminSubmissions(accessToken);
      setSubmissions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load submissions.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, isAuthorizedAdmin]);

  useEffect(() => {
    if (!accessToken || !isAuthorizedAdmin) return;
    let active = true;
    fetchAdminSubmissions(accessToken)
      .then((data) => {
        if (active) {
          setSubmissions(data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load submissions.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, isAuthorizedAdmin]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (previewItem) {
        setPreviewItem(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, previewItem]);

  if (!isAuthorizedAdmin) {
    return null;
  }

  async function handleAction(posterId: string, action: 'approve' | 'reject') {
    if (!accessToken || busyId) return;
    setBusyId(posterId);
    setError('');
    try {
      await moderateSubmission(accessToken, posterId, action);
      await load();
      if (action === 'approve') {
        onWallUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${action} poster.`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryEmail(posterId: string) {
    if (!accessToken || busyId) return;
    setBusyId(posterId);
    setError('');
    try {
      await retryAdminEmail(accessToken, posterId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend admin email.');
    } finally {
      setBusyId(null);
    }
  }

  const visibleSubmissions = filterSubmissions(submissions, filter);
  const pendingCount = submissions.filter((s) => s.approvalStatus === 'pending').length;

  return (
    <div className="admin-backdrop" role="presentation" onClick={onClose}>
      <section
        className="admin-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Admin Poster Review"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="admin-panel-header">
          <div className="admin-title-group">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <h2>Admin Review</h2>
              <p>{pendingCount} pending · Signed in as {profile?.email}</p>
            </div>
          </div>
          <div className="admin-header-actions">
            <button
              type="button"
              className="admin-icon-btn"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Refresh submissions"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="admin-icon-btn"
              onClick={onClose}
              aria-label="Close admin review"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="admin-tabs" role="tablist" aria-label="Filter submissions by status">
          {FILTERS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={filter === tab.value}
              className={`admin-tab${filter === tab.value ? ' is-active' : ''}`}
              onClick={() => setFilter(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && <p className="admin-error" role="alert">{error}</p>}
        {loading && <p className="admin-empty">Loading submissions…</p>}
        {!loading && visibleSubmissions.length === 0 && (
          <p className="admin-empty">No {filter === 'all' ? '' : filter} submissions found.</p>
        )}

        <div className="admin-list">
          {visibleSubmissions.map((item) => (
            <article className="admin-item" key={item.id}>
              <button
                type="button"
                className="admin-thumb-btn"
                onClick={() => setPreviewItem(item)}
                aria-label={`Preview poster by ${item.designerName || 'student'}`}
              >
                {item.previewUrl ? (
                  <img src={item.previewUrl} alt="" loading="lazy" />
                ) : (
                  <span>No preview</span>
                )}
                <span className="admin-thumb-zoom"><Eye size={14} /></span>
              </button>

              <div className="admin-meta">
                <div className="admin-meta-top">
                  <span className={`admin-status-badge is-${item.approvalStatus}`}>
                    {item.approvalStatus}
                  </span>
                  <span className="admin-theme">{item.theme.replaceAll('-', ' ')}</span>
                </div>
                <h3>{item.designerName || 'Legacy submission'}</h3>
                <p className="admin-subtext">
                  File: {item.posterName || '—'} · Ref: <code>{item.id.slice(0, 8)}</code>
                </p>
                <p className="admin-subtext">Submitted: {formatIstTimestamp(item.submittedAt)}</p>
                {item.reviewedAt && (
                  <p className="admin-subtext">
                    Reviewed: {formatIstTimestamp(item.reviewedAt)} ({item.reviewedByEmail || 'Admin'})
                  </p>
                )}
                <p className="admin-subtext">
                  Email alert: <strong>{item.adminEmailStatus}</strong>
                  {item.adminEmailError ? ` (${item.adminEmailError})` : ''}
                </p>
              </div>

              <div className="admin-actions">
                {item.approvalStatus === 'pending' && (
                  <>
                    <button
                      type="button"
                      className="admin-approve-btn"
                      disabled={busyId === item.id}
                      onClick={() => void handleAction(item.id, 'approve')}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      className="admin-reject-btn"
                      disabled={busyId === item.id}
                      onClick={() => void handleAction(item.id, 'reject')}
                    >
                      <X size={14} aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
                {item.adminEmailStatus === 'failed' && (
                  <button
                    type="button"
                    className="admin-retry-email-btn"
                    disabled={busyId === item.id}
                    onClick={() => void handleRetryEmail(item.id)}
                  >
                    <Mail size={13} aria-hidden="true" />
                    <span>Retry Email</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {previewItem && previewItem.previewUrl && (
        <div
          className="preview-backdrop"
          role="presentation"
          onClick={(event) => {
            event.stopPropagation();
            setPreviewItem(null);
          }}
        >
          <div
            className="preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Admin poster preview"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="preview-close"
              type="button"
              onClick={() => setPreviewItem(null)}
              aria-label="Close preview"
            >
              <X size={22} />
            </button>
            <img src={previewItem.previewUrl} alt={`Poster by ${previewItem.designerName || 'student'}`} />
          </div>
        </div>
      )}
    </div>
  );
}
