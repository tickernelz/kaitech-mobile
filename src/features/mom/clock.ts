import type { RecorderState } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

export type ClockReading = { durationMs: number; levels: number[] };

export function useRecordingClock(read: () => RecorderState | null, active: boolean, bars: number, everyMs: number): ClockReading {
  const [reading, setReading] = useState<ClockReading>(() => ({ durationMs: read()?.durationMillis ?? 0, levels: [] }));
  const last = useRef(reading);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      const status = read();
      if (!status) return;
      if (last.current.durationMs === status.durationMillis && last.current.levels.length >= bars) return;
      const level = status.isRecording && typeof status.metering === 'number' ? Math.min(1, Math.max(0.06, (status.metering + 60) / 60)) : 0.06;
      const next = { durationMs: status.durationMillis, levels: [...last.current.levels, level].slice(-bars) };
      last.current = next;
      setReading(next);
    }, everyMs);
    return () => clearInterval(id);
  }, [active, bars, everyMs, read]);
  return reading;
}
