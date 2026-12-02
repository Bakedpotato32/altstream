import React, {useEffect} from 'react';
import {View, type StyleProp, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export interface GlassShimmerBoxProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Pure Reanimated translucent light-glass shimmer placeholder rendered with layered Sky, Mint,
 * and neutral glass surfaces for Home Hero, Poster Rails, Search Grid, and Episode Cards.
 */
export const GlassShimmerBox: React.FC<GlassShimmerBoxProps> = ({
  width,
  height,
  borderRadius = 14,
  style,
}) => {
  const sweepWidth = typeof width === 'number' ? width : 220;
  const translateX = useSharedValue(-sweepWidth);

  useEffect(() => {
    translateX.value = -sweepWidth;
    translateX.value = withRepeat(
      withTiming(sweepWidth * 1.35, {
        duration: 1350,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      false,
    );
  }, [sweepWidth, translateX]);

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
          backgroundColor: 'rgba(255, 255, 255, 0.66)',
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.88)',
        },
        style,
      ]}>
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
            'rgba(224, 242, 254, 0.55)',
            'rgba(255, 255, 255, 0.85)',
            'rgba(209, 250, 229, 0.45)',
            'rgba(255, 255, 255, 0)',
          ]}
          start={{x: 0, y: 0.5}}
          end={{x: 1, y: 0.5}}
          style={{flex: 1}}
        />
      </Animated.View>
    </View>
  );
};

export const HeroGlassSkeleton: React.FC = () => (
  <View
    style={{
      height: 412,
      marginTop: 2,
      marginHorizontal: 16,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: 'rgba(248, 250, 252, 0.72)',
      borderWidth: 1.5,
      borderColor: 'rgba(255, 255, 255, 0.92)',
      justifyContent: 'space-between',
      padding: 16,
    }}>
    <LinearGradient
      colors={['rgba(224, 242, 254, 0.45)', 'rgba(209, 250, 229, 0.25)']}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={{position: 'absolute', inset: 0}}
    />
    <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
      <GlassShimmerBox width={88} height={26} borderRadius={999} />
      <GlassShimmerBox width={64} height={26} borderRadius={999} />
    </View>
    <View style={{alignItems: 'center', gap: 10, paddingBottom: 14}}>
      <GlassShimmerBox width={210} height={38} borderRadius={14} />
      <GlassShimmerBox width={130} height={14} borderRadius={7} />
      <View style={{flexDirection: 'row', gap: 8}}>
        <GlassShimmerBox width={68} height={24} borderRadius={999} />
        <GlassShimmerBox width={76} height={24} borderRadius={999} />
        <GlassShimmerBox width={62} height={24} borderRadius={999} />
      </View>
      <View style={{flexDirection: 'row', gap: 10, marginTop: 4}}>
        <GlassShimmerBox width={144} height={44} borderRadius={999} />
        <GlassShimmerBox width={84} height={44} borderRadius={999} />
      </View>
    </View>
  </View>
);

export const PosterRailGlassSkeleton: React.FC<{count?: number}> = ({
  count = 4,
}) => (
  <View style={{paddingVertical: 10, overflow: 'hidden'}}>
    <View style={{flexDirection: 'row', gap: 12, paddingHorizontal: 20}}>
      {Array.from({length: count}).map((_, idx) => (
        <View key={idx} style={{width: 124, gap: 8}}>
          <GlassShimmerBox width={124} height={186} borderRadius={18} />
          <GlassShimmerBox width={104} height={13} borderRadius={7} />
        </View>
      ))}
    </View>
  </View>
);

export const SearchGridGlassSkeleton: React.FC<{cardWidth: number}> = ({
  cardWidth,
}) => (
  <View
    style={{
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 11,
      paddingHorizontal: 16,
      paddingTop: 8,
    }}>
    {Array.from({length: 9}).map((_, idx) => (
      <View key={idx} style={{width: cardWidth, gap: 6, marginBottom: 4}}>
        <GlassShimmerBox
          width={cardWidth}
          height={Math.round(cardWidth * 1.5)}
          borderRadius={18}
        />
        <GlassShimmerBox
          width={Math.round(cardWidth * 0.78)}
          height={12}
          borderRadius={6}
        />
      </View>
    ))}
  </View>
);

export const EpisodeListGlassSkeleton: React.FC = () => (
  <View style={{gap: 10}}>
    {Array.from({length: 4}).map((_, idx) => (
      <View
        key={idx}
        style={{
          flexDirection: 'row',
          gap: 12,
          padding: 10,
          borderRadius: 18,
          backgroundColor: 'rgba(255, 255, 255, 0.56)',
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.85)',
          alignItems: 'center',
        }}>
        <GlassShimmerBox width={124} height={70} borderRadius={12} />
        <View style={{flex: 1, gap: 7}}>
          <GlassShimmerBox width={155} height={14} borderRadius={7} />
          <GlassShimmerBox width={90} height={11} borderRadius={6} />
          <GlassShimmerBox width="95%" height={11} borderRadius={6} />
        </View>
      </View>
    ))}
  </View>
);
