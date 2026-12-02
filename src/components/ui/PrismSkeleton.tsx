import React, {useEffect} from 'react';
import {View, type StyleProp, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  PRISM_ACCENTS,
  PRISM_GLASS_LAYERS,
  PRISM_RADII,
} from '../../theme/prismTheme';

export interface PrismSkeletonBoxProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reanimated translucent light-glass shimmer placeholder block sweeping
 * Sky, White specular, and Mint highlights across a frosted container.
 */
export const PrismSkeletonBox: React.FC<PrismSkeletonBoxProps> = ({
  width,
  height,
  borderRadius = 14,
  style,
}) => {
  const reducedMotion = useReducedMotion();
  const sweepWidth = typeof width === 'number' ? width : 220;
  const translateX = useSharedValue(-sweepWidth);

  useEffect(() => {
    if (reducedMotion) {
      translateX.value = -sweepWidth;
      return;
    }
    translateX.value = -sweepWidth;
    translateX.value = withRepeat(
      withTiming(sweepWidth * 1.35, {
        duration: 1350,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      false,
    );
  }, [reducedMotion, sweepWidth, translateX]);

  const beamStyle = useAnimatedStyle(() => ({
    transform: [{translateX: translateX.value}],
  }));

  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          overflow: 'hidden',
          backgroundColor: PRISM_GLASS_LAYERS.translucentLight,
          borderWidth: 1,
          borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
        },
        style,
      ]}>
      {!reducedMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: Math.max(90, sweepWidth * 0.7),
            },
            beamStyle,
          ]}>
          <LinearGradient
            colors={[
              'rgba(255, 255, 255, 0)',
              'rgba(224, 242, 254, 0.62)',
              'rgba(255, 255, 255, 0.88)',
              'rgba(209, 250, 229, 0.48)',
              'rgba(255, 255, 255, 0)',
            ]}
            start={{x: 0, y: 0.5}}
            end={{x: 1, y: 0.5}}
            style={{flex: 1}}
          />
        </Animated.View>
      ) : null}
    </View>
  );
};

export const PrismHeroSkeleton: React.FC = () => (
  <View
    style={{
      height: 412,
      marginTop: 2,
      marginHorizontal: 16,
      borderRadius: PRISM_RADII.xl,
      overflow: 'hidden',
      backgroundColor: PRISM_GLASS_LAYERS.translucentBase,
      borderWidth: 1,
      borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
      justifyContent: 'space-between',
      padding: 16,
      ...PRISM_ACCENTS.sky.shadow,
    }}>
    <LinearGradient
      colors={['rgba(224, 242, 254, 0.48)', 'rgba(209, 250, 229, 0.28)']}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={{position: 'absolute', inset: 0}}
    />
    <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
      <PrismSkeletonBox width={88} height={26} borderRadius={999} />
      <PrismSkeletonBox width={64} height={26} borderRadius={999} />
    </View>
    <View style={{alignItems: 'center', gap: 10, paddingBottom: 14}}>
      <PrismSkeletonBox width={210} height={38} borderRadius={14} />
      <PrismSkeletonBox width={130} height={14} borderRadius={7} />
      <View style={{flexDirection: 'row', gap: 8}}>
        <PrismSkeletonBox width={68} height={24} borderRadius={999} />
        <PrismSkeletonBox width={76} height={24} borderRadius={999} />
        <PrismSkeletonBox width={62} height={24} borderRadius={999} />
      </View>
      <View style={{flexDirection: 'row', gap: 10, marginTop: 4}}>
        <PrismSkeletonBox width={144} height={44} borderRadius={999} />
        <PrismSkeletonBox width={84} height={44} borderRadius={999} />
      </View>
    </View>
  </View>
);

