import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  findActiveSubtitleCues,
  type SubtitleCue,
} from '../../lib/subtitles/parser';
import {
  clampSubtitleOutlineWidth,
  hexWithOpacity,
  resolveRnSubtitleFontFamily,
  type SubtitlePreferences,
} from '../../lib/subtitles/style';
import {MPV_PALETTE, type MpvGlassTokens} from './mpvTheme';

export interface SubtitleSyncState {
  baseTimeSec: number;
  capturedAtMs: number;
  paused: boolean;
  rate: number;
}

// Normalize diagonal vectors (~0.72) so corners never bloat relative to cardinal offsets.
const EIGHT_DIRECTION_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-0.72, -0.72],
  [0, -1],
  [0.72, -0.72],
  [-1, 0],
  [1, 0],
  [-0.72, 0.72],
  [0, 1],
  [0.72, 0.72],
];

const NO_TEXT_SHADOW: TextStyle = {
  textShadowColor: 'transparent',
  textShadowOffset: {width: 0, height: 0},
  textShadowRadius: 0,
};

interface StyledSubtitleCueProps {
  text: string;
  prefs: SubtitlePreferences;
  fontScale?: number;
  italicCue?: boolean;
  boldCue?: boolean;
}

/**
 * Pure WYSIWYG subtitle cue box used both by the live playback overlay
 * and by the live preview cards in Drawer & Settings.
 */
export const StyledSubtitleCue = ({
  text,
  prefs,
  fontScale = 1,
  italicCue = false,
  boldCue = false,
}: StyledSubtitleCueProps) => {
  const effectiveFontSize = Math.max(10, Math.round(prefs.fontSize * fontScale));
  const computedLineHeight = Math.round(effectiveFontSize * prefs.lineHeight);
  const resolvedFontFamily = resolveRnSubtitleFontFamily(prefs.fontFamily);
  const fgColor = hexWithOpacity(prefs.textColor, prefs.textOpacity);
  const edgeHex = hexWithOpacity(prefs.edgeColor, prefs.textOpacity);

  const bgColor =
    prefs.backgroundColor === 'transparent' || prefs.backgroundOpacity <= 0
      ? 'transparent'
      : hexWithOpacity(prefs.backgroundColor, prefs.backgroundOpacity);

  const baseTextStyle: TextStyle = {
    fontSize: effectiveFontSize,
    lineHeight: computedLineHeight,
    fontFamily: resolvedFontFamily,
    fontWeight: prefs.bold || boldCue ? '800' : '500',
    fontStyle: prefs.italic || italicCue ? 'italic' : 'normal',
    letterSpacing: 0.15,
    textAlign: prefs.alignment,
    includeFontPadding: false,
    maxWidth: '100%',
  };

  const clampedOutline = clampSubtitleOutlineWidth(prefs.outlineWidth);
  const hasOutline =
    clampedOutline > 0 &&
    (prefs.edgeType === 'outline' || prefs.edgeType === 'heavyOutline');
  const outlineWeight = hasOutline
    ? Math.max(
        0.5,
        Math.min(2.0, Number((clampedOutline * 0.8 * fontScale).toFixed(2))),
      )
    : 0;
  const hasDropShadow =
    !hasOutline && (prefs.dropShadow || prefs.edgeType === 'dropShadow');

  let foregroundShadowStyle: TextStyle = NO_TEXT_SHADOW;
  if (hasDropShadow) {
    foregroundShadowStyle = {
      textShadowColor: edgeHex,
      textShadowOffset: {width: 1, height: 1.5},
      textShadowRadius: 0,
    };
  } else if (!hasOutline && prefs.edgeType === 'raised') {
    foregroundShadowStyle = {
      textShadowColor: edgeHex,
      textShadowOffset: {width: 0, height: 1},
      textShadowRadius: 0,
    };
  } else if (!hasOutline && prefs.edgeType === 'depressed') {
    foregroundShadowStyle = {
      textShadowColor: edgeHex,
      textShadowOffset: {width: 0, height: -1},
      textShadowRadius: 0,
    };
  }

  const alignSelf: 'flex-start' | 'center' | 'flex-end' =
    prefs.alignment === 'left'
      ? 'flex-start'
      : prefs.alignment === 'right'
        ? 'flex-end'
        : 'center';

  return (
    <View
      style={{
        maxWidth: `${prefs.maxWidthPct}%`,
        alignSelf,
        backgroundColor: bgColor,
        borderRadius: prefs.backgroundRadius,
        paddingHorizontal: prefs.backgroundOpacity > 0 && prefs.backgroundColor !== 'transparent' ? 12 : 4,
        paddingVertical: prefs.backgroundOpacity > 0 && prefs.backgroundColor !== 'transparent' ? 5 : 2,
      }}>
      <View style={{position: 'relative', maxWidth: '100%'}}>
        {hasOutline &&
          EIGHT_DIRECTION_OFFSETS.map(([dx, dy], idx) => (
            <Text
              key={idx}
              allowFontScaling={false}
              accessible={false}
              importantForAccessibility="no"
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                baseTextStyle,
                NO_TEXT_SHADOW,
                {
                  color: edgeHex,
                  transform: [
                    {translateX: Number((dx * outlineWeight).toFixed(2))},
                    {translateY: Number((dy * outlineWeight).toFixed(2))},
                  ],
                },
              ]}>
              {text}
            </Text>
          ))}
        <Text
          allowFontScaling={false}
          style={[baseTextStyle, foregroundShadowStyle, {color: fgColor}]}>
          {text}
        </Text>
      </View>
    </View>
  );
};

