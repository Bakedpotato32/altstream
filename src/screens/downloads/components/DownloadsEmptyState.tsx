import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React from 'react';
import {View, findNodeHandle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {TVFocusable} from '../../../components/tv';
import {
  ALTSTREAM_COLORS,
  ALTSTREAM_GRADIENTS,
  ALTSTREAM_SHADOWS,
  BouncyPressable,
  GlassCard,
} from '../../../components/ui';
import AppText from '../../../components/ui/Text';
import {isTV} from '../../../lib/tv';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';
import useTVNavigationStore from '../../../lib/zustand/tvNavigationStore';
import {useM3Colors} from '../../../theme/M3PaletteContext';

interface DownloadsEmptyStateProps {
  onExplore: () => void;
  exploreButtonRef?: React.RefObject<any>;
  onExploreLayout?: () => void;
  preferredFocus?: boolean;
}

export const DownloadsEmptyState: React.FC<DownloadsEmptyStateProps> = ({
  onExplore,
  exploreButtonRef,
  onExploreLayout,
  preferredFocus = true,
}) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();

  return (
    <View className="items-center justify-center px-6 py-16">
      <GlassCard
        tone="peach"
        shadowTone="soft"
        radius={28}
        padding={26}
        style={{alignItems: 'center', width: '100%', maxWidth: 360}}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: ALTSTREAM_COLORS.accents.amberSoft,
            borderWidth: 1,
            borderColor: 'rgba(245, 158, 11, 0.35)',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <MaterialCommunityIcons
            name="cloud-download-outline"
            size={36}
            color={ALTSTREAM_COLORS.accents.amberDeep}
          />
        </View>
        <AppText
          role="titleMediumEmphasized"
          style={{
            color: ALTSTREAM_COLORS.text.primary,
            fontWeight: '800',
            marginTop: 16,
            textAlign: 'center',
          }}>
          Nothing downloaded yet
        </AppText>
        <AppText
          role="bodyMedium"
          style={{
            color: ALTSTREAM_COLORS.text.secondary,
            marginTop: 6,
            textAlign: 'center',
          }}>
          Save movies and episodes offline to watch anywhere without buffering.
        </AppText>
        <View className="mt-6">
          {isTV ? (
            <TVFocusable
              ref={exploreButtonRef}
              onLayout={onExploreLayout}
              hasTVPreferredFocus={isTV && preferredFocus}
              accessibilityRole="button"
              accessibilityLabel="Explore Content"
              onPress={onExplore}
              onFocus={() => {
                if (exploreButtonRef?.current) {
                  const handle = findNodeHandle(exploreButtonRef.current);
                  if (handle) {
                    useTVNavigationStore
                      .getState()
                      .setActiveScreenFocusHandle(handle);
                  }
                }
              }}
              borderRadius={20}
              focusScale={1.06}
              focusBorderColor={focusBorderColor}
              style={{
                alignItems: 'center',
                backgroundColor: colors.primary,
                borderRadius: 20,
                flexDirection: 'row',
                gap: 8,
                justifyContent: 'center',
                minHeight: 44,
                paddingHorizontal: 20,
                paddingVertical: 10,
              }}>
              <MaterialIcons name="explore" size={20} color={colors.onPrimary} />
              <AppText
                role="labelLargeEmphasized"
                style={{color: colors.onPrimary, fontWeight: '700'}}>
                Explore Content
              </AppText>
            </TVFocusable>
          ) : (
            <BouncyPressable
              accessibilityRole="button"
              accessibilityLabel="Explore Content"
              onPress={onExplore}
              hapticPreset="lightTap"
              style={{
                borderRadius: 999,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.7)',
                ...ALTSTREAM_SHADOWS.soft,
              }}>
              <LinearGradient
                colors={[...ALTSTREAM_GRADIENTS.sunset.colors]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: 8,
                  justifyContent: 'center',
                  paddingHorizontal: 22,
                  paddingVertical: 12,
                }}>
                <MaterialIcons name="explore" size={20} color="#FFFFFF" />
                <AppText
                  role="labelLargeEmphasized"
                  style={{color: '#FFFFFF', fontWeight: '800'}}>
                  Explore Content
                </AppText>
              </LinearGradient>
            </BouncyPressable>
          )}
        </View>
      </GlassCard>
    </View>
  );
};

export default React.memo(DownloadsEmptyState);
