import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../auth/session';
import { useLanguage } from '../../i18n';
import { intlLocale } from '../../i18n/language';
import { useErrorText } from '../../ui/Blocks';
import { notify } from '../../ui/dialog';
import type { FileItem } from './api';
import { sizeText, whenOf } from './format';
import { openFile, sendFileOut } from './open';

export function useFileMeta() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const locale = intlLocale(language);
  return useCallback(
    (file: FileItem) => {
      const when = whenOf(file.createdAt, new Date(), locale);
      const said = !when ? '' : when.kind === 'today' ? when.time : when.kind === 'yesterday' ? t('files.yesterday') : when.kind === 'weekday' ? when.name : when.date;
      return [sizeText(file.size, locale), said].filter(Boolean).join(' · ');
    },
    [t, locale],
  );
}

export function useOpenFile() {
  const { t } = useTranslation();
  const { active } = useSession();
  const errorText = useErrorText();
  return useCallback(
    async (file: FileItem) => {
      if (!active) return;
      try {
        if ((await openFile(active, file)) === 'unsupported' && !(await sendFileOut(active, file))) notify(t('files.cannotOpen'));
      } catch (error) {
        notify(errorText(error));
      }
    },
    [active, t, errorText],
  );
}

export function useSendOut() {
  const { t } = useTranslation();
  const { active } = useSession();
  const errorText = useErrorText();
  return useCallback(
    async (file: FileItem) => {
      if (!active) return;
      try {
        if (!(await sendFileOut(active, file))) notify(t('files.cannotOpen'));
      } catch (error) {
        notify(errorText(error));
      }
    },
    [active, t, errorText],
  );
}
