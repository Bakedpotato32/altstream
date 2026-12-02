import React from 'react';
import {Switch, Text, View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  SUBTITLE_ALIGNMENT_CHIPS,
  SUBTITLE_BG_COLOR_CHIPS,
  SUBTITLE_EDGE_COLOR_CHIPS,
  SUBTITLE_EDGE_STYLE_CHIPS,
  SUBTITLE_FONT_CHIPS,
  SUBTITLE_TEXT_COLOR_CHIPS,
  type SubtitlePreferences,
} from '../../lib/subtitles/style';
import {isTV} from '../../lib/tv';
import {TVFocusable} from '../tv';
import {BouncyPressable} from '../ui/BouncyPressable';
import {haptics} from '../ui/haptics';
import {MpvGlassSlider} from './MpvGlassSlider';
import {MPV_PALETTE, type MpvGlassTokens} from './mpvTheme';

interface MpvSubtitleCustomizerProps {
  prefs: SubtitlePreferences;
  tokens: MpvGlassTokens;
  onUpdatePrefs: (patch: Partial<SubtitlePreferences>) => void;
  onResetToMpvDefault: () => void;
}

const SectionHeader = ({
  title,
  accent,
}: {
  title: string;
  accent: string;
}) => (
  <Text
    style={{
      color: accent,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.0,
      marginTop: 4,
    }}>
    {title}
  </Text>
);

const SliderHeader = ({
  label,
  value,
  accent,
  tokens,
}: {
  label: string;
  value: string;
  accent: string;
  tokens: MpvGlassTokens;
}) => (
  <View
    style={{
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    }}>
    <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
      {label}
    </Text>
    <Text style={{color: accent, fontSize: 12, fontWeight: '800'}}>{value}</Text>
  </View>
);

const GlassChip = ({
  label,
  selected,
  accent,
  tokens,
  swatchColor,
  onPress,
}: {
  label: string;
  selected: boolean;
  accent: string;
  tokens: MpvGlassTokens;
  swatchColor?: string;
  onPress: () => void;
}) => {
  const chipStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: selected ? tokens.chipActiveBg : tokens.surfaceBg,
    borderWidth: 1,
    borderColor: selected ? accent : tokens.border,
  } as const;
  const content = (
    <>
      {swatchColor !== undefined && (
        <View
          style={{
            width: 11,
            height: 11,
            borderRadius: 6,
            backgroundColor:
              swatchColor === 'transparent' ? 'transparent' : swatchColor,
            borderWidth: 1.2,
            borderColor:
              swatchColor === 'transparent'
                ? tokens.textMuted
                : 'rgba(255,255,255,0.4)',
          }}
        />
      )}
      <Text
        style={{
          color: selected ? accent : tokens.textPrimary,
          fontSize: 11,
          fontWeight: selected ? '800' : '700',
        }}>
        {label}
      </Text>
    </>
  );

  if (isTV) {
    return (
      <TVFocusable
        registerScreenFocus={false}
        onPress={onPress}
        borderRadius={999}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={chipStyle}>
        {content}
      </TVFocusable>
    );
  }

  return (
    <BouncyPressable
      onPress={() => {
        haptics.softSelect();
        onPress();
      }}
      style={chipStyle}>
      {content}
    </BouncyPressable>
  );
};

const MiniToggle = ({
  label,
  value,
  accent,
  tokens,
  onValueChange,
}: {
  label: string;
  value: boolean;
  accent: string;
  tokens: MpvGlassTokens;
  onValueChange: (val: boolean) => void;
}) => {
  const rowStyle = {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: tokens.surfaceBg,
    borderWidth: 1,
    borderColor: value ? accent : tokens.border,
  } as const;

  if (isTV) {
    return (
      <TVFocusable
        registerScreenFocus={false}
        onPress={() => onValueChange(!value)}
        borderRadius={12}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{checked: value}}
        style={rowStyle}>
        <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
          {label}
        </Text>
        <View pointerEvents="none">
          <Switch
            value={value}
            focusable={false}
            trackColor={{false: tokens.trackBg, true: accent}}
            thumbColor="#FFFFFF"
          />
        </View>
      </TVFocusable>
    );
  }

  return (
    <View style={rowStyle}>
      <Text style={{color: tokens.textPrimary, fontSize: 12, fontWeight: '700'}}>
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={val => {
          haptics.softSelect();
          onValueChange(val);
        }}
        trackColor={{false: tokens.trackBg, true: accent}}
        thumbColor="#FFFFFF"
      />
    </View>
  );
};

