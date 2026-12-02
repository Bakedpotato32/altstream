import React, {useCallback, useMemo, useState} from 'react';
import {BackHandler, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MpvSubtitleCustomizer} from '../../components/player/MpvSubtitleCustomizer';
import {MpvSubtitlePreviewCard} from '../../components/player/MpvSubtitleOverlay';
import {getMpvGlassTokens, MPV_PALETTE} from '../../components/player/mpvTheme';
import {TVFocusable, TVFocusGuide} from '../../components/tv';
import {AmbientMeshBackground, FluidPressable, PrismGlassCard} from '../../components/ui';
import {ALTSTREAM_COLORS} from '../../components/ui/altstreamTheme';
import {SettingsSearchScrollView} from '../../components/ui/SettingsSearchTarget';
import AppText from '../../components/ui/Text';
import type {SubtitlePreferences} from '../../lib/subtitles/style';
import {settingsStorage} from '../../lib/storage';
import {isTV} from '../../lib/tv';

const SubtitlePreference = ({navigation}: any) => {
  const insets = useSafeAreaInsets();
  const lightTokens = useMemo(() => getMpvGlassTokens('light'), []);

  const [prefs, setPrefs] = useState<SubtitlePreferences>(() =>
    settingsStorage.getSubtitlePreferences(),
  );

  useFocusEffect(
    useCallback(() => {
      setPrefs(settingsStorage.getSubtitlePreferences());

      if (!isTV) {
        return;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (navigation?.canGoBack?.()) {
          navigation.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [navigation]),
  );

  const handleUpdatePrefs = useCallback(
    (patch: Partial<SubtitlePreferences>) => {
      const next = settingsStorage.setSubtitlePreferences(patch);
      setPrefs(next);
    },
    [],
  );

  const handleResetToMpvDefault = useCallback(() => {
    const next = settingsStorage.resetSubtitlePreferencesToMpvDefault();
    setPrefs(next);
  }, []);

  return (
    <TVFocusGuide
      autoFocus={true}
      trapFocusRight={true}
      trapFocusDown={true}
      style={{flex: 1, backgroundColor: '#F8FAFC'}}>
      <AmbientMeshBackground variant="sky" />
      <SettingsSearchScrollView
        focusable={false}
        accessible={false}
        style={{flex: 1}}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(16, insets.top + 8),
          paddingBottom: Math.max(40, insets.bottom + 32),
          paddingHorizontal: 16,
          gap: 14,
        }}>
        {/* Frosted Light Glass Header */}
        <PrismGlassCard
          accent="sky"
          radius={22}
          elevation="soft">
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}>
            {isTV ? (
              <TVFocusable
                hasTVPreferredFocus={true}
                accessibilityLabel="Go back"
                accessibilityRole="button"
                onPress={() => navigation.goBack()}
                borderRadius={20}
                style={{
                  width: 40,
                  height: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 20,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={22}
                  color={MPV_PALETTE.sky}
                />
              </TVFocusable>
            ) : (
              <FluidPressable
                accessibilityLabel="Go back"
                accessibilityRole="button"
                sheenBorderRadius={20}
                onPress={() => navigation.goBack()}
                style={{
                  width: 40,
                  height: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 20,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                }}>
                <MaterialCommunityIcons
                  name="arrow-left"
                  size={22}
                  color={MPV_PALETTE.sky}
                />
              </FluidPressable>
            )}
            <View style={{flex: 1}}>
              <AppText
                role="titleLargeEmphasized"
                style={{color: ALTSTREAM_COLORS.text.primary}}>
                Subtitle Preferences
              </AppText>
              <AppText
                role="bodySmall"
                style={{color: ALTSTREAM_COLORS.text.secondary, marginTop: 2}}>
                Synced live with the in-player MPV Subtitles Studio
              </AppText>
            </View>
          </View>
        </PrismGlassCard>

        {/* Live WYSIWYG Preview Stage */}
        <MpvSubtitlePreviewCard prefs={prefs} tokens={lightTokens} />

        {/* Full 4-Section mpvKt Subtitle Customizer */}
        <MpvSubtitleCustomizer
          prefs={prefs}
          tokens={lightTokens}
          onUpdatePrefs={handleUpdatePrefs}
          onResetToMpvDefault={handleResetToMpvDefault}
        />
      </SettingsSearchScrollView>
    </TVFocusGuide>
  );
};

export default SubtitlePreference;
