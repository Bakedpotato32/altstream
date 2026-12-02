import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {PRISM_CANVAS} from '../../theme/prismTheme';

export type AmbientMeshVariant = 'default' | 'warm' | 'mint' | 'sky' | 'coral';

export interface AmbientMeshBackgroundProps {
  variant?: AmbientMeshVariant;
  washColors?: [string, string, string];
  orbTopColor?: string;
  orbMidColor?: string;
  animated?: boolean;
}

/**
 * Dynamic Ambient Mesh Canvas ("AltStream Prism"):
 * Soft translucent light washes of Sky Blue (#E0F2FE), Mint Emerald (#D1FAE5),
 * Warm Peach/Orange (#FEF3C7), and Soft Coral (#FFE4E6) over #F8FAFC with
 * subtle slow Reanimated drift so every glass surface refracts real color.
 */
export const AmbientMeshBackground: React.FC<AmbientMeshBackgroundProps> = ({
  variant = 'default',
  washColors,
  orbTopColor,
  orbMidColor,
  animated = true,
}) => {
  const reducedMotion = useReducedMotion();
  const phaseA = useSharedValue(0);
  const phaseB = useSharedValue(0);

  useEffect(() => {
    if (!animated || reducedMotion) {
      phaseA.value = 0;
      phaseB.value = 0;
      return;
    }
    phaseA.value = withRepeat(
      withTiming(1, {duration: 14000, easing: Easing.inOut(Easing.sin)}),
      -1,
      true,
    );
    phaseB.value = withRepeat(
      withTiming(1, {duration: 18000, easing: Easing.inOut(Easing.sin)}),
      -1,
      true,
    );
  }, [animated, phaseA, phaseB, reducedMotion]);

  const orbTopStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: (phaseA.value - 0.5) * 26},
      {translateY: (phaseB.value - 0.5) * 18},
      {scale: 0.96 + phaseA.value * 0.08},
    ],
  }));

  const orbPeachStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: (0.5 - phaseB.value) * 24},
      {translateY: (phaseA.value - 0.5) * 22},
      {scale: 1.02 - phaseA.value * 0.06},
    ],
  }));

  const orbMintStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: (phaseB.value - 0.5) * 20},
      {translateY: (0.5 - phaseA.value) * 24},
      {scale: 0.98 + phaseB.value * 0.06},
    ],
  }));

  const orbCoralStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: (0.5 - phaseA.value) * 22},
      {translateY: (0.5 - phaseB.value) * 18},
    ],
  }));

  const baseColors =
    washColors ??
    (variant === 'warm'
      ? [PRISM_CANVAS.base, PRISM_CANVAS.peachWash, PRISM_CANVAS.skyWash]
      : variant === 'mint'
        ? ['#ECFDF5', PRISM_CANVAS.base, PRISM_CANVAS.skyWash]
        : variant === 'sky'
          ? [PRISM_CANVAS.skyWash, PRISM_CANVAS.base, PRISM_CANVAS.emeraldWash]
          : variant === 'coral'
            ? [PRISM_CANVAS.coralWash, PRISM_CANVAS.base, PRISM_CANVAS.peachWash]
            : ['#F0F9FF', PRISM_CANVAS.base, '#ECFDF5']);

  return (
    <View pointerEvents="none" style={styles.root}>
      <LinearGradient
        colors={baseColors}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />

      {/* Top-left Sky Blue wash (#E0F2FE) */}
      <Animated.View
        style={[
          styles.orb,
          styles.skyOrb,
          orbTopColor ? {backgroundColor: orbTopColor} : null,
          orbTopStyle,
        ]}>
        <LinearGradient
          colors={['rgba(224, 242, 254, 0.92)', 'rgba(224, 242, 254, 0)']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Top-right Warm Peach wash (#FEF3C7) */}
      <Animated.View style={[styles.orb, styles.peachOrb, orbPeachStyle]}>
        <LinearGradient
          colors={['rgba(254, 243, 199, 0.84)', 'rgba(254, 243, 199, 0)']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Mid-left Mint Emerald wash (#D1FAE5) */}
      <Animated.View
        style={[
          styles.orb,
          styles.mintOrb,
          orbMidColor ? {backgroundColor: orbMidColor} : null,
          orbMintStyle,
        ]}>
        <LinearGradient
          colors={['rgba(209, 250, 229, 0.84)', 'rgba(209, 250, 229, 0)']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Bottom-right Soft Coral + Sky glow (#FFE4E6 / #E0F2FE) */}
      <Animated.View style={[styles.orb, styles.coralOrb, orbCoralStyle]}>
        <LinearGradient
          colors={['rgba(255, 228, 230, 0.72)', 'rgba(224, 242, 254, 0.18)']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    backgroundColor: PRISM_CANVAS.base,
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
    overflow: 'hidden',
  },
  skyOrb: {
    top: -110,
    left: -90,
    width: 340,
    height: 340,
    backgroundColor: 'rgba(224, 242, 254, 0.78)',
  },
  peachOrb: {
    top: 30,
    right: -115,
    width: 310,
    height: 310,
    backgroundColor: 'rgba(254, 243, 199, 0.7)',
  },
  mintOrb: {
    top: '40%',
    left: -105,
    width: 325,
    height: 325,
    backgroundColor: 'rgba(209, 250, 229, 0.72)',
  },
  coralOrb: {
    bottom: -95,
    right: -85,
    width: 305,
    height: 305,
    backgroundColor: 'rgba(255, 228, 230, 0.65)',
  },
});

export default AmbientMeshBackground;
