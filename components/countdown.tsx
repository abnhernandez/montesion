 "use client";

import { useEffect, useState } from "react";

type CountdownProps = { target: string };

type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  finished: boolean;
};

function getTimeLeft(target: string): TimeLeft {
  const difference = new Date(target).getTime() - Date.now();

  if (difference <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, finished: true };
  }

  return {
    days: Math.floor(difference / (1000 * 60 * 60 * 24)),
    hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((difference / (1000 * 60)) % 60),
    seconds: Math.floor((difference / 1000) % 60),
    finished: false,
  };
}

export default function Countdown({ target }: CountdownProps) {
  const [time, setTime] = useState<TimeLeft>(() => getTimeLeft(target));

  useEffect(() => {
    const timer = window.setInterval(() => setTime(getTimeLeft(target)), 1000);
    return () => window.clearInterval(timer);
  }, [target]);

  const units = [
    ["DÍAS", time.days],
    ["HORAS", time.hours],
    ["MINUTOS", time.minutes],
    ["SEGUNDOS", time.seconds],
  ] as const;

  return (
    <div
      className="countdown-grid mx-auto mt-10 grid w-full max-w-3xl grid-cols-2 gap-3 sm:mt-12 sm:grid-cols-4 sm:gap-4"
      aria-live="off"
    >
      {time.finished ? (
        <p className="countdown-finished col-span-full">
          ¡LA VELADA HA COMENZADO!
        </p>
      ) : (
        units.map(([label, value]) => (
          <div key={label} className="countdown-unit">
            <p className="countdown-value">
              {String(value).padStart(2, "0")}
            </p>
            <p className="countdown-label">
              {label}
            </p>
          </div>
        ))
      )}
    </div>
  );
}