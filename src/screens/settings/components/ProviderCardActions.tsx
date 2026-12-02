import {MaterialCommunityIcons} from '@expo/vector-icons';
import React, {useEffect, useRef} from 'react';
import {
  ActivityIndicator,
  findNodeHandle,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {isTV} from '../../../lib/tv';
import {TVFocusable, TVFocusGuide} from '../../../components/tv';
import {BouncyPressable} from '../../../components/ui';
import {ALTSTREAM_COLORS} from '../../../components/ui/altstreamTheme';
import type {ProviderExtension} from '../../../lib/storage/extensionStorage';
import type {ProviderTestStatus} from './ProviderStatusBadge';

interface ProviderCardActionsProps {
  provider: ProviderExtension;
  itemKey: string;
  installed: boolean;
  installing: boolean;
  testStatus: ProviderTestStatus;
  hasSettings?: boolean;
  primary: string;
  onInstall: () => void;
  onTest: () => void;
  onUninstall: () => void;
  onOpenSettings?: () => void;
}

const INSTALL_GRADIENT = ['#0EA5E9', '#10B981'] as const;

export const ProviderCardActions: React.FC<ProviderCardActionsProps> = ({
  provider,
  itemKey,
  installed,
  installing,
  testStatus,
  hasSettings,
  primary,
  onInstall,
  onTest,
  onUninstall,
  onOpenSettings,
}) => {
  const testButtonRef = useRef<View>(null);
  const installFocusedRef = useRef(false);

  // The Install button unmounts once the provider is installed. Move focus to
  // the Test button that replaces it, or TV focus is lost.
  useEffect(() => {
    if (!isTV || !installed || !installFocusedRef.current) return;
    installFocusedRef.current = false;
    const timer = setTimeout(() => {
      const handle = findNodeHandle(testButtonRef.current);
      if (handle) {
        UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [installed]);

  if (!installed) {
    if (isTV) {
      return (
        <View style={actionStyles.singleWrap}>
          <TVFocusable
            testID={`install-provider-${itemKey}`}
            accessibilityLabel={`Install ${provider.display_name}`}
            disabled={installing}
            onPress={onInstall}
            onFocus={() => {
              installFocusedRef.current = true;
            }}
            onBlur={() => {
              installFocusedRef.current = false;
            }}
            borderRadius={16}
            focusScale={1.04}
            style={actionStyles.installPill}>
            <LinearGradient
              colors={[...INSTALL_GRADIENT]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={StyleSheet.absoluteFill}
            />
            {installing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <MaterialCommunityIcons
                name="download"
                size={19}
                color="#FFFFFF"
              />
            )}
            <Text style={actionStyles.installText}>
              {installing ? 'Installing...' : 'Install'}
            </Text>
          </TVFocusable>
        </View>
      );
    }

    return (
      <View style={actionStyles.singleWrap}>
        <BouncyPressable
          testID={`install-provider-${itemKey}`}
          accessibilityRole="button"
          accessibilityLabel={`Install ${provider.display_name}`}
          disabled={installing}
          onPress={onInstall}
          pressScale={0.94}
          hapticPreset="lightTap">
          <LinearGradient
            colors={[...INSTALL_GRADIENT]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 0}}
            style={actionStyles.installPill}>
            {installing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <MaterialCommunityIcons
                name="download"
                size={19}
                color="#FFFFFF"
              />
            )}
            <Text style={actionStyles.installText}>
              {installing ? 'Installing...' : 'Install'}
            </Text>
          </LinearGradient>
        </BouncyPressable>
      </View>
    );
  }

  return (
    <TVFocusGuide style={actionStyles.rowWrap}>
      {/* Test Button */}
      <TVFocusable
        ref={testButtonRef}
        testID={`test-provider-${itemKey}`}
        accessibilityLabel={`Test ${provider.display_name}`}
        disabled={testStatus === 'testing'}
        onPress={onTest}
        borderRadius={14}
        focusScale={1.05}
        style={actionStyles.actionFlex}>
        <View style={[actionStyles.actionPill, actionStyles.testPill]}>
          {testStatus === 'testing' ? (
            <ActivityIndicator size="small" color={primary} />
          ) : (
            <MaterialCommunityIcons
              name="flask-outline"
              size={17}
              color={ALTSTREAM_COLORS.accents.skyDeep}
            />
          )}
          <Text numberOfLines={1} style={actionStyles.testPillText}>
            {testStatus === 'testing' ? 'Testing...' : 'Test'}
          </Text>
        </View>
      </TVFocusable>

      {hasSettings && onOpenSettings ? (
        <TVFocusable
          testID={`settings-provider-${itemKey}`}
          accessibilityLabel={`Settings for ${provider.display_name}`}
          onPress={onOpenSettings}
          borderRadius={14}
          focusScale={1.05}
          style={actionStyles.actionFlex}>
          <View style={[actionStyles.actionPill, actionStyles.settingsPill]}>
            <MaterialCommunityIcons
              name="cog-outline"
              size={17}
              color={ALTSTREAM_COLORS.text.primary}
            />
            <Text numberOfLines={1} style={actionStyles.settingsPillText}>
              Config
            </Text>
          </View>
        </TVFocusable>
      ) : null}

      <TVFocusable
        testID={`uninstall-provider-${itemKey}`}
        accessibilityLabel={`Uninstall ${provider.display_name}`}
        onPress={onUninstall}
        borderRadius={14}
        focusScale={1.05}
        style={actionStyles.actionFlex}>
        <LinearGradient
          colors={['#F43F5E', '#E11D48']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 0}}
          style={actionStyles.uninstallGradientPill}>
          <MaterialCommunityIcons
            name="delete-outline"
            size={17}
            color="#FFFFFF"
          />
          <Text numberOfLines={1} style={actionStyles.uninstallText}>
            Uninstall
          </Text>
        </LinearGradient>
      </TVFocusable>
    </TVFocusGuide>
  );
};

const actionStyles = StyleSheet.create({
  singleWrap: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 4,
  },
  installPill: {
    height: 44,
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  installText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  rowWrap: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 4,
  },
  actionFlex: {
    flex: 1,
    minWidth: 0,
  },
  actionPill: {
    height: 44,
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 6,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  testPill: {
    backgroundColor: 'rgba(224, 242, 254, 0.88)',
    borderColor: 'rgba(14, 165, 233, 0.34)',
  },
  testPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  settingsPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderColor: 'rgba(15, 23, 42, 0.14)',
  },
  settingsPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  uninstallGradientPill: {
    height: 44,
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 6,
  },
  uninstallText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
