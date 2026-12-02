import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Updates from 'expo-updates';
import React, {useCallback, useState} from 'react';
import {DevSettings, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {FluidPressable, PrismGlassCard, haptics} from '../../../components/ui';
import AppText from '../../../components/ui/Text';
import {exportBackup, pickBackup, restoreBackup} from '../../../lib/backup';
import {showAppDialog} from '../../../lib/zustand/appDialogStore';
import {showPrismToast} from '../../../lib/zustand/prismToastStore';
import {PRISM_TEXT} from '../../../theme/prismTheme';

export function OneTapBackupCard() {
  const [busy, setBusy] = useState<'export' | 'restore' | null>(null);

  const handleOneTapExport = useCallback(async () => {
    if (busy) return;
    haptics.mediumImpact();
    setBusy('export');
    try {
      const saved = await exportBackup({
        settings: true,
        library: true,
        providers: true,
        history: true,
        progress: true,
      });
      if (saved) {
        haptics.success();
        showPrismToast({
          title: 'Full AltStream .json backup exported',
          variant: 'emerald',
          icon: 'check-decagram',
        });
      }
    } catch (err: any) {
      showPrismToast({
        title: err?.message || 'Backup export failed',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBusy(null);
    }
  }, [busy]);

  const handleOneTapRestore = useCallback(async () => {
    if (busy) return;
    haptics.lightTap();
    setBusy('restore');
    try {
      const backup = await pickBackup();
      if (!backup) {
        setBusy(null);
        return;
      }
      showAppDialog({
        title: 'Restore .json backup?',
        message:
          'This restores your TMDB/AIOMetadata keys, priority providers, custom Home rows, watch history, library, and MPV subtitle presets.',
        variant: 'info',
        actions: [
          {label: 'Cancel'},
          {
            label: 'Restore Now',
            variant: 'primary',
            onPress: async () => {
              restoreBackup(backup);
              haptics.success();
              showPrismToast({
                title: 'Backup restored! Reloading...',
                variant: 'emerald',
                icon: 'backup-restore',
              });
              if (Updates.isEnabled) {
                await Updates.reloadAsync();
              } else {
                DevSettings.reload('Backup restored');
              }
            },
          },
        ],
      });
    } catch (err: any) {
      showPrismToast({
        title: err?.message || 'Invalid backup file',
        variant: 'coral',
        icon: 'alert-circle-outline',
      });
    } finally {
      setBusy(null);
    }
  }, [busy]);

  return (
    <PrismGlassCard accent="emerald" radius={24} elevation="soft">
      <View style={{padding: 16, gap: 12}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 16,
              backgroundColor: 'rgba(209, 250, 229, 0.96)',
              borderWidth: 1,
              borderColor: 'rgba(16, 185, 129, 0.36)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <MaterialCommunityIcons
              name="cloud-sync-outline"
              size={22}
              color="#059669"
            />
          </View>
          <View style={{flex: 1}}>
            <AppText
              role="titleSmall"
              style={{color: PRISM_TEXT.primary, fontWeight: '800'}}>
              1-Tap Backup & Restore (.json)
            </AppText>
            <AppText
              role="labelSmall"
              style={{color: PRISM_TEXT.secondary, marginTop: 2, lineHeight: 16}}>
              Keys, priority providers, custom rows, history & subtitle presets
            </AppText>
          </View>
        </View>

        <View style={{flexDirection: 'row', gap: 10}}>
          <FluidPressable
            onPress={handleOneTapExport}
            disabled={busy !== null}
            sheenBorderRadius={16}
            containerStyle={{flex: 1}}
            style={{borderRadius: 16, overflow: 'hidden'}}>
            <LinearGradient
              colors={['#0EA5E9', '#10B981']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 11,
                paddingHorizontal: 12,
              }}>
              <MaterialCommunityIcons
                name="export-variant"
                size={17}
                color="#FFFFFF"
              />
              <AppText
                role="labelLarge"
                style={{color: '#FFFFFF', fontWeight: '800'}}>
                {busy === 'export' ? 'Exporting...' : 'Export .json'}
              </AppText>
            </LinearGradient>
          </FluidPressable>

          <FluidPressable
            onPress={handleOneTapRestore}
            disabled={busy !== null}
            sheenBorderRadius={16}
            containerStyle={{flex: 1}}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 11,
              paddingHorizontal: 12,
              borderRadius: 16,
              backgroundColor: 'rgba(209, 250, 229, 0.90)',
              borderWidth: 1,
              borderColor: 'rgba(16, 185, 129, 0.40)',
            }}>
            <MaterialCommunityIcons
              name="backup-restore"
              size={17}
              color="#059669"
            />
            <AppText
              role="labelLarge"
              style={{color: '#059669', fontWeight: '800'}}>
              {busy === 'restore' ? 'Reading...' : 'Restore .json'}
            </AppText>
          </FluidPressable>
        </View>
      </View>
    </PrismGlassCard>
  );
}
