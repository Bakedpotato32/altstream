import React from 'react';
import {View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  FluidPressable,
  PrismGlassCard,
  haptics,
} from '../ui';
import AppText from '../ui/Text';
import {
  ALTSTREAM_COLORS,
  ALTSTREAM_GRADIENTS,
} from '../ui/altstreamTheme';
import useRollingUpdaterStore from '../../lib/services/rollingUpdater';

interface RollingUpdateBannerProps {
  compact?: boolean;
  style?: object;
}

export const RollingUpdateBanner: React.FC<RollingUpdateBannerProps> = ({
  compact = false,
  style,
}) => {
  const {
    availableBuild,
    dismissed,
    downloading,
    downloadProgress,
    dismissBanner,
    downloadAndInstall,
  } = useRollingUpdaterStore();

  if (!availableBuild || dismissed) {
    return null;
  }

  const sizeMb =
    availableBuild.assetSizeBytes > 0
      ? `${(availableBuild.assetSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : 'arm64-v8a';
  const pct = Math.round(downloadProgress * 100);

  return (
    <PrismGlassCard
      accent="sky"
      radius={22}
      elevation="sky"
      style={[{marginHorizontal: compact ? 0 : 14, marginBottom: 12}, style]}>
      <View style={{padding: 13, gap: 10}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
              borderWidth: 1,
              borderColor: 'rgba(14, 165, 233, 0.28)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="cellphone-arrow-down"
              size={20}
              color={ALTSTREAM_COLORS.accents.skyDeep}
            />
          </View>
          <View style={{flex: 1}}>
            <AppText
              role="labelLarge"
              style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
              New AltStream Build Ready
            </AppText>
            <AppText
              numberOfLines={1}
              role="bodySmall"
              style={{color: ALTSTREAM_COLORS.text.secondary}}>
              {availableBuild.title} • {sizeMb}
            </AppText>
          </View>
          <FluidPressable
            onPress={() => {
              haptics.lightTap();
              dismissBanner();
            }}
            hitSlop={8}
            sheenBorderRadius={14}
            accessibilityLabel="Dismiss update banner"
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: 'rgba(15, 23, 42, 0.06)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="close"
              size={16}
              color={ALTSTREAM_COLORS.text.secondary}
            />
          </FluidPressable>
        </View>

        {downloading ? (
          <View style={{gap: 6}}>
            <View
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: 'rgba(14, 165, 233, 0.16)',
                overflow: 'hidden',
              }}>
              <LinearGradient
                colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={{
                  height: '100%',
                  width: `${Math.max(6, pct)}%`,
                  borderRadius: 999,
                }}
              />
            </View>
            <AppText
              role="labelSmall"
              style={{color: ALTSTREAM_COLORS.accents.skyDeep, fontWeight: '700'}}>
              Downloading APK… {pct}%
            </AppText>
          </View>
        ) : (
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
            <FluidPressable
              onPress={() => {
                haptics.mediumImpact();
                void downloadAndInstall();
              }}
              sheenBorderRadius={999}
              containerStyle={{flex: 1}}
              style={{borderRadius: 999, overflow: 'hidden'}}>
              <LinearGradient
                colors={[...ALTSTREAM_GRADIENTS.ocean.colors]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={{
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}>
                  <MaterialCommunityIcons
                    name="download"
                    size={16}
                    color="#FFFFFF"
                  />
                <AppText
                  role="labelMedium"
                  style={{color: '#FFFFFF', fontWeight: '800'}}>
                  Download &amp; Install
                </AppText>
              </LinearGradient>
            </FluidPressable>
          </View>
        )}
      </View>
    </PrismGlassCard>
  );
};