export const MpvSubtitleCustomizer = ({
  prefs,
  tokens,
  onUpdatePrefs,
  onResetToMpvDefault,
}: MpvSubtitleCustomizerProps) => {
  const cardStyle = {
    borderRadius: 16,
    padding: 12,
    backgroundColor: tokens.chipBg,
    borderWidth: 1,
    borderColor: tokens.border,
    gap: 10,
  } as const;

  return (
    <View style={{gap: 10}}>
      {/* 1. TEXT & TYPOGRAPHY */}
      <SectionHeader title="TEXT & TYPOGRAPHY" accent={MPV_PALETTE.amber} />
      <View style={cardStyle}>
        <View>
          <SliderHeader
            label="Font Size"
            value={`${Math.round(prefs.fontSize)} px`}
            accent={MPV_PALETTE.amber}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.fontSize}
            min={12}
            max={44}
            step={1}
            accentColor={MPV_PALETTE.amber}
            secondaryColor={MPV_PALETTE.coral}
            tokens={tokens}
            onValueChange={fontSize => onUpdatePrefs({fontSize})}
          />
        </View>

        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Font Family
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
            {SUBTITLE_FONT_CHIPS.map(font => (
              <GlassChip
                key={font.id}
                label={font.label}
                selected={prefs.fontFamily === font.id}
                accent={MPV_PALETTE.amber}
                tokens={tokens}
                onPress={() => onUpdatePrefs({fontFamily: font.id})}
              />
            ))}
          </View>
        </View>

        <View style={{flexDirection: 'row', gap: 8}}>
          <MiniToggle
            label="Bold"
            value={prefs.bold}
            accent={MPV_PALETTE.amber}
            tokens={tokens}
            onValueChange={bold => onUpdatePrefs({bold})}
          />
          <MiniToggle
            label="Italic"
            value={prefs.italic}
            accent={MPV_PALETTE.cyan}
            tokens={tokens}
            onValueChange={italic => onUpdatePrefs({italic})}
          />
        </View>

        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Text Color
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
            {SUBTITLE_TEXT_COLOR_CHIPS.map(swatch => (
              <GlassChip
                key={swatch.hex}
                label={swatch.label}
                swatchColor={swatch.hex}
                selected={
                  prefs.textColor.toUpperCase() === swatch.hex.toUpperCase()
                }
                accent={swatch.hex}
                tokens={tokens}
                onPress={() => onUpdatePrefs({textColor: swatch.hex})}
              />
            ))}
          </View>
        </View>

        <View>
          <SliderHeader
            label="Text Opacity"
            value={`${Math.round(prefs.textOpacity * 100)}%`}
            accent={MPV_PALETTE.amber}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.textOpacity}
            min={0.5}
            max={1}
            step={0.05}
            accentColor={MPV_PALETTE.amber}
            secondaryColor={MPV_PALETTE.emerald}
            tokens={tokens}
            onValueChange={textOpacity => onUpdatePrefs({textOpacity})}
          />
        </View>
      </View>

      {/* 2. BORDERS / OUTLINE & DROP SHADOW */}
      <SectionHeader
        title="BORDERS, OUTLINE & DROP SHADOW"
        accent={MPV_PALETTE.coral}
      />
      <View style={cardStyle}>
        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Border / Outline Style
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
            {SUBTITLE_EDGE_STYLE_CHIPS.map(edge => (
              <GlassChip
                key={edge.id}
                label={edge.label}
                selected={prefs.edgeType === edge.id}
                accent={MPV_PALETTE.coral}
                tokens={tokens}
                onPress={() => onUpdatePrefs({edgeType: edge.id})}
              />
            ))}
          </View>
        </View>

        <View>
          <SliderHeader
            label="Border Thickness"
            value={`${Number(prefs.outlineWidth.toFixed(1))} px`}
            accent={MPV_PALETTE.coral}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.outlineWidth}
            min={0}
            max={5}
            step={0.5}
            accentColor={MPV_PALETTE.coral}
            secondaryColor={MPV_PALETTE.amber}
            tokens={tokens}
            onValueChange={outlineWidth => onUpdatePrefs({outlineWidth})}
          />
        </View>

        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Border / Outline Color
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
            {SUBTITLE_EDGE_COLOR_CHIPS.map(swatch => (
              <GlassChip
                key={swatch.hex}
                label={swatch.label}
                swatchColor={swatch.hex}
                selected={
                  prefs.edgeColor.toUpperCase() === swatch.hex.toUpperCase()
                }
                accent={MPV_PALETTE.coral}
                tokens={tokens}
                onPress={() => onUpdatePrefs({edgeColor: swatch.hex})}
              />
            ))}
          </View>
        </View>

        <View>
          <SliderHeader
            label="Shadow Blur / Intensity"
            value={`${Math.round(prefs.shadowBlur)}`}
            accent={MPV_PALETTE.coral}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.shadowBlur}
            min={0}
            max={10}
            step={1}
            accentColor={MPV_PALETTE.coral}
            secondaryColor={MPV_PALETTE.sky}
            tokens={tokens}
            onValueChange={shadowBlur => onUpdatePrefs({shadowBlur})}
          />
        </View>
      </View>

      {/* 3. POSITION, ALIGNMENT & SPACING */}
      <SectionHeader
        title="POSITION, ALIGNMENT & SPACING"
        accent={MPV_PALETTE.sky}
      />
      <View style={cardStyle}>
        <View>
          <SliderHeader
            label="Vertical Position (Bottom Margin)"
            value={`${Math.round(prefs.bottomMarginPct)}%`}
            accent={MPV_PALETTE.sky}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.bottomMarginPct}
            min={0}
            max={35}
            step={1}
            accentColor={MPV_PALETTE.sky}
            secondaryColor={MPV_PALETTE.emerald}
            tokens={tokens}
            onValueChange={bottomMarginPct => onUpdatePrefs({bottomMarginPct})}
          />
        </View>

        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Horizontal Alignment
          </Text>
          <View style={{flexDirection: 'row', gap: 7}}>
            {SUBTITLE_ALIGNMENT_CHIPS.map(item => (
              <GlassChip
                key={item.id}
                label={item.label}
                selected={prefs.alignment === item.id}
                accent={MPV_PALETTE.sky}
                tokens={tokens}
                onPress={() => onUpdatePrefs({alignment: item.id})}
              />
            ))}
          </View>
        </View>

        <View>
          <SliderHeader
            label="Line Height / Spacing"
            value={`${prefs.lineHeight.toFixed(2)}×`}
            accent={MPV_PALETTE.sky}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.lineHeight}
            min={1.0}
            max={1.6}
            step={0.05}
            accentColor={MPV_PALETTE.sky}
            secondaryColor={MPV_PALETTE.cyan}
            tokens={tokens}
            onValueChange={lineHeight => onUpdatePrefs({lineHeight})}
          />
        </View>

        <View>
          <SliderHeader
            label="Max Width"
            value={`${Math.round(prefs.maxWidthPct)}%`}
            accent={MPV_PALETTE.sky}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.maxWidthPct}
            min={60}
            max={100}
            step={5}
            accentColor={MPV_PALETTE.sky}
            secondaryColor={MPV_PALETTE.amber}
            tokens={tokens}
            onValueChange={maxWidthPct => onUpdatePrefs({maxWidthPct})}
          />
        </View>
      </View>

      {/* 4. BACKGROUND BOX & RESET */}
      <SectionHeader
        title="BACKGROUND BOX & DEFAULTS"
        accent={MPV_PALETTE.emerald}
      />
      <View style={cardStyle}>
        <View>
          <Text
            style={{
              color: tokens.textPrimary,
              fontSize: 12,
              fontWeight: '700',
              marginBottom: 7,
            }}>
            Background Box Color
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 7}}>
            {SUBTITLE_BG_COLOR_CHIPS.map(item => (
              <GlassChip
                key={item.color}
                label={item.label}
                swatchColor={item.color}
                selected={
                  prefs.backgroundColor.toLowerCase() ===
                  item.color.toLowerCase()
                }
                accent={MPV_PALETTE.emerald}
                tokens={tokens}
                onPress={() => onUpdatePrefs({backgroundColor: item.color})}
              />
            ))}
          </View>
        </View>

        <View>
          <SliderHeader
            label="Background Opacity"
            value={`${Math.round(prefs.backgroundOpacity * 100)}%`}
            accent={MPV_PALETTE.emerald}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.backgroundOpacity}
            min={0}
            max={1}
            step={0.05}
            accentColor={MPV_PALETTE.emerald}
            secondaryColor={MPV_PALETTE.sky}
            tokens={tokens}
            onValueChange={backgroundOpacity =>
              onUpdatePrefs({backgroundOpacity})
            }
          />
        </View>

        <View>
          <SliderHeader
            label="Background Corner Radius"
            value={`${Math.round(prefs.backgroundRadius)} px`}
            accent={MPV_PALETTE.emerald}
            tokens={tokens}
          />
          <MpvGlassSlider
            value={prefs.backgroundRadius}
            min={0}
            max={16}
            step={1}
            accentColor={MPV_PALETTE.emerald}
            secondaryColor={MPV_PALETTE.cyan}
            tokens={tokens}
            onValueChange={backgroundRadius =>
              onUpdatePrefs({backgroundRadius})
            }
          />
        </View>

        {isTV ? (
          <TVFocusable
            registerScreenFocus={false}
            onPress={onResetToMpvDefault}
            borderRadius={14}
            accessibilityRole="button"
            accessibilityLabel="Reset to MPV Default"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 11,
              borderRadius: 14,
              backgroundColor: 'rgba(14, 165, 233, 0.14)',
              borderWidth: 1,
              borderColor: MPV_PALETTE.sky,
              marginTop: 2,
            }}>
            <Ionicons name="refresh" size={15} color={MPV_PALETTE.sky} />
            <Text
              style={{
                color: MPV_PALETTE.sky,
                fontSize: 12,
                fontWeight: '800',
              }}>
              Reset to MPV Default
            </Text>
          </TVFocusable>
        ) : (
          <BouncyPressable
            onPress={() => {
              haptics.bouncySuccess();
              onResetToMpvDefault();
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 11,
              borderRadius: 14,
              backgroundColor: 'rgba(14, 165, 233, 0.14)',
              borderWidth: 1,
              borderColor: MPV_PALETTE.sky,
              marginTop: 2,
            }}>
            <Ionicons name="refresh" size={15} color={MPV_PALETTE.sky} />
            <Text
              style={{
                color: MPV_PALETTE.sky,
                fontSize: 12,
                fontWeight: '800',
              }}>
              Reset to MPV Default
            </Text>
          </BouncyPressable>
        )}
      </View>
    </View>
  );
};
