import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../../auth/session';
import { useCapsulePadding } from '../../layout/capsuleRoom';
import { useTabBarSpace } from '../../layout/tabBar';
import { readableWidth } from '../../layout/windowClass';
import { HeaderActions } from '../../screens/HeaderActions';
import { radius, space, useTheme } from '../../theme';
import { TopAppBar } from '../../ui/AppBar';
import { Icon, type IconName } from '../../ui/icons';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useRecording } from '../mom/recorder';

type Module = { key: string; icon: IconName; label: string; href: Href };

function Tile({ module }: { module: Module }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={module.label} onPress={() => router.push(module.href)} style={styles.tile} testID={`work-${module.key}`}>
      {({ pressed }) => (
        <>
          <View style={[styles.glyph, { backgroundColor: pressed ? colors.glass : colors.select }]}>
            <Icon name={module.icon} color={colors.selectInk} />
          </View>
          <Text variant="label" numberOfLines={2} maxFontSizeMultiplier={1.3} style={styles.label}>
            {module.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Group({ title, modules }: { title: string; modules: Module[] }) {
  return (
    <View style={styles.group}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.tiles}>
        {modules.map((module) => (
          <Tile key={module.key} module={module} />
        ))}
      </View>
    </View>
  );
}

export function WorkScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { active } = useSession();
  const recording = useRecording();
  const recordingHere = recording !== null && recording.account === active?.id;
  const listBottom = useCapsulePadding(space.xxl + useTabBarSpace());
  const meetings: Module[] = [
    { key: 'record', icon: 'mic', label: t('work.record'), href: recordingHere ? '/mom/record' : '/mom/new' },
    { key: 'mom', icon: 'minutes', label: t('work.mom'), href: '/mom' },
  ];
  const discovery: Module[] = [{ key: 'discovery', icon: 'compass', label: t('work.discovery'), href: '/discovery' }];
  return (
    <SafeAreaView edges={['right']} style={[styles.fill, { backgroundColor: colors.canvas }]} testID="tab-work">
      <TopAppBar title={t('tabs.work')} actions={<HeaderActions />} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: listBottom }]} showsVerticalScrollIndicator={false} testID="work-hub">
        <Group title={t('work.meetings')} modules={meetings} />
        <Group title={t('work.programmes')} modules={discovery} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl, width: '100%', maxWidth: readableWidth, alignSelf: 'center' },
  group: { gap: space.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  tile: { width: '25%', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, minHeight: 88 },
  glyph: { width: 56, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  label: { textAlign: 'center' },
});
