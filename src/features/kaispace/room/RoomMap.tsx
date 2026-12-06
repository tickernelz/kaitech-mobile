import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { useTheme, type Colors } from '../../../theme';
import { useReduceMotion } from '../../../theme/reduceMotion';
import { AvatarDot } from './Avatar';
import { moveIntervalMs, runsOf, tileSize, type Player, type RoomMap as Map, type TileKind, type Zone } from './model';

export const cell = 28;
const scale = cell / tileSize;

function tileFill(kind: TileKind, colors: Colors): string | null {
  switch (kind) {
    case 'void':
      return null;
    case 'wall':
      return colors.edge;
    case 'desk':
    case 'chair':
      return colors.lineStrong;
    case 'door':
      return colors.okBand;
    case 'portal':
      return colors.infoBand;
    default:
      return colors.surface;
  }
}

function zoneTone(zone: Zone, colors: Colors): string {
  if (zone.kind === 'record') return colors.danger;
  if (zone.kind === 'access') return colors.warnInk;
  return colors.primary;
}

const Floor = memo(function Floor({ map, colors }: { map: Map; colors: Colors }) {
  const runs = useMemo(() => runsOf(map), [map]);
  const zones = [...map.shown, ...map.accessAreas];
  return (
    <Svg width={map.width * cell} height={map.height * cell} pointerEvents="none">
      {runs.map((run) => {
        const fill = tileFill(run.kind, colors);
        return fill ? <Rect key={`${run.x}.${run.y}`} x={run.x * cell} y={run.y * cell} width={run.length * cell} height={cell} fill={fill} /> : null;
      })}
      {map.furniture.map((piece, index) => (
        <Rect key={`f${index}`} x={piece.x * cell + 2} y={piece.y * cell + 2} width={piece.w * cell - 4} height={piece.h * cell - 4} rx={4} fill={colors.surface2} stroke={colors.lineStrong} strokeWidth={1} />
      ))}
      {zones.map((zone) => {
        const tone = zoneTone(zone, colors);
        return <Rect key={zone.id} x={zone.x * cell} y={zone.y * cell} width={zone.width * cell} height={zone.height * cell} rx={6} fill={tone} fillOpacity={0.08} stroke={tone} strokeOpacity={0.6} strokeWidth={1.5} />;
      })}
      {zones.map((zone) =>
        zone.name ? (
          <SvgText key={`l${zone.id}`} x={zone.x * cell + 6} y={zone.y * cell + 15} fontSize={12} fontWeight="600" fill={colors.inkSoft}>
            {zone.name}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
});

const Remote = memo(function Remote({ player, still }: { player: Player; still: boolean }) {
  const x = useSharedValue(player.x * scale);
  const y = useSharedValue(player.y * scale);
  useEffect(() => {
    const config = { duration: moveIntervalMs * 2, easing: Easing.linear };
    x.set(still ? player.x * scale : withTiming(player.x * scale, config));
    y.set(still ? player.y * scale : withTiming(player.y * scale, config));
  }, [player.x, player.y, still, x, y]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.pin, place]}>
      <AvatarDot name={player.name} color={player.color} hand={player.hand} testID={`kaispace-player-${player.id}`} />
    </Animated.View>
  );
}, sameRemote);

export function sameRemote(a: { player: Player; still: boolean }, b: { player: Player; still: boolean }): boolean {
  const p = a.player;
  const q = b.player;
  return a.still === b.still && p.x === q.x && p.y === q.y && p.name === q.name && p.color === q.color && p.hand === q.hand;
}

export function RoomMap({
  map,
  others,
  self,
  x,
  y,
  onTap,
  label,
}: {
  map: Map;
  others: Player[];
  self: Player | null;
  x: SharedValue<number>;
  y: SharedValue<number>;
  onTap: (x: number, y: number) => void;
  label: string;
}) {
  const { colors } = useTheme();
  const still = useReduceMotion();
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const wide = map.width * cell;
  const tall = map.height * cell;
  const offsetX = (view: number, at: number) => {
    'worklet';
    return wide <= view ? (view - wide) / 2 : Math.min(0, Math.max(view - wide, view / 2 - at * scale));
  };
  const offsetY = (view: number, at: number) => {
    'worklet';
    return tall <= view ? (view - tall) / 2 : Math.min(0, Math.max(view - tall, view / 2 - at * scale));
  };
  const camera = useAnimatedStyle(() => ({ transform: [{ translateX: offsetX(width.get(), x.get()) }, { translateY: offsetY(height.get(), y.get()) }] }));
  const mine = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * scale }, { translateY: y.get() * scale }] }));
  const tap = useTapGesture({
    maxDistance: 12,
    onDeactivate: (event) => {
      'worklet';
      if (event.canceled) return;
      const worldX = (event.x - offsetX(width.get(), x.get())) / scale;
      const worldY = (event.y - offsetY(height.get(), y.get())) / scale;
      scheduleOnRN(onTap, worldX, worldY);
    },
  });
  const layout = (event: LayoutChangeEvent) => {
    width.set(event.nativeEvent.layout.width);
    height.set(event.nativeEvent.layout.height);
  };
  return (
    <GestureDetector gesture={tap}>
      <View style={[styles.frame, { backgroundColor: colors.canvas }]} onLayout={layout} accessible accessibilityRole="image" accessibilityLabel={label} testID="kaispace-map">
        <Animated.View style={[{ width: wide, height: tall }, camera]}>
          <View style={StyleSheet.absoluteFill} renderToHardwareTextureAndroid pointerEvents="none">
            <Floor map={map} colors={colors} />
          </View>
          {others.map((player) => (
            <Remote key={player.id} player={player} still={still} />
          ))}
          {self ? (
            <Animated.View pointerEvents="none" style={[styles.pin, mine]}>
              <AvatarDot name={self.name} color={self.color} hand={self.hand} self testID="kaispace-self" />
            </Animated.View>
          ) : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: 'hidden' },
  pin: { position: 'absolute', left: 0, top: 0 },
});
