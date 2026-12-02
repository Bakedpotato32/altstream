import React from 'react';
import {View} from 'react-native';
import {PrismPill} from './ui/PrismGlassCard';

interface SingleOptionFieldProps {
  label: string;
}

const SingleOptionField = ({label}: SingleOptionFieldProps) => (
  <View style={{alignSelf: 'flex-start'}}>
    <PrismPill label={label} accent="sky" active />
  </View>
);

export default SingleOptionField;
