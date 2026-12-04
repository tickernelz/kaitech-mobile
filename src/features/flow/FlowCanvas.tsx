import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { space, useTheme, type Colors } from '../../theme';
import { Text } from '../../ui/Text';
import { Zoomable } from '../chat/ui/media/Zoomable';
import { laneById, type FlowDoc, type Layout, type Level, type Step } from './model';

const minBoxText = 12;

function linesOf(text: string, width: number, fontSize: number): string[] {
  const perLine = Math.max(6, Math.floor((width - 12) / (fontSize * 0.58)));
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= perLine) line += ' ' + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function StepShape({ step, layout, colors, selected, onPress, editable }: { step: Step; layout: Layout; colors: Colors; selected: boolean; onPress: (step: Step) => void; editable: boolean }) {
  const box = layout.boxes[String(step.id)];
  if (!box) return null;
  const pill = step.kind === 'start' || step.kind === 'end';
  const decision = step.kind === 'decision';
  const fontSize = Math.max(minBoxText, Math.min(16, box.w / 9));
  const lines = linesOf(step.text || step.kind, box.w, fontSize);
  const stroke = selected ? colors.focus : decision ? colors.warnInk : colors.lineStrong;
  return (
    <G key={step.id}>
      <Rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx={pill ? box.h / 2 : decision ? 4 : 10}
        fill={selected ? colors.select : colors.surface}
        stroke={stroke}
        strokeWidth={selected ? 2.5 : 1.2}
        onPress={() => onPress(step)}
      />
      <SvgText x={box.x + 6} y={box.y + 14} fontSize={Math.max(10, fontSize - 2)} fontWeight="600" fill={colors.inkFaint}>
        {step.no === null ? '' : String(step.no)}
      </SvgText>
      {lines.map((line, index) => (
        <SvgText
          key={index}
          x={box.x + box.w / 2}
          y={box.y + box.h / 2 + fontSize * 0.35 + (index - (lines.length - 1) / 2) * (fontSize + 3) - 6}
          fontSize={fontSize}
          fontWeight={decision ? '600' : '400'}
          fill={colors.ink}
          textAnchor="middle">
          {line}
        </SvgText>
      ))}
      {step.system ? (
        <SvgText x={box.x + box.w / 2} y={box.y + box.h - 7} fontSize={Math.max(10, fontSize - 2)} fill={colors.inkSoft} textAnchor="middle">
          {step.systemName || step.system}
        </SvgText>
      ) : null}
      {editable ? <Circle cx={box.x + box.w} cy={box.y + box.h / 2} r={7} fill={colors.primary} stroke={colors.surface} strokeWidth={2} /> : null}
    </G>
  );
}

function Edges({ layout, colors }: { layout: Layout; colors: Colors }) {
  return (
    <G>
      {layout.edges.map((edge, index) => {
        if (edge.points.length < 2) return null;
        const d = edge.points.map(([x, y], at) => `${at === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
        const [endX, endY] = edge.points[edge.points.length - 1];
        const [prevX, prevY] = edge.points[edge.points.length - 2];
        const angle = Math.atan2(endY - prevY, endX - prevX);
        const tip = 8;
        const head = `M${endX} ${endY} L${endX - tip * Math.cos(angle - 0.4)} ${endY - tip * Math.sin(angle - 0.4)} L${endX - tip * Math.cos(angle + 0.4)} ${endY - tip * Math.sin(angle + 0.4)} Z`;
        return (
          <G key={index}>
            <Path d={d} fill="none" stroke={colors.edge} strokeWidth={1.3} strokeLinejoin="round" />
            <Path d={head} fill={colors.edge} />
            {edge.label ? (
              <SvgText x={endX} y={endY - 8} fontSize={11} fill={colors.inkSoft} textAnchor="middle">
                {edge.label}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </G>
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
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const layout = doc.layouts[level];
  const ratio = layout.width && layout.height ? layout.height / layout.width : 0;
  const fitWidth = Math.min(viewport.width || layout.width, layout.width || viewport.width);
  const fitHeight = ratio ? fitWidth * ratio : layout.height;
  const bars = layout.lanes.map((lane) => ({ ...lane, name: laneById(doc, lane.id)?.name ?? lane.id }));
  return (
    <View style={styles.fill} testID={testID} onLayout={(event) => setViewport({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}>
      {!layout.width || !layout.height || Object.keys(layout.boxes).length === 0 ? (
        <View style={styles.fallback} testID={testID ? `${testID}-fallback` : undefined}>
          <Text variant="callout" tone="inkSoft">
            {level === 'swimlane' ? t('flow.canvasEmptySwimlane') : t('flow.canvasEmpty')}
          </Text>
        </View>
      ) : (
        <View style={styles.center}>
          <Zoomable width={fitWidth} height={fitHeight} testID={testID ? `${testID}-zoom` : undefined}>
            <Svg width={fitWidth} height={fitHeight} viewBox={`0 0 ${layout.width} ${layout.height}`} accessible={false}>
              {bars.map((bar, index) => (
                <G key={bar.id}>
                  <Rect x={0} y={bar.y} width={layout.width} height={bar.h} fill={index % 2 === 0 ? colors.canvas : colors.surface} />
                  <Line x1={0} y1={bar.y} x2={layout.width} y2={bar.y} stroke={colors.line} strokeWidth={1} />
                  <SvgText x={10} y={bar.y + 18} fontSize={13} fontWeight="600" fill={colors.inkSoft}>
                    {bar.name}
                  </SvgText>
                </G>
              ))}
              <Edges layout={layout} colors={colors} />
              {doc.steps.map((step) => (
                <StepShape key={step.id} step={step} layout={layout} colors={colors} selected={step.id === selectedId} onPress={onSelect} editable={editable} />
              ))}
            </Svg>
          </Zoomable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
});
