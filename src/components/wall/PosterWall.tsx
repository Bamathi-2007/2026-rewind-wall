import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import { SupabasePosterRepository } from '../../repositories/SupabasePosterRepository';
import type { Poster } from '../../models/Poster';
import type { EventPhase } from '../../services/EventTimeline';
import { evictCachedPosterUrl, getCachedPosters, mergeWithCachedUrls } from '../../services/PosterCache';
import ManiPlantVine from './ManiPlantVine';

const posterRepository = new SupabasePosterRepository();

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const ORDER_STORAGE_KEY = 'rewind-wall-poster-order-v1';

function readStoredOrder(): string[] {
  try {
    const raw = window.localStorage.getItem(ORDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredOrder(ids: string[]) {
  try {
    window.localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function mergePosterOrder(incoming: Poster[], previousOrder: string[]): { ordered: Poster[]; nextOrder: string[] } {
  const byId = new Map(incoming.map((poster) => [poster.id, poster]));
  const seen = new Set<string>();
  const ordered: Poster[] = [];

  for (const id of previousOrder) {
    const poster = byId.get(id);
    if (poster && !seen.has(id)) {
      seen.add(id);
      ordered.push(poster);
    }
  }

  const newPosters = incoming
    .filter((poster) => !seen.has(poster.id))
    .sort((first, second) => stableHash(first.id) - stableHash(second.id));

  for (const poster of newPosters) {
    seen.add(poster.id);
    ordered.push(poster);
  }

  return {
    ordered,
    nextOrder: ordered.map((poster) => poster.id),
  };
}

interface RopeCurve {
  leftY: number;
  rightY: number;
  ctrlX: number;
  ctrlY: number;
}

function getRopeCurve(ropeIndex: number): RopeCurve {
  const leftY = 20 + ((ropeIndex * 7) % 12);
  const rightY = 22 + ((ropeIndex * 11 + 5) % 12);
  const ctrlX = 540 + ((ropeIndex * 43) % 120);
  const ctrlY = 74 + ((ropeIndex * 13) % 22);
  return { leftY, rightY, ctrlX, ctrlY };
}

function getPointOnRope(curve: RopeCurve, t: number) {
  const oneMinusT = 1 - t;
  const x = 2 * oneMinusT * t * curve.ctrlX + t * t * 1200;
  const y = oneMinusT * oneMinusT * curve.leftY + 2 * oneMinusT * t * curve.ctrlY + t * t * curve.rightY;
  return { x, y };
}

function getPostersPerRow(width: number) {
  if (width < 600) return 2;
  if (width < 960) return 3;
  return 5;
}

interface PosterWallProps {
  phase: EventPhase;
  refreshKey: number;
}

export default function PosterWall({ phase, refreshKey }: PosterWallProps) {
  const initialOrder = typeof window === 'undefined' ? [] : readStoredOrder();
  const posterOrderRef = useRef<string[]>(initialOrder);
  const [posters, setPosters] = useState<Poster[]>(() => {
    if (typeof window === 'undefined') return [];
    const cached = getCachedPosters();
    return cached.length > 0 ? mergePosterOrder(cached, initialOrder).ordered : [];
  });
  const [loading, setLoading] = useState(() => posters.length === 0);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Poster | null>(null);
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [urlRefreshTick, setUrlRefreshTick] = useState(0);
  const hasPostersRef = useRef(posters.length > 0);
  const lastAutoRefreshRef = useRef(0);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [postersPerRow, setPostersPerRow] = useState(() =>
    typeof window === 'undefined' ? 5 : getPostersPerRow(window.innerWidth),
  );
  const isWallReadable = phase !== 'countdown';
  const releasedWall = phase === 'celebration' || phase === 'public-wall';

  useEffect(() => {
    const onResize = () => setPostersPerRow(getPostersPerRow(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isWallReadable) {
      return;
    }

    let active = true;
    async function loadPosters() {
      if (!hasPostersRef.current) {
        setLoading(true);
      }
      setError('');
      try {
        const rawResult = await posterRepository.getAll();
        if (!active) return;
        const result = mergeWithCachedUrls(rawResult);
        const { ordered, nextOrder } = mergePosterOrder(result, posterOrderRef.current);
        posterOrderRef.current = nextOrder;
        writeStoredOrder(nextOrder);
        hasPostersRef.current = ordered.length > 0;
        setPosters(ordered);
        setFailedIds({});
      } catch (err) {
        if (active && !hasPostersRef.current) {
          setError(err instanceof Error ? err.message : 'Could not load posters.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadPosters();
    return () => { active = false; };
  }, [isWallReadable, refreshKey, releasedWall, urlRefreshTick]);

  // Periodically refresh signed URLs before 1-hour expiry on long-running sessions
  useEffect(() => {
    if (phase === 'countdown') return;
    const interval = window.setInterval(() => {
      setUrlRefreshTick((tick) => tick + 1);
    }, 45 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  const handleImageError = useCallback((posterId: string) => {
    evictCachedPosterUrl(posterId);
    setFailedIds((prev) => (prev[posterId] ? prev : { ...prev, [posterId]: true }));
    const nowMs = Date.now();
    if (nowMs - lastAutoRefreshRef.current > 30_000) {
      lastAutoRefreshRef.current = nowMs;
      setUrlRefreshTick((tick) => tick + 1);
    }
  }, []);

  useEffect(() => {
    if (!selected) {
      lastTriggerRef.current?.focus();
      return;
    }
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selected]);

  const sortedPosters = phase === 'countdown' ? [] : posters;
  const ropeCount = Math.max(2, Math.ceil(sortedPosters.length / postersPerRow));
  const ropes = Array.from({ length: ropeCount }, (_, index) =>
    sortedPosters.slice(index * postersPerRow, index * postersPerRow + postersPerRow),
  );

  return (
    <section className="memory-wall" aria-label="2026 Rewind Memory Wall">
      {error && (
        <div className="wall-status wall-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="wall-retry-btn"
            onClick={() => setUrlRefreshTick((tick) => tick + 1)}
          >
            Try again
          </button>
        </div>
      )}
      {loading && phase !== 'countdown' && <p className="wall-status" role="status">Gathering the memories…</p>}
      {!loading && !error && phase !== 'countdown' && sortedPosters.length === 0 && (
        <p className="wall-status">The first memories will find their place on the rope.</p>
      )}

      <div className={`rope-wall${phase === 'countdown' ? ' is-locked' : ''}`}>
        {ropes.map((rope, ropeIndex) => {
          const curve = getRopeCurve(ropeIndex);
          const ropePath = `M 0,${curve.leftY} Q ${curve.ctrlX},${curve.ctrlY} 1200,${curve.rightY}`;
          const lightPositions = Array.from({ length: 9 }, (_, i) => {
            const t = 0.08 + (i / 8) * 0.84;
            return { ...getPointOnRope(curve, t), delay: `${i * -0.28}s` };
          });

          return (
            <div className="memory-rope" key={`rope-${ropeIndex}`}>
              <svg
                className="rope-svg"
                viewBox="0 0 1200 120"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`rope-grad-${ropeIndex}`} x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#aeb9cc" />
                    <stop offset="30%" stopColor="#eef2f8" />
                    <stop offset="50%" stopColor="#ffffff" />
                    <stop offset="70%" stopColor="#e3e9f3" />
                    <stop offset="100%" stopColor="#a6b2c7" />
                  </linearGradient>
                </defs>
                <path
                  d={ropePath}
                  transform="translate(0 7)"
                  stroke="rgba(0, 0, 0, 0.55)"
                  strokeWidth="6"
                  fill="none"
                />
                <path
                  d={ropePath}
                  stroke={`url(#rope-grad-${ropeIndex})`}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={ropePath}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                  strokeDasharray="6 7"
                  strokeOpacity="0.85"
                  fill="none"
                />
                <path
                  d={ropePath}
                  stroke="#7d8ba3"
                  strokeWidth="1.5"
                  strokeDasharray="4 9"
                  strokeDashoffset="4"
                  strokeOpacity="0.55"
                  fill="none"
                />
              </svg>

              <div className="fairy-lights-layer" aria-hidden="true">
                {lightPositions.map((light, lightIndex) => (
                  <span
                    key={lightIndex}
                    className="fairy-bulb"
                    style={{
                      left: `${(light.x / 1200) * 100}%`,
                      top: `${light.y + 4}px`,
                      '--light-delay': light.delay,
                    } as CSSProperties}
                  />
                ))}
              </div>

              <ManiPlantVine side="left" variant={ropeIndex} anchorY={curve.leftY} />
              <ManiPlantVine side="right" variant={ropeIndex + 1} anchorY={curve.rightY} />

              <div
                className="poster-row"
                style={{ '--cols': postersPerRow } as CSSProperties}
              >
                {rope.map((poster, colIndex) => {
                  const variation = stableHash(poster.id);
                  const rotation = ((variation % 7) - 3) * 1.1;
                  const extraDrop = (variation % 5) - 2;
                  const t = 0.14 + (colIndex + 0.5) * (0.72 / postersPerRow);
                  const ropePoint = getPointOnRope(curve, t);
                  const pinTop = Math.round(ropePoint.y - 8 + extraDrop);

                  return (
                    <div className="poster-slot" key={poster.id}>
                      <button
                        className="poster-pin"
                        type="button"
                        disabled={phase === 'countdown'}
                        onClick={(event) => {
                          lastTriggerRef.current = event.currentTarget;
                          setSelected(poster);
                        }}
                        aria-label={`Open ${poster.theme.replaceAll('-', ' ')} memory`}
                        style={{
                          marginTop: `${pinTop}px`,
                          '--poster-rotation': `${rotation}deg`,
                        } as CSSProperties}
                      >
                        <span className="poster-clip" aria-hidden="true">
                          <span className="clip-spring" />
                        </span>
                        <span className="polaroid-card">
                          {failedIds[poster.id] ? (
                            <span className="poster-fallback" aria-label="Memory unavailable">2026</span>
                          ) : (
                            <img
                              src={poster.thumbnailPath}
                              alt=""
                              width={168}
                              height={210}
                              className={`poster-image${loadedIds[poster.id] ? ' is-loaded' : ''}`}
                              loading={ropeIndex === 0 ? 'eager' : 'lazy'}
                              decoding="async"
                              fetchPriority={ropeIndex === 0 ? 'high' : 'low'}
                              onLoad={() => setLoadedIds((prev) => (prev[poster.id] ? prev : { ...prev, [poster.id]: true }))}
                              onError={() => handleImageError(poster.id)}
                            />
                          )}
                          <span className="polaroid-caption" aria-hidden="true" />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {selected && phase !== 'countdown' && (
        <div className="preview-backdrop" role="presentation" onClick={() => setSelected(null)}>
          <div className="preview-dialog" role="dialog" aria-modal="true" aria-label="Poster preview" onClick={(event) => event.stopPropagation()}>
            <button ref={closeButtonRef} className="preview-close" type="button" onClick={() => setSelected(null)} aria-label="Close preview"><X size={22} /></button>
            <img src={selected.imagePath} alt={`${selected.theme.replaceAll('-', ' ')} memory poster`} onError={() => handleImageError(selected.id)} />
          </div>
        </div>
      )}
    </section>
  );
}
