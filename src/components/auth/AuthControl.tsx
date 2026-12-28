import { useEffect, useRef, useState } from 'react';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { isAdminEmail } from '../../services/authValidation';

interface AuthControlProps {
  onOpenAdmin?: () => void;
}

export default function AuthControl({ onOpenAdmin }: AuthControlProps) {
  const { profile, loading, signInWithGoogle, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  if (loading) {
    return <div className="auth-corner" aria-hidden="true" />;
  }

  if (!profile) {
    return (
      <div className="auth-corner">
        <button
          type="button"
          className="auth-signin-chip"
          onClick={() => void signInWithGoogle()}
        >
          <LogIn size={14} aria-hidden="true" />
          <span>Sign in</span>
        </button>
      </div>
    );
  }

  const initials = profile.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="auth-corner" ref={containerRef}>
      <button
        type="button"
        className="auth-avatar-btn"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Account menu for ${profile.fullName}`}
      >
        {profile.avatarUrl && !avatarFailed ? (
          <img
            src={profile.avatarUrl}
            alt={profile.fullName}
            className="auth-avatar-img"
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <span className="auth-avatar-fallback">{initials || 'KP'}</span>
        )}
      </button>

      {menuOpen && (
        <div className="auth-popover" role="menu" aria-label="Account details">
          <p className="auth-popover-name">{profile.fullName}</p>
          <p className="auth-popover-email">{profile.email}</p>
          {isAdminEmail(profile.email) && onOpenAdmin && (
            <button
              type="button"
              className="auth-admin-btn"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenAdmin();
              }}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Admin Review</span>
            </button>
          )}
          <button
            type="button"
            className="auth-signout-btn"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              void signOut();
            }}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
}
