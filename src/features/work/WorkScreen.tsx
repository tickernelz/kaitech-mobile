import { useRouter, type Href } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "../../auth/session";
import { useCapsulePadding } from "../../layout/capsuleRoom";
import { useTabBarSpace } from "../../layout/tabBar";
import { readableWidth } from "../../layout/windowClass";
import { SearchButton, SettingsButton } from "../../ui/SearchButton";
import { radius, space, stroke, useTheme } from "../../theme";
import { TopAppBar } from "../../ui/AppBar";
import { Icon, type IconName } from "../../ui/icons";
import { Pressable } from "../../ui/Pressable";
import { Text } from "../../ui/Text";
import { useRecording } from "../mom/recorder";
import { useUploads } from "../mom/uploads";
import { useResource } from "../../api/resource";
import { readProgrammes } from "../discovery/programmes";
import { useLastProgramme } from "../discovery/store";

type Module = {
  key: string;
  icon: IconName;
  label: string;
  href: Href;
  badge?: number;
};

function Tile({ module }: { module: Module }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={module.label}
      onPress={() => router.push(module.href)}
      style={styles.tile}
      testID={`work-${module.key}`}
    >
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.glyph,
              {
                backgroundColor: pressed
                  ? colors.primaryPressed
                  : colors.select,
              },
            ]}
          >
            <Icon name={module.icon} color={colors.selectInk} />
            {module.badge ? (
              <View style={[styles.badge, { backgroundColor: colors.danger }]}>
                <Text variant="label" tone="onDanger">
                  {module.badge > 9 ? "9+" : module.badge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            variant="label"
            numberOfLines={2}
            maxFontSizeMultiplier={1.3}
            style={styles.label}
          >
            {module.label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Group({ title, modules }: { title: string; modules: Module[] }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.group,
        { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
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
  const uploads = useUploads(active?.id ?? null);
  const running =
    uploads.filter(
      (one) =>
        one.state === "sending" ||
        one.state === "queued" ||
        one.state === "waiting",
    ).length + (recordingHere ? 1 : 0);
  const listBottom = useCapsulePadding(space.xxl + useTabBarSpace());
  const meetings: Module[] = [
    {
      key: "record",
      icon: "mic",
      label: t("work.record"),
      href: recordingHere ? "/mom/record" : "/mom/new",
    },
    { key: "mom", icon: "minutes", label: t("work.mom"), href: "/mom" },
    {
      key: "recordings",
      icon: "wave",
      label: t("work.recordings"),
      href: "/mom/list/recordings",
      badge: running,
    },
  ];
  const programmes = useResource(
    "discovery.programmes",
    readProgrammes,
    60_000,
    true,
  );
  const last = useLastProgramme(active?.id ?? null);
  const programme =
    (programmes.data ?? []).find((row) => row.id === last)?.id ??
    programmes.data?.[0]?.id ??
    null;
  const data: Module[] = [
    {
      key: "discovery",
      icon: "compass",
      label: t("work.discovery"),
      href: "/discovery",
    },
    ...(programme
      ? [
          {
            key: "documents",
            icon: "doc" as const,
            label: t("work.documents"),
            href: {
              pathname: "/program/[id]/documents",
              params: { id: String(programme) },
            } as Href,
          },
        ]
      : []),
  ];
  return (
    <SafeAreaView
      edges={["right"]}
      style={[styles.fill, { backgroundColor: colors.canvas }]}
      testID="tab-work"
    >
      <TopAppBar
        title={t("tabs.work")}
        actions={
          <>
            <SearchButton />
            <SettingsButton />
          </>
        }
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: listBottom }]}
        showsVerticalScrollIndicator={false}
        testID="work-hub"
      >
        <Group title={t("work.meetings")} modules={meetings} />
        <Group title={t("work.filesAndData")} modules={data} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.lg,
    width: "100%",
    maxWidth: readableWidth,
    alignSelf: "center",
  },
  group: {
    borderRadius: radius.card,
    borderWidth: stroke.thin,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    gap: space.lg,
  },
  tiles: { flexDirection: "row", flexWrap: "wrap", rowGap: space.xl },
  tile: {
    width: "25%",
    minHeight: 72,
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.xs,
  },
  glyph: {
    width: 40,
    height: 40,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xs,
  },
  label: { textAlign: "center" },
});
