import React from 'react';
import {View} from 'react-native';
import {LiquidRingSpinner} from '../../../player/LiquidRingSpinner';
import {styles} from './styles';

interface LoaderProps {
  color?: string;
  size?: number;
}

export const Loader = ({size = 58}: LoaderProps) => {
  return (
    <View style={styles.container}>
      <LiquidRingSpinner size={size} />
    </View>
  );
};
