import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import redSatinBow from '../../assets/red-satin-bow.png';

interface CelebrationProps {
  onUnwrap: () => void;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  exploded: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  gravity: number;
  isConfetti?: boolean;
  tilt?: number;
  tiltSpeed?: number;
}

const SPARK_PALETTE = ['#FFFFFF', '#F1F5F9', '#E2E8F0', '#CBD5E1', '#FFFFFF'];
const CONFETTI_PALETTE = ['#FFFFFF', '#E2E8F0', '#CBD5E1', '#F8FAFC'];

export default function Celebration({ onUnwrap }: CelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const unwrapTimerRef = useRef<number | null>(null);
  const [stage, setStage] = useState<'fireworks' | 'greeting' | 'ribbon' | 'unwrapping'>('fireworks');

  useEffect(() => {
    const greetingTimer = window.setTimeout(() => setStage('greeting'), 1500);
    const ribbonTimer = window.setTimeout(() => setStage('ribbon'), 16500);
    return () => {
      window.clearTimeout(greetingTimer);
      window.clearTimeout(ribbonTimer);
      if (unwrapTimerRef.current !== null) {
        window.clearTimeout(unwrapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    if (prefersReducedMotion) {
      return () => window.removeEventListener('resize', handleResize);
    }

    const rockets: Rocket[] = [];
    const particles: Particle[] = [];

    const launchRocket = (xRatio: number, targetYRatio: number) => {
      rockets.push({
        x: width * xRatio,
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(height * 0.015 + Math.random() * 4.5),
        targetY: height * targetYRatio,
        color: SPARK_PALETTE[Math.floor(Math.random() * SPARK_PALETTE.length)],
        exploded: false,
      });
    };

    const explodeRocket = (x: number, y: number) => {
      const sparkCount = 64;
      for (let i = 0; i < sparkCount; i += 1) {
        const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
        const speed = 1.8 + Math.random() * 5.2;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.01,
          size: 1.8 + Math.random() * 2.2,
          color: SPARK_PALETTE[Math.floor(Math.random() * SPARK_PALETTE.length)],
          gravity: 0.055,
        });
      }
      // Inner secondary ring
      for (let i = 0; i < 24; i += 1) {
        const angle = (i / 24) * Math.PI * 2;
        const speed = 1.1 + Math.random() * 1.8;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.015,
          size: 2.2,
          color: '#FFFFFF',
          gravity: 0.03,
        });
      }
    };

    const spawnConfettiBurst = () => {
      for (let i = 0; i < 55; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: -15 - Math.random() * 80,
          vx: (Math.random() - 0.5) * 2.2,
          vy: 1.6 + Math.random() * 2.6,
          alpha: 0.95,
          decay: 0.0028,
          size: 5 + Math.random() * 5,
          color: CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)],
          gravity: 0.018,
          isConfetti: true,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.06 + Math.random() * 0.08,
        });
      }
    };

    const launchSchedule = [
      { delay: 80, x: 0.22, y: 0.26 },
      { delay: 240, x: 0.78, y: 0.24 },
      { delay: 460, x: 0.5, y: 0.19 },
      { delay: 750, x: 0.34, y: 0.31 },
      { delay: 980, x: 0.66, y: 0.28 },
      { delay: 1350, x: 0.16, y: 0.35 },
      { delay: 1620, x: 0.84, y: 0.34 },
    ];

    const timers = launchSchedule.map((item) =>
      window.setTimeout(() => launchRocket(item.x, item.y), item.delay),
    );
    timers.push(window.setTimeout(spawnConfettiBurst, 900));

    let keepLaunching = true;
    const stopLaunchingTimer = window.setTimeout(() => {
      keepLaunching = false;
    }, 16_000);

    const rocketLoop = window.setInterval(() => {
      if (!keepLaunching) return;
      launchRocket(0.14 + Math.random() * 0.72, 0.16 + Math.random() * 0.22);
      if (Math.random() > 0.35) {
        window.setTimeout(() => {
          if (keepLaunching) {
            launchRocket(0.14 + Math.random() * 0.72, 0.18 + Math.random() * 0.22);
          }
        }, 280);
      }
    }, 1150);

    const confettiLoop = window.setInterval(() => {
      if (!keepLaunching) return;
      spawnConfettiBurst();
    }, 2800);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy *= 0.985;

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#FFFFFF';
        ctx.fill();
        ctx.shadowBlur = 0;

        // Rising cracker trail
        if (particles.length < 450) {
          particles.push({
            x: r.x,
            y: r.y + 4,
            vx: (Math.random() - 0.5) * 0.5,
            vy: 1.1,
            alpha: 0.75,
            decay: 0.05,
            size: 1.6,
            color: '#FFFFFF',
            gravity: 0.02,
          });
        }

        if (r.y <= r.targetY || r.vy >= -1.2) {
          explodeRocket(r.x, r.y);
          rockets.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.alpha -= p.decay;

        if (p.alpha <= 0 || p.y > height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        if (p.isConfetti) {
          p.tilt = (p.tilt ?? 0) + (p.tiltSpeed ?? 0.06);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.tilt);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.48);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.shadowBlur = 8;
          ctx.shadowColor = p.color;
          ctx.fill();
        }
        ctx.restore();
      }

      animationId = window.requestAnimationFrame(render);
    };

    animationId = window.requestAnimationFrame(render);

    return () => {
      keepLaunching = false;
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(stopLaunchingTimer);
      window.clearInterval(rocketLoop);
      window.clearInterval(confettiLoop);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  function handleRibbonClick() {
    if (stage === 'unwrapping') return;
    setStage('unwrapping');
    unwrapTimerRef.current = window.setTimeout(() => {
      onUnwrap();
    }, 1050);
  }

  return (
    <motion.div
      className="celebration-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: stage === 'unwrapping' ? 0 : 1 }}
      transition={{ duration: stage === 'unwrapping' ? 0.85 : 0.55, ease: 'easeInOut' }}
      aria-live="polite"
    >
      <canvas ref={canvasRef} className="celebration-canvas" aria-hidden="true" />

      {/* Red Satin Ribbon appears after the 15s wish card */}
      {(stage === 'ribbon' || stage === 'unwrapping') && (
        <motion.div
          className={`satin-ribbon-stage${stage === 'ribbon' ? ' is-ready' : ''}${stage === 'unwrapping' ? ' is-unwrapping' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <div className="satin-ribbon-half satin-ribbon-left" aria-hidden="true" />
          <div className="satin-ribbon-half satin-ribbon-right" aria-hidden="true" />

          <button
            type="button"
            className="satin-ribbon-knot"
            onClick={handleRibbonClick}
            disabled={stage === 'unwrapping'}
            aria-label="Click to unwrap your memories"
          >
            <img src={redSatinBow} alt="" className="satin-bow-image" draggable={false} />
          </button>

          {stage === 'ribbon' && (
            <motion.button
              type="button"
              className="ribbon-prompt"
              onClick={handleRibbonClick}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              Click to unwrap your memories
            </motion.button>
          )}
        </motion.div>
      )}

      {/* Phase C: High-contrast KPR-inspired New Year 2027 greeting */}
      <AnimatePresence>
        {stage === 'greeting' && (
          <motion.div
            className="greeting-stage"
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -14 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="greeting-badge">
              <span className="greeting-kicker">KPR INSTITUTION · MIDNIGHT CELEBRATION</span>
              <h2 className="greeting-title">
                HAPPY NEW YEAR <span>2027</span>
              </h2>
              <p className="greeting-quote">
                “May the year ahead bring bold dreams, lasting friendships, and memories worth keeping forever.”
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
