import { useTranslation } from 'react-i18next';
import { useCallback, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { radius, space, stroke, useTheme, type Colors } from '../../theme';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { laneById, type Box, type FlowDoc, type Layout, type Level, type Step } from './model';
import { FlowViewport, type ZoomRequest } from './canvas/FlowViewport';
import { arrowHead, diamondPoints, labelAnchor, labelBox, place, serverText, trim } from './canvas/geometry';
import { lineGap } from './canvas/textMetrics';

const face = Platform.select({ ios: { fontFamily: 'PlusJakartaSans-SemiBold' }, default: { fontFamily: 'Plus Jakarta Sans', fontWeight: '600' } }) as { fontFamily: string; fontWeight?: '600' };
const minTouch = 44;

type StepViewProps = { step: Step; layout: Layout; colors: Colors; selected: boolean; onPress: (step: Step) => void; editable: boolean; scale: number };

function shapeOf(box: Box): { pill: boolean; diamond: boolean } {
  return { pill: box.shape === 'pill', diamond: box.shape === 'diamond' };
}

function StepView({ step, layout, colors, selected, onPress, editable, scale }: StepViewProps) {
  const box = layout.boxes[String(step.id)];
  const placed = useMemo(() => (box ? place(box, step.kind, step.text || step.kind) : null), [box, step.kind, step.text]);
  if (!box || !placed) return null;
  const server = layout.schema === 2 && box.shape !== null;
  const drawn = server ? box : placed.drawn;
  const area = server ? box : placed.area;
  const lines = server ? (box.lines.length ? box.lines : [step.text || step.kind]) : placed.lines;
  const fontSize = server ? box.font : placed.fontSize;
  const lineH = server ? box.lineH : fontSize + lineGap;
  const small = server ? box.small : 10;
  const { pill, diamond } = shapeOf(box);
  const decision = server ? diamond : step.kind === 'decision';
  const terminal = server ? pill : step.kind === 'start' || step.kind === 'end';
  const strokeColor = selected ? colors.focus : decision ? colors.warnInk : colors.lineStrong;
  const touch = minTouch / Math.max(scale, 0.01);
  const hitW = Math.max(drawn.w, 120, touch);
  const hitH = Math.max(drawn.h, 88, touch);
  const hit = (hitW - drawn.w) / 2;
  const hitY = (hitH - drawn.h) / 2;
  const served = server ? serverText(box, Boolean(box.system || step.system)) : null;
  const top = served ? 0 : area.y + (area.h - (lines.length * lineH - (lineH - fontSize))) / 2;
  return (
    <G key={step.id}>
      {decision ? (
        <Path d={diamondPoints(drawn)} fill={selected ? colors.select : colors.surface} stroke={strokeColor} strokeWidth={selected ? 2 : 1.2} onPress={() => onPress(step)} />
      ) : (
        <Rect
          x={drawn.x}
          y={drawn.y}
          width={drawn.w}
          height={drawn.h}
          rx={terminal ? drawn.h / 2 : 10}
          fill={selected ? colors.select : colors.surface}
          stroke={strokeColor}
          strokeWidth={selected ? 2 : 1.2}
          onPress={() => onPress(step)}
        />
      )}
      {hit > 0 || hitY > 0 ? (
        <Rect x={drawn.x - hit} y={drawn.y - hitY} width={hitW} height={hitH} rx={12} fill={colors.canvas} fillOpacity={0} onPress={() => onPress(step)} />
      ) : null}
      <SvgText x={served ? served.no.x : drawn.x + 12} y={served ? served.no.y : drawn.y + 17} fontSize={small} fill={colors.inkFaint} {...(server ? {} : face)}>
        {server ? box.no : step.no === null ? '' : String(step.no)}
      </SvgText>
      {lines.map((line, index) => (
        <SvgText
          key={index}
          x={served ? served.line(index).x : drawn.x + drawn.w / 2}
          y={served ? served.line(index).y : top + index * lineH + fontSize * 0.72}
          fontSize={fontSize}
          fill={colors.ink}
          textAnchor={served ? served.line(index).anchor : 'middle'}
          {...(server ? {} : face)}>
          {line}
        </SvgText>
      ))}
      {step.system || box.system ? (
        <SvgText x={served ? served.system.x : drawn.x + drawn.w / 2} y={served ? served.system.y : drawn.y + drawn.h - 8} fontSize={small} fill={colors.inkSoft} textAnchor={served ? served.system.anchor : 'middle'} {...(server ? {} : face)}>
          {server ? box.system : step.systemName || step.system}
        </SvgText>
      ) : null}
      {editable ? <Rect x={drawn.x + drawn.w - 7} y={drawn.y + drawn.h / 2 - 7} width={14} height={14} rx={7} fill={colors.primary} stroke={colors.surface} strokeWidth={2} /> : null}
    </G>
  );
}

function EdgeView({ edge, layout, colors, boxes }: { edge: Layout['edges'][number]; layout: Layout; colors: Colors; boxes: Record<string, Box> }) {
  if (edge.points.length < 2) return null;
  const from = boxes[String(edge.from)];
  const to = boxes[String(edge.to)];
  if (!from || !to) return null;
  const points = trim(edge.points, from, to);
  const d = points.map(([x, y], at) => (at === 0 ? 'M' : 'L') + x + ' ' + y).join(' ');
  const tip = points[points.length - 1];
  const before = points[points.length - 2];
  const server = layout.schema === 2 && edge.labelAt !== null && edge.labelW > 0 && edge.labelH > 0;
  const label = edge.label ? (server ? { x: edge.labelAt![0], y: edge.labelAt![1] - edge.labelH, w: edge.labelW, h: edge.labelH } : labelBox(edge.label, labelAnchor(points))) : null;
  return (
    <G>
      <Path d={d} fill="none" stroke={colors.edge} strokeWidth={1.4} strokeLinejoin="round" />
      <Path d={arrowHead(tip, before)} fill={colors.edge} />
      {label ? (
        <G>
          <Rect x={label.x} y={label.y} width={label.w} height={label.h} rx={radius.sm} fill={colors.surface} stroke={colors.line} strokeWidth={stroke.thin} />
          <SvgText
            x={server ? label.x : label.x + label.w / 2}
            y={server ? label.y + label.h - 4 : label.y + label.h - 7}
            fontSize={11}
            fill={colors.inkSoft}
            textAnchor={server ? 'start' : 'middle'}
            {...(server ? {} : face)}>
            {edge.label}
          </SvgText>
        </G>
      ) : null}
    </G>
  );
}

function LaneLegend({ doc, layout, colors }: { doc: FlowDoc; layout: Layout; colors: Colors }) {
  const lanes = layout.lanes.map((band) => ({ ...band, lane: laneById(doc, band.id) }));
  if (lanes.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.legend} contentContainerStyle={styles.legendContent} testID="flow-lane-legend">
      {lanes.map((entry, index) => (
        <View key={entry.id} style={[styles.legendLane, { borderColor: colors.line, backgroundColor: index % 2 === 0 ? colors.canvas : colors.surface2 }]}>
          <Text variant="label">{entry.lane?.name ?? entry.id}</Text>
          {entry.lane?.role ? (
            <Text variant="footnote" tone="inkSoft">
              {entry.lane.role}
            </Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

export function FlowCanvas({
  doc,
  level,
  selectedId,
  onSelect,
  editable = false,
  testID,
}: {
  doc: FlowDoc;
  level: Level;
  selectedId: number | null;
  onSelect: (step: Step) => void;
  editable?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest>({ kind: 'fit', token: 0 });
  const [zoom, setZoom] = useState({ scale: 1, fit: 1 });
  const onZoom = useCallback((scale: number, fit: number) => setZoom({ scale, fit }), []);
  const layout = doc.layouts[level];
  const empty = !layout.width || !layout.height || Object.keys(layout.boxes).length === 0;
  const percent = Math.round((zoom.scale / zoom.fit) * 100);
  const headerW = layout.schema === 2 ? layout.headerW ?? 0 : 0;
  return (
    <View style={styles.fill} testID={testID}>
      {empty ? (
        <View style={styles.fallback} testID={testID ? testID + '-fallback' : undefined}>
          <Text variant="callout" tone="inkSoft">
            {level === 'swimlane' ? t('flow.canvasEmptySwimlane') : t('flow.canvasEmpty')}
          </Text>
        </View>
      ) : (
        <View style={styles.fill}>
          <LaneLegend doc={doc} layout={layout} colors={colors} />
          <View style={styles.canvas}>
            <FlowViewport width={layout.width} height={layout.height} zoomRequest={zoomRequest} onZoom={onZoom} testID={testID ? testID + '-viewport' : undefined}>
              <Svg width={layout.width} height={layout.height} viewBox={'0 0 ' + layout.width + ' ' + layout.height} accessible={false}>
                {layout.lanes.map((band, index) => (
                  <G key={band.id}>
                    <Rect x={0} y={band.y} width={layout.width} height={band.h} fill={index % 2 === 0 ? colors.canvas : colors.surface2} />
                    {headerW > 0 ? <Rect x={0} y={band.y} width={headerW} height={band.h} fill={index % 2 === 0 ? colors.canvas : colors.surface2} /> : null}
                    <Rect x={0} y={band.y} width={layout.width} height={stroke.thin} fill={colors.line} />
                    {headerW > 0 ? (
                      <SvgText x={12} y={band.y + 20} fontSize={12} fill={colors.inkSoft}>
                        {laneById(doc, band.id)?.name ?? band.id}
                      </SvgText>
                    ) : null}
                  </G>
                ))}
                {layout.edges.map((edge, index) => (
                  <EdgeView key={index} edge={edge} layout={layout} colors={colors} boxes={layout.boxes} />
                ))}
                {doc.steps.map((step) => (
                  <StepView key={step.id} step={step} layout={layout} colors={colors} selected={step.id === selectedId} onPress={onSelect} editable={editable} scale={zoom.scale} />
                ))}
              </Svg>
            </FlowViewport>
            <View style={styles.zoom}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('flow.canvasFit')}
                onPress={() => setZoomRequest((current) => ({ kind: 'fit', token: current.token + 1 }))}
                style={[styles.zoomButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
                testID={testID ? testID + '-fit' : undefined}>
                <Text variant="label">{t('flow.canvasFit')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setZoomRequest((current) => ({ kind: 'actual', token: current.token + 1 }))}
                style={[styles.zoomButton, { borderColor: colors.line, backgroundColor: colors.surface }]}
                testID={testID ? testID + '-actual' : undefined}>
                <Text variant="label">{percent}%</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  canvas: { flex: 1 },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  legend: { flexGrow: 0, maxHeight: 52, marginBottom: space.xs },
  legendContent: { paddingHorizontal: space.lg, gap: space.xs, flexDirection: 'row', alignItems: 'stretch' },
  legendLane: { borderRadius: radius.sm, borderWidth: stroke.thin, paddingHorizontal: space.sm, paddingVertical: space.xs, gap: space.x3 },
  zoom: { position: 'absolute', right: space.md, bottom: space.md, gap: space.xs, alignItems: 'flex-end' },
  zoomButton: { minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.sm, borderWidth: stroke.thin, alignItems: 'center', justifyContent: 'center' },
});
