import React from 'react';
import {StyleSheet, Text, View, type TextStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {settingsStorage} from '../lib/storage';
import {StyleSlider} from './PlayerControlStyleEditor';
import {ALTSTREAM_BORDERS, ALTSTREAM_COLORS} from './ui/altstreamTheme';

export type SubtitleQuickStyle = {
  fontSize: number;
  textOpacity: number;
  opacity: number;
  paddingBottom: number;
};

const PREVIEW_EIGHT_DIR: ReadonlyArray<readonly [number, number]> = [
  [-0.72, -0.72],
  [0, -1],
  [0.72, -0.72],
  [-1, 0],
  [1, 0],
  [-0.72, 0.72],
  [0, 1],
  [0.72, 0.72],
];

export const readSubtitleQuickStyle = (): SubtitleQuickStyle => ({
  fontSize: settingsStorage.getSubtitleFontSize(),
  textOpacity: settingsStorage.getSubtitleTextOpacity(),
  opacity: settingsStorage.getSubtitleOpacity(),
  paddingBottom: settingsStorage.getSubtitleBottomPadding(),
});

export default function PlayerSubtitleStyleEditor({
  value,
  color,
  onChange,
}: {
  value: SubtitleQuickStyle;
  color: string;
  onChange: (value: SubtitleQuickStyle) => void;
}) {
  const percent = (n: number) => `${Math.round(n * 100)}%`;
  const lineHeight = Math.round(value.fontSize * 1.25);
  const previewBaseStyle: TextStyle = {
    fontSize: value.fontSize,
    lineHeight,
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: false,
    maxWidth: '100%',
    textShadowColor: 'transparent',
    textShadowOffset: {width: 0, height: 0},
    textShadowRadius: 0,
  };

  return (
    <View>
      <Text style={{color: ALTSTREAM_COLORS.text.secondary, fontSize: 11}}>
        Changes apply automatically to this video and future playback.
      </Text>
      <View
        style={{
          height: 114,
          marginTop: 12,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: ALTSTREAM_BORDERS.subtleSlate,
          justifyContent: 'flex-end',
          alignItems: 'center',
          overflow: 'hidden',
          paddingHorizontal: 14,
          paddingBottom: Math.min(value.paddingBottom + 8, 60),
        }}>
        <LinearGradient
          colors={['#0F172A', '#1E293B', '#0B1120']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            maxWidth: '90%',
            backgroundColor: `rgba(0,0,0,${value.opacity})`,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 8,
          }}>
          <View style={{position: 'relative', maxWidth: '100%'}}>
            {PREVIEW_EIGHT_DIR.map(([dx, dy], idx) => (
              <Text
                key={idx}
                allowFontScaling={false}
                accessible={false}
                importantForAccessibility="no"
                style={[
                  StyleSheet.absoluteFill,
                  previewBaseStyle,
                  {
                    color: `rgba(0,0,0,${value.textOpacity})`,
                    transform: [
                      {translateX: Number((dx * 1.2).toFixed(2))},
                      {translateY: Number((dy * 1.2).toFixed(2))},
                    ],
                  },
                ]}>
                Subtitle preview
              </Text>
            ))}
            <Text
              allowFontScaling={false}
              style={[
                previewBaseStyle,
                {color: `rgba(255,255,255,${value.textOpacity})`},
              ]}>
              Subtitle preview
            </Text>
          </View>
        </View>
      </View>
      <StyleSlider
        label="Font size"
        value={value.fontSize}
        min={10}
        max={32}
        step={1}
        format={n => `${Math.round(n)} SP`}
        color={color}
        onChange={fontSize => onChange({...value, fontSize})}
      />
      <StyleSlider
        label="Text opacity"
        value={value.textOpacity}
        min={0.2}
        max={1}
        step={0.05}
        format={percent}
        color={color}
        onChange={textOpacity => onChange({...value, textOpacity})}
      />
      <StyleSlider
        label="Background opacity"
        value={value.opacity}
        min={0}
        max={1}
        step={0.05}
        format={percent}
        color={color}
        onChange={opacity => onChange({...value, opacity})}
      />
      <StyleSlider
        label="Bottom elevation"
        value={value.paddingBottom}
        min={0}
        max={80}
        step={1}
        format={n => `${Math.round(n)} dp`}
        color={color}
        onChange={paddingBottom => onChange({...value, paddingBottom})}
      />
    </View>
  );
}
