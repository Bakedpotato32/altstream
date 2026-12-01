import React from 'react';
import {View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

const StatusBarScrim = ({visible}: {visible: boolean}) => {
  const insets = useSafeAreaInsets();

  if (!visible || insets.top <= 0) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: 'rgba(248, 250, 252, 0.92)',
        height: insets.top,
        left: 0,
        position: 'absolute',
        right: 0,
        top: 0,
        zIndex: 1000,
      }}
    />
  );
};

export default StatusBarScrim;
