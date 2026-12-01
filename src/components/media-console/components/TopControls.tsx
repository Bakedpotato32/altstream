import type {PlayerControlStyle} from '../../../lib/player/controlStyle';
import React, {memo} from 'react';
import {
  // ImageBackground,
  SafeAreaView,
  StyleSheet,
  View,
  GestureResponderHandlers,
  type LayoutChangeEvent,
} from 'react-native';
import {Volume} from './Volume';
import {Back} from './Back';
import {NullControl} from './NullControl';
// import {styles} from './styles';
import type {VideoAnimations} from '../types';
import {ALTSTREAM_BORDERS, ALTSTREAM_COLORS} from '../../ui/altstreamTheme';
import {Title} from './Title';

interface TopControlProps {
  title: {primary: string; secondary?: string};
  headerStatus?: string;
  headerRightInset?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  controlScale?: number;
  controlAppearance?: PlayerControlStyle;
  showControls: boolean;
  panHandlers: GestureResponderHandlers;
  animations: VideoAnimations;
  disableBack: boolean;
  disableVolume: boolean;
  volumeFillWidth: number;
  volumeTrackWidth: number;
  volumePosition: number;
  onBack: () => void;
  resetControlTimeout: () => void;
}

export const TopControls = memo(
  ({
    title,
    headerStatus,
    headerRightInset = 0,
    onLayout,
    controlScale = 1,
    controlAppearance,
    showControls,
    panHandlers,
    animations: {AnimatedView, controlsOpacity, topControl},
    disableBack,
    disableVolume,
    volumeFillWidth,
    volumePosition,
    volumeTrackWidth,
    onBack,
    resetControlTimeout,
  }: TopControlProps) => {
    const backControl = disableBack ? (
      <NullControl />
    ) : (
      <Back
        scale={controlScale}
        showControls={showControls}
        onBack={onBack}
        resetControlTimeout={resetControlTimeout}
        iconColor={ALTSTREAM_COLORS.text.primary}
      />
    );

    const volumeControl = disableVolume ? (
      <NullControl />
    ) : (
      <Volume
        volumeFillWidth={volumeFillWidth}
        volumeTrackWidth={volumeTrackWidth}
        volumePosition={volumePosition}
        volumePanHandlers={panHandlers}
      />
    );

    const pillOpacity =
      controlAppearance?.backgroundOpacity && controlAppearance.backgroundOpacity > 0
        ? Math.max(0.84, controlAppearance.backgroundOpacity)
        : 0.88;
    return (
      <AnimatedView
        pointerEvents={showControls ? 'box-none' : 'none'}
        style={[_styles.top, controlsOpacity, topControl]}>
        <SafeAreaView onLayout={onLayout} style={_styles.topControlGroup}>
          <View style={[_styles.sideControl, {marginRight: Math.max(0, headerRightInset - 48)}]}>
            <View collapsable={false} testID="player-title-background" style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                flexShrink: 1,
                maxWidth: '100%',
                borderRadius: 24 * controlScale,
                overflow: 'hidden',
                paddingLeft: 8 * controlScale,
                paddingRight: 20 * controlScale,
                paddingVertical: 2 * controlScale,
                backgroundColor: `rgba(255, 255, 255, ${pillOpacity})`,
                borderWidth: 1,
                borderColor: ALTSTREAM_BORDERS.hairlineWhite,
              },
            ]}>
              {backControl}
              <Title {...title} status={headerStatus} scale={controlScale} lightGlass />
            </View>
          </View>
          <View style={_styles.pullRight}>{volumeControl}</View>
        </SafeAreaView>
      </AnimatedView>
    );
  },
);

const _styles = StyleSheet.create({
  pullRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-start',
  },
  topControlGroup: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
    margin: 12,
    marginTop: 12,
    marginBottom: 18,
  },
  sideControl: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
  },
});
