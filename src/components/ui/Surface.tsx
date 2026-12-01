import React from 'react';
import {View, ViewProps} from 'react-native';
import {useM3Colors} from '../../theme/M3PaletteContext';
import {isTV} from '../../lib/tv';
import {ALTSTREAM_BORDERS, ALTSTREAM_GLASS, ALTSTREAM_SHADOWS} from './altstreamTheme';

type SurfaceLevel = 'lowest' | 'low' | 'default' | 'high' | 'highest';

interface SurfaceProps extends ViewProps {
  level?: SurfaceLevel;
  outlined?: boolean;
}

const Surface = ({
  level = 'default',
  outlined = false,
  style,
  ...props
}: SurfaceProps) => {
  const colors = useM3Colors();
  const backgrounds: Record<SurfaceLevel, string> = {
    lowest: colors.surfaceContainerLowest,
    low: ALTSTREAM_GLASS.surfaceElevated,
    default: ALTSTREAM_GLASS.surface,
    high: colors.surfaceContainerHigh,
    highest: colors.surfaceContainerHighest,
  };

  return (
    <View
      {...props}
      style={[
        ALTSTREAM_SHADOWS.soft,
        {
          backgroundColor: backgrounds[level],
          borderRadius: isTV ? 24 : 28,
          borderWidth: 1,
          borderColor: outlined ? colors.outline : ALTSTREAM_BORDERS.hairlineWhite,
        },
        style,
      ]}
    />
  );
};

export default Surface;
