"use client";

/** Light CSS snow and breeze streaks. Subtle, cheap, reduced-motion safe. */
const flakes = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53) % 100,
  delay: -((i * 1.37) % 9),
  duration: 7 + ((i * 7) % 5),
  size: 2 + (i % 3),
  drift: 18 + ((i * 11) % 26),
}));

export default function SnowWind({ stronger = false }: { stronger?: boolean }) {
  return (
    <div className={`snow-wind ${stronger ? "stronger" : ""}`} aria-hidden="true">
      <span className="wind-streak streak-a" />
      <span className="wind-streak streak-b" />
      <span className="wind-streak streak-c" />
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animationDelay: `${f.delay}s`,
            animationDuration: `${f.duration}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
