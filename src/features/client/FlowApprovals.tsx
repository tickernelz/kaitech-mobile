import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { space, useTheme } from '../../theme';
import { Icon } from '../../ui/icons';
import { Divider, Row, Section } from '../../ui/List';
import { RowIcon } from '../../ui/RowIcon';
import type { AwaitingFlow } from '../flow/model';

const rowInset = space.md + 40 + space.md;

export function FlowApprovals({ flows, onOpen }: { flows: AwaitingFlow[] | undefined; onOpen: (id: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!flows?.length) return null;
  return (
    <Section title={t('home.flowApproval.title')}>
      {flows.map((item, index) => (
        <Fragment key={item.id}>
          {index ? <Divider inset={rowInset} /> : null}
          <Row
            title={item.code ? `${item.code} · ${item.title}` : item.title}
            detail={t('home.flowApproval.row', { programme: item.programme, version: item.version })}
            leading={<RowIcon name="lock" />}
            trailing={<Icon name="forward" size={20} color={colors.inkFaint} />}
            onPress={() => onOpen(item.id)}
            testID={`home-flow-${item.id}`}
          />
        </Fragment>
      ))}
    </Section>
  );
}
