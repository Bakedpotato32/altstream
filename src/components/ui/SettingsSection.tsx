import React, {ReactNode} from 'react';
import {View} from 'react-native';
import Surface from './Surface';
import AppText from './Text';
import {isTV} from '../../lib/tv';
import {ALTSTREAM_COLORS} from './altstreamTheme';
import {PrismGlassCard} from './PrismGlassCard';

interface SettingsSectionProps {
  title: string;
  children: ReactNode;
  headerAction?: ReactNode;
}

const SettingsSection = ({title, children, headerAction}: SettingsSectionProps) => (
  <View className="mb-6">
    <View className="mb-3 flex-row items-center justify-between px-1">
      <AppText
        role="labelLarge"
        style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
        {title}
      </AppText>
      {headerAction}
    </View>
    {isTV ? (
      <Surface level="low">{children}</Surface>
    ) : (
      <PrismGlassCard accent="sky" radius={24} elevation="soft">
        {children}
      </PrismGlassCard>
    )}
  </View>
);

export default SettingsSection;
