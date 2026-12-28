import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LogIn, Plus, Volume2, VolumeX, X } from 'lucide-react';
import './App.css';
import PosterUpload from './components/posters/PosterUpload';
import PosterWall from './components/wall/PosterWall';
import Countdown, { LiveCountdown } from './components/countdown/Countdown';
import AuthControl from './components/auth/AuthControl';
import AdminReviewModal from './components/admin/AdminReviewModal';
import { useEventState } from './hooks/useEventState';
import { useAuth } from './hooks/useAuth';
import { isAdminEmail } from './services/authValidation';
import { createNewYearMusicPlayer, type NewYearMusicPlayer } from './components/celebration/newYearAudio';
import kprLogoWhite from './assets/kpr-logo-white.png';

const Celebration = lazy(() => import('./components/celebration/Celebration'));

function App() {
  const { now, phase, timeSynced, uploadsOpen } = useEventState();
  const { profile, accessToken, loading: authLoading, error: authError, signInWithGoogle, clearError } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('admin') === 'review',
  );
  const [latchedCelebration, setLatchedCelebration] = useState(false);
  const [unwrapped, setUnwrapped] = useState(false);
  const [muted, setMuted] = useState(false);
  const [audioNeedsGesture, setAudioNeedsGesture] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const musicRef = useRef<NewYearMusicPlayer | null>(null);

  if (phase === 'celebration' && !latchedCelebration && !unwrapped) {
    setLatchedCelebration(true);
  }
  if ((phase === 'upload-open' || phase === 'preparation' || phase === 'countdown') && (latchedCelebration || unwrapped)) {
    setLatchedCelebration(false);
    setUnwrapped(false);
  }

  const celebrationActive = latchedCelebration && !unwrapped;
  const isAfterMidnight = celebrationActive || phase === 'public-wall';
  const isAdmin = Boolean(profile && accessToken && isAdminEmail(profile.email));
  const canUpload = uploadsOpen && Boolean(profile && accessToken);
  const isUploadModalOpen = uploadOpen && canUpload;
  const showHeaderAuth = uploadsOpen || isAdmin;

  useEffect(() => {
    if (!isAfterMidnight) {
      musicRef.current?.stop();
      musicRef.current = null;
      return;
    }

    const player = createNewYearMusicPlayer();
    musicRef.current = player;
    let active = true;

    void player.start().then((started) => {
      if (active) setAudioNeedsGesture(!started);
    });

    const unlockOnGesture = () => {
      void player.start().then((started) => {
        if (active && started) setAudioNeedsGesture(false);
      });
    };

    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlockOnGesture);
      player.stop();
      musicRef.current = null;
    };
  }, [isAfterMidnight]);

  function handleToggleSound() {
    const player = musicRef.current;
    if (!player) return;
    if (audioNeedsGesture) {
      void player.start().then((started) => {
        if (started) {
          setAudioNeedsGesture(false);
          setMuted(false);
          player.setMuted(false);
        }
      });
      return;
    }
    const nextMuted = !muted;
    setMuted(nextMuted);
    player.setMuted(nextMuted);
  }

  useEffect(() => {
    if (!isUploadModalOpen) {
      addButtonRef.current?.focus();
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUploadOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUploadModalOpen]);

  const showLiveCountdown = timeSynced && now !== null && (phase === 'upload-open' || phase === 'preparation') && !celebrationActive;
  const showFullscreenCountdown = timeSynced && now !== null && phase === 'countdown' && !celebrationActive;
  const isBlurred = showFullscreenCountdown || celebrationActive;

  return (
    <main className="app-shell" id="top">

      <div className={`wall-viewport${isBlurred ? ' is-blurred' : ''}`} inert={isBlurred}>
        <header className="wall-header">
          {showHeaderAuth && (
            <AuthControl onOpenAdmin={isAdmin ? () => setAdminOpen(true) : undefined} />
          )}
          <img
            src={kprLogoWhite}
            alt="KPR Institute of Engineering and Technology — Learn Beyond"
            className="kpr-brand-logo"
            width={1553}
            height={438}
          />
          <h1 className="main-title">
            <span className="title-year">2026</span> REWIND WALL
          </h1>

          {uploadsOpen && authError && (
            <div className="auth-error-banner" role="alert">
              <span>{authError}</span>
              <button type="button" onClick={clearError} aria-label="Dismiss sign-in notice">
                <X size={14} />
              </button>
            </div>
          )}

          {showLiveCountdown && now && <LiveCountdown now={now} />}

          {timeSynced && phase === 'preparation' && (
            <p className="phase-pill">Uploads closed · Wall locks at 11 PM IST</p>
          )}
        </header>

        <div className="wall-stage">
          <PosterWall phase={phase} refreshKey={refreshKey} />
        </div>

        <footer className="site-footer">
          <span>2026 Rewind Wall</span>
          <span>KPR Institution of Engineering and Technology</span>
        </footer>
      </div>

      {canUpload && !isBlurred && (
        <button
          ref={addButtonRef}
          type="button"
          className="floating-add-btn"
          onClick={() => setUploadOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={uploadOpen}
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Add to Wall</span>
        </button>
      )}

      {uploadsOpen && !canUpload && !authLoading && !isBlurred && (
        <button
          type="button"
          className="floating-add-btn"
          onClick={() => void signInWithGoogle()}
        >
          <LogIn size={17} strokeWidth={2.4} aria-hidden="true" />
          <span>Sign in with Google</span>
        </button>
      )}

      {isUploadModalOpen && !isBlurred && (
        <div
          className="upload-modal-backdrop"
          role="presentation"
          onClick={() => setUploadOpen(false)}
        >
          <div
            className="upload-modal-shell"
            role="dialog"
            aria-modal="true"
            aria-label="Add poster to memory wall"
            onClick={(event) => event.stopPropagation()}
          >
            <PosterUpload
              onClose={() => setUploadOpen(false)}
              onUploaded={() => {
                // Pending submissions stay hidden from public wall until Admin approves.
              }}
            />
          </div>
        </div>
      )}

      {adminOpen && isAdmin && !isBlurred && (
        <AdminReviewModal
          onClose={() => setAdminOpen(false)}
          onWallUpdated={() => setRefreshKey((value) => value + 1)}
        />
      )}

      {showFullscreenCountdown && now && <Countdown now={now} />}

      {celebrationActive && (
        <Suspense fallback={null}>
          <Celebration
            onUnwrap={() => {
              setUnwrapped(true);
              setLatchedCelebration(false);
            }}
          />
        </Suspense>
      )}

      {isAfterMidnight && (
        <button
          type="button"
          className="celebration-sound-btn"
          onClick={handleToggleSound}
          aria-label={muted || audioNeedsGesture ? 'Play New Year song' : 'Mute New Year song'}
        >
          {muted || audioNeedsGesture ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          <span>{audioNeedsGesture ? 'Play New Year Song' : muted ? 'Sound Off' : 'New Year Song'}</span>
        </button>
      )}
    </main>
  );
}

export default App;