interface MpvSubtitlePreviewCardProps {
  prefs: SubtitlePreferences;
  tokens?: MpvGlassTokens;
  sampleText?: string;
}

/**
 * Compact live preview stage placed at the top of the Subtitles panel.
 */
export const MpvSubtitlePreviewCard = ({
  prefs,
  tokens,
  sampleText = 'This is how your subtitles will look ✨',
}: MpvSubtitlePreviewCardProps) => {
  const bottomOffset = Math.round((prefs.bottomMarginPct / 100) * 68) + 8;
  const horizontalAlign =
    prefs.alignment === 'left'
      ? 'flex-start'
      : prefs.alignment === 'right'
        ? 'flex-end'
        : 'center';

  return (
    <View
      style={{
        minHeight: 118,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: '#0B1120',
        borderWidth: 1,
        borderColor: tokens ? tokens.border : 'rgba(255, 255, 255, 0.14)',
        paddingHorizontal: 10,
        paddingTop: 28,
        paddingBottom: bottomOffset,
        justifyContent: 'flex-end',
        alignItems: horizontalAlign,
      }}>
      <LinearGradient
        colors={['#0F172A', '#1E293B', '#090D16']}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['rgba(14, 165, 233, 0.14)', 'rgba(245, 158, 11, 0.08)', 'transparent']}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />

      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 8,
          left: 10,
          right: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
        <Text
          style={{
            color: MPV_PALETTE.amber,
            fontSize: 10,
            fontWeight: '800',
            letterSpacing: 0.7,
          }}>
          LIVE PREVIEW
        </Text>
        <Text
          style={{
            color: 'rgba(226, 232, 240, 0.72)',
            fontSize: 10,
            fontWeight: '700',
          }}>
          {Math.round(prefs.fontSize)}px · {prefs.bottomMarginPct}% pos
        </Text>
      </View>

      <StyledSubtitleCue
        text={sampleText}
        prefs={prefs}
        fontScale={0.78}
      />
    </View>
  );
};

interface MpvSubtitleOverlayProps {
  cues: SubtitleCue[];
  enabled: boolean;
  syncRef: React.MutableRefObject<SubtitleSyncState>;
  delayMs: number;
  prefs: SubtitlePreferences;
  hudVisible: boolean;
  viewportHeight: number;
  horizontalInset?: number;
}

/**
 * Synchronized custom React Native subtitle renderer for external/saved SRT & VTT
 * tracks. Only triggers a React state update when active cue text changes.
 */
export const MpvSubtitleOverlay = ({
  cues,
  enabled,
  syncRef,
  delayMs,
  prefs,
  hudVisible,
  viewportHeight,
  horizontalInset = 18,
}: MpvSubtitleOverlayProps) => {
  const [activeDisplay, setActiveDisplay] = useState<{
    key: string;
    text: string;
    italic: boolean;
    bold: boolean;
  } | null>(null);
  const lastKeyRef = useRef<string>('');

  useEffect(() => {
    if (!enabled || cues.length === 0) {
      if (lastKeyRef.current !== '') {
        lastKeyRef.current = '';
        setActiveDisplay(null);
      }
      return;
    }

    const evaluate = () => {
      const snap = syncRef.current;
      const elapsedSec = snap.paused
        ? 0
        : (Math.max(0, Date.now() - snap.capturedAtMs) / 1000) *
          (snap.rate > 0 ? snap.rate : 1);
      // Positive delay shows subtitles later -> look up earlier cue timestamp
      const effectiveTimeSec = snap.baseTimeSec + elapsedSec - delayMs / 1000;
      const hits = findActiveSubtitleCues(cues, effectiveTimeSec);

      if (hits.length === 0) {
        if (lastKeyRef.current !== '') {
          lastKeyRef.current = '';
          setActiveDisplay(null);
        }
        return;
      }

      const nextKey = hits.map(c => c.id).join('|');
      if (nextKey !== lastKeyRef.current) {
        lastKeyRef.current = nextKey;
        setActiveDisplay({
          key: nextKey,
          text: hits.map(c => c.text).join('\n'),
          italic: hits.every(c => Boolean(c.italic)),
          bold: hits.every(c => Boolean(c.bold)),
        });
      }
    };

    evaluate();
    const interval = setInterval(evaluate, 100);
    return () => clearInterval(interval);
  }, [cues, delayMs, enabled, syncRef]);

  const bottomMarginPx = useMemo(() => {
    const pctPx = Math.round(
      (prefs.bottomMarginPct / 100) * Math.max(280, viewportHeight),
    );
    return hudVisible ? Math.max(pctPx, 126) : Math.max(10, pctPx);
  }, [hudVisible, prefs.bottomMarginPct, viewportHeight]);

  if (!enabled || !activeDisplay?.text) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: horizontalInset,
        right: horizontalInset,
        bottom: bottomMarginPx,
        zIndex: 72,
        alignItems:
          prefs.alignment === 'left'
            ? 'flex-start'
            : prefs.alignment === 'right'
              ? 'flex-end'
              : 'center',
      }}>
      <StyledSubtitleCue
        text={activeDisplay.text}
        prefs={prefs}
        italicCue={activeDisplay.italic}
        boldCue={activeDisplay.bold}
      />
    </View>
  );
};
