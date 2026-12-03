import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useState} from 'react';
import {View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {FluidPressable, PrismGlassCard, PrismPill, haptics} from '../../../components/ui';
import AppText from '../../../components/ui/Text';
import {showPrismToast} from '../../../lib/zustand/prismToastStore';
import {PRISM_TEXT} from '../../../theme/prismTheme';

export function CreatorKaranCard() {
  const [cheers, setCheers] = useState(0);

  return (
    <FluidPressable
      onPress={() => {
        haptics.success();
        const next = cheers + 1;
        setCheers(next);
        showPrismToast({
          title:
            next > 1
              ? `Crafted by Karan • ${next}x Prism cheers`
              : 'Crafted by Karan • AltStream Prism',
          variant: 'coral',
          icon: 'heart',
        });
      }}
      sheenBorderRadius={24}
      accessibilityRole="button"
      accessibilityLabel="Made with love by Karan">
      <PrismGlassCard accent="coral" radius={24} elevation="soft">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            padding: 16,
          }}>
          <LinearGradient
            colors={['#F43F5E', '#F59E0B']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={{
              width: 46,
              height: 46,
              borderRadius: 16,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.85)',
            }}>
            <MaterialCommunityIcons name="heart" size={23} color="#FFFFFF" />
          </LinearGradient>

          <View style={{flex: 1}}>
            <AppText
              role="titleSmall"
              style={{color: PRISM_TEXT.primary, fontWeight: '800'}}>
              Crafted by Karan
            </AppText>
            <AppText
              role="labelSmall"
              style={{color: PRISM_TEXT.secondary, marginTop: 2}}>
              AltStream Prism • Fluid light glass
            </AppText>
          </View>

          <PrismPill
            label={cheers > 0 ? `${cheers}` : 'Prism'}
            icon={cheers > 0 ? 'heart' : undefined}
            accent="coral"
            active={cheers > 0}
          />
        </View>
      </PrismGlassCard>
    </FluidPressable>
  );
}
