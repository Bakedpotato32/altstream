import React from 'react';
import {StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

export type AmbientCanvasVariant = 'default' | 'warm' | 'mint' | 'sky';

export interface AmbientCanvasProps {
  variant?: AmbientCanvasVariant;
  washColors?: [string, string, string];
  orbTopColor?: string;
  orbMidColor?: string;
}

/**
 * Luminous light mesh background (Sky Blue #E0F2FE, Mint Emerald #D1FAE5,
 * and Warm Peach #FEF3C7 over #F8FAFC) so frosted-glass cards visibly float
 * over color. Uses pure Views + LinearGradient with zero native blur.
 */
export const AmbientCanvas: React.FC<AmbientCanvasProps> = ({
  variant = 'default',
  washColors,
  orbTopColor,
  orbMidColor,
}) => {
  const baseColors =
    washColors ??
    (variant === 'warm'
      ? ['#F8FAFC', '#FEF3C7', '#E0F2FE']
      : variant === 'mint'
        ? ['#ECFDF5', '#F8FAFC', '#E0F2FE']
        : variant === 'sky'
          ? ['#E0F2FE', '#F8FAFC', '#D1FAE5']
          : ['#F0F9FF', '#F8FAFC', '#ECFDF5']);

  return (
    <View pointerEvents="none" style={styles.root}>
      <LinearGradient
        colors={baseColors}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      {/* Top-left wash */}
      <View
        style={[
          styles.orb,
          styles.skyOrb,
          orbTopColor ? {backgroundColor: orbTopColor} : null,
        ]}
      />
      {/* Top-right Warm Peach wash */}
      <View style={[styles.orb, styles.peachOrb]} />
      {/* Mid-right wash */}
      <View
        style={[
          styles.orb,
          styles.mintOrb,
          orbMidColor ? {backgroundColor: orbMidColor} : null,
        ]}
      />
      {/* Bottom-left soft Sky-Cyan wash above dock */}
      <View style={[styles.orb, styles.bottomSkyOrb]} />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  skyOrb: {
    top: -110,
    left: -90,
    width: 340,
    height: 340,
    backgroundColor: 'rgba(224, 242, 254, 0.85)',
  },
  peachOrb: {
    top: 40,
    right: -120,
    width: 310,
    height: 310,
    backgroundColor: 'rgba(254, 243, 199, 0.72)',
  },
  mintOrb: {
    top: '42%',
    left: -110,
    width: 320,
    height: 320,
    backgroundColor: 'rgba(209, 250, 229, 0.75)',
  },
  bottomSkyOrb: {
    bottom: -90,
    right: -80,
    width: 300,
    height: 300,
    backgroundColor: 'rgba(224, 242, 254, 0.7)',
  },
});

export default AmbientCanvas;
