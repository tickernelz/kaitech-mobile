import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Overlay } from '../../ui/Overlay';
import { Pressable } from '../../ui/Pressable';
import { radius, space, useTheme } from '../../theme';
import type { IconName } from '../../ui/icons';
import { SearchField } from '../../ui/SearchField';
import { SheetHandle, SheetHead, SheetItem, SheetSection, sheetTop } from '../../ui/Sheet';
import { useBottomInset, useTopInset } from '../../ui/insets';

const searchFrom = 12;

export type MoreAction = { key: string; icon: IconName; label: string; detail?: string; onPress: () => void; tone?: 'danger' };

export type MoreGroup = { key: string; title?: string; actions: MoreAction[] };

export function MoreSheet({
  title,
  groups,
  onClose,
  footer,
  testID = 'mom-more-sheet',
}: {
  title: string;
  groups: MoreGroup[];
  onClose: () => void;
  footer?: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [typing, setTyping] = useState(false);
  const topInset = useTopInset(space.lg);
  const bottomInset = useBottomInset(space.lg);
  const total = groups.reduce((sum, group) => sum + group.actions.length, 0);
  const searchable = total > searchFrom;
  const said = query.trim().toLowerCase();
  const shown = groups
    .map((group) => (said ? { ...group, actions: group.actions.filter((action) => `${action.label} ${action.detail ?? ''}`.toLowerCase().includes(said)) } : group))
    .filter((group) => group.actions.length);
  return (
    <Overlay visible transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable
        style={[styles.scrim, typing && { justifyContent: 'flex-start', paddingTop: topInset }, { backgroundColor: colors.scrim }]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('mom.menu.close')}>
        <Pressable
          style={[
            styles.sheet,
            typing ? [styles.raised, { maxHeight: height * 0.42 }] : null,
            { backgroundColor: colors.surface, paddingBottom: typing ? space.sm : bottomInset },
          ]}
          onPress={() => undefined}
          accessible={false}
          accessibilityViewIsModal
          testID={testID}>
          <SheetHandle testID={`${testID}-handle`} />
          <SheetHead title={title} onClose={onClose} closeTestID={`${testID}-close`} titleTestID={`${testID}-title`} />
          {searchable ? (
            <View style={styles.search}>
              <SearchField
                label={t('mom.records.search')}
                value={query}
                onChangeText={setQuery}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                autoCorrect={false}
                testID={`${testID}-search`}
              />
            </View>
          ) : null}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {shown.map((group) => (
              <View key={group.key} style={styles.group}>
                {group.title ? <SheetSection title={group.title} /> : null}
                {group.actions.map((action) => (
                  <SheetItem
                    key={action.key}
                    icon={action.icon}
                    label={action.label}
                    detail={action.detail}
                    danger={action.tone === 'danger'}
                    onPress={() => {
                      onClose();
                      action.onPress();
                    }}
                    testID={`mom-more-${action.key}`}
                  />
                ))}
              </View>
            ))}
            {footer}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '85%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingTop: sheetTop, paddingHorizontal: space.lg },
  raised: { borderRadius: radius.sheet },
  search: { paddingHorizontal: space.sm, paddingBottom: space.sm },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: space.sm, paddingBottom: space.sm },
  group: { gap: space.xs },
});
