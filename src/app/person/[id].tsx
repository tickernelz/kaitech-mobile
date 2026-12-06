import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useResource } from '../../api/resource';
import { useSession } from '../../auth/session';
import { useCan } from '../../auth/useAccess';
import { startCall } from '../../features/call/call';
import { Avatar } from '../../features/chat/ui/Avatar';
import { idParam } from '../../features/discovery/params';
import { chatWith, openChat, personCard, type Presence } from '../../features/people/card';
import { radius, space, stroke, useTheme } from '../../theme';
import { ActionSheet } from '../../ui/ActionSheet';
import { useAlive } from '../../ui/useAlive';
import { Chip, StateView, useErrorText } from '../../ui/Blocks';
import { DialogLayer } from '../../ui/Dialog';
import { IconButton } from '../../ui/IconButton';
import { Icon, type IconName } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { PushHeader } from '../../ui/PushHeader';
import { Screen } from '../../ui/Screen';
import { Text } from '../../ui/Text';

export default function PersonRoute() {
  return (
    <>
      <PersonScreen />
      <DialogLayer />
    </>
  );
}

const presenceTone: Record<Presence, 'ok' | 'warn' | 'danger' | 'neutral'> = { online: 'ok', away: 'warn', busy: 'danger', offline: 'neutral' };

export function PersonScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alive = useAlive();
  const { active } = useSession();
  const team = useCan('team');
  const errorText = useErrorText();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const partnerId = idParam(params.id);
  const card = useResource(partnerId ? `person.${partnerId}` : null, (account) => personCard(account, partnerId as number), 60_000);
  const [busy, setBusy] = useState<'message' | 'call' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  if (!active || !partnerId) return null;
  const person = card.data;
  const name = person?.name || params.name || '';
  const self = person?.partnerId === active.partnerId;
  const reachable = !!person && !self && !person.external;
  const web = !!active.partnerId && !!person && !person.external;

  const run = async (kind: 'message' | 'call') => {
    if (busy) return;
    setBusy(kind);
    setFailed(null);
    try {
      const channel = await (team ? chatWith : openChat)(active, partnerId);
      if (!alive()) return;
      if (kind === 'call') {
        router.push({ pathname: '/call/[id]', params: { id: String(channel) } });
        void startCall({ channelId: channel, channelName: name });
      } else {
        router.dismissAll();
        router.navigate({ pathname: '/', params: { channel: String(channel) } });
      }
    } catch (error) {
      setFailed(errorText(error));
    } finally {
      setBusy(null);
    }
  };

  const actions: { key: 'message' | 'call' | 'email'; icon: IconName; label: string; onPress: () => void }[] = [];
  if (reachable) actions.push({ key: 'message', icon: 'chat', label: t('person.chat'), onPress: () => void run('message') });
  if (reachable && team) actions.push({ key: 'call', icon: 'phone', label: t('person.call'), onPress: () => void run('call') });
  if (person?.email) actions.push({ key: 'email', icon: 'mail', label: t('person.email'), onPress: () => void Linking.openURL(`mailto:${person.email}`) });

  const facts = person
    ? [
        { key: 'title', label: t('person.jobTitle'), value: person.title, onPress: undefined },
        { key: 'company', label: t('person.company'), value: person.company, onPress: undefined },
        { key: 'email', label: t('person.email'), value: person.email, onPress: () => void Linking.openURL(`mailto:${person.email}`) },
        { key: 'phone', label: t('person.phone'), value: person.phone, onPress: () => void Linking.openURL(`tel:${person.phone}`) },
      ].filter((fact) => fact.value)
    : [];
  const meta = person ? [person.title, person.company].filter(Boolean).join(' · ') : '';

  return (
    <Screen
      scroll
      testID="person-screen"
      contentStyle={styles.content}
      header={<PushHeader title={t('person.title')} actions={web ? <IconButton icon="moreVertical" label={t('person.more')} onPress={() => setMenu(true)} testID="person-more" /> : undefined} />}>
      <View style={styles.head} testID="person-head">
        <Avatar name={name} seed={partnerId} partnerId={partnerId} size={72} />
        <Text variant="hero" style={styles.center} accessibilityRole="header" testID="person-name">
          {name}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="inkSoft" style={styles.center} testID="person-meta">
            {meta}
          </Text>
        ) : null}
        {person ? (
          <View testID={`person-presence-${person.presence}`}>
            <Chip label={t(`person.presence.${person.presence}`)} tone={presenceTone[person.presence]} />
          </View>
        ) : null}
        {person?.status ? (
          <Text variant="callout" style={styles.center} testID="person-status">
            {person.status}
          </Text>
        ) : null}
      </View>
      {!person ? (
        <StateView loading={card.loading} error={card.error} empty={{ title: t('person.missing'), icon: 'people' }} onRetry={() => void card.refresh()} testID="person" />
      ) : (
        <>
          {actions.length ? (
            <View style={styles.actions} testID="person-actions">
              {actions.map((action) => (
                <Pressable
                  key={action.key}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  accessibilityState={{ busy: busy === action.key }}
                  onPress={action.onPress}
                  style={styles.action}
                  testID={`person-${action.key}`}>
                  <View style={[styles.tile, { backgroundColor: colors.select }]} testID={`person-${action.key}-tile`}>
                    <Icon name={action.icon} size={22} color={colors.selectInk} />
                  </View>
                  <Text variant="footnote" tone="inkSoft" numberOfLines={2} style={styles.center}>
                    {action.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {failed ? (
            <Text variant="footnote" tone="dangerInk" accessibilityLiveRegion="polite" testID="person-failed">
              {failed}
            </Text>
          ) : null}
          {facts.length ? (
            <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.line }]} testID="person-facts">
              {facts.map((fact, index) => (
                <View key={fact.key}>
                  {index ? <View style={[styles.rule, { backgroundColor: colors.line }]} testID="person-rule" /> : null}
                  <Pressable
                    accessibilityRole={fact.onPress ? 'link' : undefined}
                    accessibilityLabel={`${fact.label}, ${fact.value}`}
                    disabled={!fact.onPress}
                    onPress={fact.onPress}
                    style={({ pressed }) => [styles.fact, pressed && { backgroundColor: colors.surface2 }]}
                    testID={`person-${fact.key}-row`}>
                    <Text variant="callout" tone="inkSoft">
                      {fact.label}
                    </Text>
                    <Text variant="button" tone={fact.onPress ? 'link' : 'ink'} style={styles.value}>
                      {fact.value}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
      {menu ? (
        <ActionSheet
          title={name}
          actions={[{ key: 'web', icon: 'external', label: t('person.viewProfile'), onPress: () => void Linking.openURL(`${active.origin}/odoo/res.partner/${partnerId}`) }]}
          onClose={() => setMenu(false)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md, gap: space.x14 },
  head: { alignItems: 'center', gap: space.x6 },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row' },
  action: { flex: 1, alignItems: 'center', gap: space.xs, minHeight: 70 },
  tile: { width: 48, height: 48, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radius.card, borderWidth: stroke.thin, overflow: 'hidden' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.x10, paddingHorizontal: space.x14 },
  value: { flex: 1, textAlign: 'right' },
  rule: { height: stroke.thin, marginLeft: space.x14 },
});
