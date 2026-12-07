import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const callbackPath = '/kaitech_mobile/callback';
const kaispaceGuestPrefix = '/@';
const defaultKaispaceHost = 'kaispace.io';
const hostPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function buildNumber(): number {
  const raw = process.env.APP_BUILD_NUMBER ?? '';
  return /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : 1;
}

function linkHost(): string | null {
  const raw = (process.env.KAITECH_LINK_HOST ?? '').trim().toLowerCase();
  return hostPattern.test(raw) ? raw : null;
}

function kaispaceHost(): string {
  const raw = (process.env.KAISPACE_LINK_HOST ?? '').trim().toLowerCase();
  return hostPattern.test(raw) ? raw : defaultKaispaceHost;
}

function defaultDatabase(): string | null {
  const raw = (process.env.KAITECH_DEFAULT_DB ?? '').trim();
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(raw) ? raw : null;
}

export default function appConfig({ config }: ConfigContext): ExpoConfig {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const build = buildNumber();
  const host = linkHost();
  const database = defaultDatabase();
  const kaispace = kaispaceHost();
  const linkFilters = [
    ...(host
      ? [
          {
            action: 'VIEW',
            autoVerify: true,
            data: [{ scheme: 'https', host, path: callbackPath }],
            category: ['BROWSABLE', 'DEFAULT'],
          },
        ]
      : []),
    {
      action: 'VIEW',
      autoVerify: true,
      data: [{ scheme: 'https', host: kaispace, pathPrefix: kaispaceGuestPrefix }],
      category: ['BROWSABLE', 'DEFAULT'],
    },
  ];
  return {
    ...config,
    name: config.name ?? 'Kaitech',
    slug: config.slug ?? 'kaitech-mobile',
    extra: { ...config.extra, ...(host ? { linkHost: host } : {}), ...(database ? { defaultDatabase: database } : {}), kaispaceHost: kaispace },
    ios: {
      ...config.ios,
      buildNumber: String(build),
      ...(host ? { associatedDomains: [`applinks:${host}`, `webcredentials:${host}`] } : {}),
    },
    android: {
      ...config.android,
      versionCode: build,
      ...(googleServicesFile && existsSync(googleServicesFile) ? { googleServicesFile } : {}),
      intentFilters: linkFilters,
    },
  };
}