export const PrismPosterRailSkeleton: React.FC<{count?: number}> = ({
  count = 4,
}) => (
  <View style={{paddingVertical: 10, overflow: 'hidden'}}>
    <View style={{flexDirection: 'row', gap: 12, paddingHorizontal: 20}}>
      {Array.from({length: count}).map((_, idx) => (
        <View key={idx} style={{width: 124, gap: 8}}>
          <PrismSkeletonBox width={124} height={186} borderRadius={18} />
          <PrismSkeletonBox width={104} height={13} borderRadius={7} />
        </View>
      ))}
    </View>
  </View>
);

export const PrismPosterGridSkeleton: React.FC<{
  cardWidth?: number;
  count?: number;
}> = ({cardWidth = 108, count = 9}) => (
  <View
    style={{
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 11,
      paddingHorizontal: 16,
      paddingTop: 8,
    }}>
    {Array.from({length: count}).map((_, idx) => (
      <View key={idx} style={{width: cardWidth, gap: 6, marginBottom: 4}}>
        <PrismSkeletonBox
          width={cardWidth}
          height={Math.round(cardWidth * 1.5)}
          borderRadius={18}
        />
        <PrismSkeletonBox
          width={Math.round(cardWidth * 0.78)}
          height={12}
          borderRadius={6}
        />
      </View>
    ))}
  </View>
);

export const PrismEpisodeRowSkeleton: React.FC<{count?: number}> = ({
  count = 4,
}) => (
  <View style={{gap: 10}}>
    {Array.from({length: count}).map((_, idx) => (
      <View
        key={idx}
        style={{
          flexDirection: 'row',
          gap: 12,
          padding: 10,
          borderRadius: 18,
          backgroundColor: PRISM_GLASS_LAYERS.translucentLight,
          borderWidth: 1,
          borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
          alignItems: 'center',
        }}>
        <PrismSkeletonBox width={124} height={70} borderRadius={12} />
        <View style={{flex: 1, gap: 7}}>
          <PrismSkeletonBox width={155} height={14} borderRadius={7} />
          <PrismSkeletonBox width={90} height={11} borderRadius={6} />
          <PrismSkeletonBox width="95%" height={11} borderRadius={6} />
        </View>
      </View>
    ))}
  </View>
);

export const PrismSettingsCardSkeleton: React.FC<{rows?: number}> = ({
  rows = 3,
}) => (
  <View
    style={{
      borderRadius: PRISM_RADII.lg,
      padding: 14,
      gap: 12,
      backgroundColor: PRISM_GLASS_LAYERS.translucentBase,
      borderWidth: 1,
      borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
      ...PRISM_ACCENTS.neutral.shadow,
    }}>
    <PrismSkeletonBox width={132} height={13} borderRadius={6} />
    {Array.from({length: rows}).map((_, idx) => (
      <View
        key={idx}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 4,
        }}>
        <PrismSkeletonBox width={36} height={36} borderRadius={12} />
        <View style={{flex: 1, gap: 6}}>
          <PrismSkeletonBox width={150} height={13} borderRadius={6} />
          <PrismSkeletonBox width="82%" height={10} borderRadius={5} />
        </View>
        <PrismSkeletonBox width={40} height={22} borderRadius={999} />
      </View>
    ))}
  </View>
);

export type PrismSkeletonVariant =
  | 'hero'
  | 'posterGrid'
  | 'posterRail'
  | 'episodeRow'
  | 'settingsCard';

export interface PrismSkeletonProps {
  variant: PrismSkeletonVariant;
  count?: number;
  cardWidth?: number;
}

export const PrismSkeleton: React.FC<PrismSkeletonProps> = ({
  variant,
  count,
  cardWidth,
}) => {
  switch (variant) {
    case 'hero':
      return <PrismHeroSkeleton />;
    case 'posterGrid':
      return <PrismPosterGridSkeleton cardWidth={cardWidth} count={count} />;
    case 'posterRail':
      return <PrismPosterRailSkeleton count={count} />;
    case 'episodeRow':
      return <PrismEpisodeRowSkeleton count={count} />;
    case 'settingsCard':
      return <PrismSettingsCardSkeleton rows={count} />;
  }
};

export default PrismSkeleton;
