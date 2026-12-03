import { useEffect } from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { RecorderState } from 'expo-audio';
import { useRecordingClock } from '../src/features/mom/clock';

let durationMs = 0;
let renders = 0;

function Probe({ active, everyMs = 1000 }: { active: boolean; everyMs?: number }) {
  useEffect(() => {
    renders += 1;
  });
  const read = () => ({ isRecording: true, durationMillis: durationMs, metering: -20 }) as unknown as RecorderState;
  const reading = useRecordingClock(read, active, 1, everyMs);
  return <Text testID="clock">{String(reading.durationMs)}</Text>;
}

beforeEach(() => {
  jest.useFakeTimers();
  durationMs = 0;
  renders = 0;
});

afterEach(() => jest.useRealTimers());

async function tick(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('useRecordingClock', () => {
  it('re-renders once per second at the capsule cadence', async () => {
    await render(<Probe active />);
    const start = renders;
    durationMs = 1000;
    await tick(1000);
    expect(renders - start).toBe(1);
    expect(screen.getByTestId('clock').props.children).toBe('1000');
  });

  it('re-renders five times a second at the recorder screen cadence', async () => {
    await render(<Probe active everyMs={200} />);
    const start = renders;
    for (let step = 1; step <= 5; step++) {
      durationMs = step * 200;
      await tick(200);
    }
    expect(renders - start).toBe(5);
  });

  it('does not render at all while inactive', async () => {
    await render(<Probe active={false} />);
    const start = renders;
    durationMs = 5000;
    await tick(5000);
    expect(renders - start).toBe(0);
  });

  it('skips the render when the duration did not move', async () => {
    await render(<Probe active />);
    await tick(1000);
    const start = renders;
    await tick(2000);
    expect(renders - start).toBe(0);
  });
});
