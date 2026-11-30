import { execFileSync } from 'node:child_process';

const pkg = 'io.kaitech.mobile';

export function parseGfxinfo(text) {
  const read = (pattern) => {
    const match = text.match(pattern);
    return match ? Number(match[1]) : null;
  };
  const frames = read(/Total frames rendered: (\d+)/);
  if (!frames) return null;
  return {
    frames,
    janky: read(/Janky frames: \d+ \(([\d.]+)%\)/),
    jankyLegacy: read(/Janky frames \(legacy\): \d+ \(([\d.]+)%\)/),
    p50: read(/^50th percentile: (\d+)ms/m),
    p90: read(/^90th percentile: (\d+)ms/m),
    p99: read(/^99th percentile: (\d+)ms/m),
    gpuP50: read(/50th gpu percentile: (\d+)ms/),
    gpuP90: read(/90th gpu percentile: (\d+)ms/),
    gpuP99: read(/99th gpu percentile: (\d+)ms/),
  };
}

export function install(apk, serial) {
  const device = serial ? `-s ${serial}` : '';
  const script = [
    `adb ${device} install -r -d "$1" >/dev/null & installer=$!`,
    'for _ in $(seq 1 40); do',
    '  kill -0 $installer 2>/dev/null || break',
    `  adb ${device} shell uiautomator dump /sdcard/phone-jank.xml >/dev/null 2>&1`,
    `  box=$(adb ${device} shell cat /sdcard/phone-jank.xml | grep -oE 'text="Jangan kirim"[^>]*bounds="\\[[0-9]+,[0-9]+\\]\\[[0-9]+,[0-9]+\\]"' | grep -oE '[0-9]+' | tail -4 | tr '\\n' ' ')`,
    `  [ -n "$box" ] && set -- "$1" $box && adb ${device} shell input tap $(( ($2 + $4) / 2 )) $(( ($3 + $5) / 2 ))`,
    '  sleep 3',
    'done',
    'wait $installer',
  ].join('\n');
  execFileSync('bash', ['-c', script, 'install', apk.path], { stdio: 'inherit' });
  execFileSync('adb', [...(serial ? ['-s', serial] : []), 'shell', `am start -W -n ${pkg}/.MainActivity >/dev/null`]);
  execFileSync('sleep', ['3']);
}
