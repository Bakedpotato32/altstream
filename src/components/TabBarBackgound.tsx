import {StyleSheet, View} from 'react-native';
import React, {memo} from 'react';
import LinearGradient from 'react-native-linear-gradient';

const TabBarBackgound = memo(() => {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: 'rgba(255, 255, 255, 0.86)',
          borderTopColor: 'rgba(15, 23, 42, 0.08)',
          borderTopWidth: StyleSheet.hairlineWidth,
        },
      ]}>
      <LinearGradient
        colors={['rgba(255, 255, 255, 0.92)', 'rgba(240, 249, 255, 0.78)']}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
});

export default TabBarBackgound;
