import { EVENT_TIMELINE, getCountdownParts } from '../../services/EventTimeline';

interface CountdownProps {
  now: Date;
}

export function LiveCountdown({ now }: CountdownProps) {
  const parts = getCountdownParts(now);
  const units = [
    ...(parts.days > 0 ? [{ label: 'Days', value: parts.days }] : []),
    { label: 'Hrs', value: parts.hours },
    { label: 'Min', value: parts.minutes },
    { label: 'Sec', value: parts.seconds },
  ];

  return (
    <div className="live-countdown" aria-label="Countdown to January 1, 2027 midnight IST">
      <span className="live-countdown-tag">
        <span className="live-countdown-pulse" aria-hidden="true" />
        2027 IN
      </span>
      <div className="live-countdown-track" aria-live="off">
        {units.map(({ label, value }, index) => (
          <div className="live-countdown-item" key={label}>
            {index > 0 && <span className="live-countdown-sep" aria-hidden="true">·</span>}
            <span className="live-countdown-num">{String(value).padStart(2, '0')}</span>
            <span className="live-countdown-unit">{label}</span>
          </div>
        ))}
      </div>
      <svg className="live-countdown-arc" viewBox="0 0 220 12" fill="none" aria-hidden="true">
        <path d="M 4 10 Q 110 1 216 10" stroke="url(#live-arc-grad)" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="110" cy="5.5" r="2.2" fill="#FFFFFF" />
        <defs>
          <linearGradient id="live-arc-grad" x1="0" y1="0" x2="220" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export default function Countdown({ now }: CountdownProps) {
  const parts = getCountdownParts(now);
  const remainingMs = Math.max(0, EVENT_TIMELINE.midnight.getTime() - now.getTime());
  const finalHourMs = 60 * 60 * 1000;
  const progress = Math.min(1, Math.max(0, 1 - remainingMs / finalHourMs));
  const radius = 148;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const isFinalMinute = remainingMs <= 60_000;

  const units = [
    ...(parts.days > 0 ? [{ label: 'days', value: parts.days }] : []),
    ...(parts.hours > 0 || parts.days > 0 ? [{ label: 'hours', value: parts.hours }] : []),
    { label: 'minutes', value: parts.minutes },
    { label: 'seconds', value: parts.seconds },
  ];

  return (
    <div className="fullscreen-countdown" role="region" aria-label="Countdown to midnight 2027">
      <div className="countdown-stars" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            className="countdown-star"
            style={{
              left: `${(i * 37 + 11) % 96}%`,
              top: `${(i * 53 + 7) % 92}%`,
              animationDelay: `${(i % 5) * -0.7}s`,
            }}
          />
        ))}
      </div>

      <div className="orbital-dial">
        <svg className="orbital-svg" viewBox="0 0 340 340" fill="none" aria-hidden="true">
          <circle cx="170" cy="170" r="162" stroke="rgba(255,255,255,0.16)" strokeWidth="1" strokeDasharray="3 9" />
          <circle cx="170" cy="170" r={radius} stroke="rgba(242,244,244,0.14)" strokeWidth="2" />
          <circle
            cx="170"
            cy="170"
            r={radius}
            stroke="url(#dial-white)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 170 170)"
          />
          <circle cx="170" cy="170" r="126" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
          <defs>
            <linearGradient id="dial-white" x1="20" y1="20" x2="320" y2="320" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#E6ECF5" />
              <stop offset="100%" stopColor="#B8C5DB" />
            </linearGradient>
          </defs>
        </svg>

        <div className="orbital-core">
          <p className="orbital-kicker">2027 ARRIVES IN</p>
          {isFinalMinute ? (
            <div className="orbital-final-seconds" aria-live="off">
              <span>{String(parts.seconds).padStart(2, '0')}</span>
              <small>SECONDS</small>
            </div>
          ) : (
            <div className="orbital-units" aria-live="off">
              {units.map(({ label, value }, index) => (
                <div className="orbital-unit-group" key={label}>
                  {index > 0 && <span className="orbital-colon" aria-hidden="true">:</span>}
                  <div className="orbital-unit">
                    <span className="orbital-number">{String(value).padStart(2, '0')}</span>
                    <span className="orbital-label">{label}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="orbital-sub">The wall unlocks at midnight IST</p>
        </div>
      </div>
    </div>
  );
}
