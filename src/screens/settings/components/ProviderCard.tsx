import {MaterialCommunityIcons} from '@expo/vector-icons';
import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Text,
  View,
} from 'react-native';
import {TVFocusable} from '../../../components/tv';
import ProviderAdultBadge from '../../../components/ProviderAdultBadge';
import type {ProviderExtension} from '../../../lib/storage/extensionStorage';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';
import {isTV} from '../../../lib/tv/constants';
import {
  DeprecatedProviderChip,
  MetadataChip,
  ProviderStatusBadge,
  ProviderTestStatus,
} from './ProviderStatusBadge';
import {ProviderCardActions} from './ProviderCardActions';

export type {ProviderTestStatus};

interface ProviderCardProps {
  provider: ProviderExtension;
  itemKey: string;
  installed: boolean;
  active: boolean;
  installing: boolean;
  updating: boolean;
  testStatus: ProviderTestStatus;
  hasUpdate: boolean;
  hasSettings?: boolean;
  deprecated?: boolean;
  onDeprecatedPress?: () => void;
  primary: string;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onLongPress?: () => void;
  onActivate: () => void;
  onInstall: () => void;
  onUpdate: () => void;
  onTest: () => void;
  onUninstall: () => void;
  onOpenSettings?: () => void;
}

const ProviderCard = ({
  provider,
  itemKey,
  installed,
  active,
  installing,
  updating,
  testStatus,
  hasUpdate,
  hasSettings,
  deprecated,
  onDeprecatedPress,
  primary,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  onLongPress,
  onActivate,
  onInstall,
  onUpdate,
  onTest,
  onUninstall,
  onOpenSettings,
}: ProviderCardProps) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();
  const [isCardFocused, setIsCardFocused] = useState(false);

  return (
    <View
      style={{
        marginHorizontal: isTV ? 0 : 16,
        marginBottom: isTV ? 16 : 12,
        overflow: 'hidden',
        backgroundColor: selectionMode && selected
          ? 'rgba(224, 242, 254, 0.94)'
          : isTV
            ? 'rgba(255, 255, 255, 0.94)'
            : colors.surfaceContainerHigh,
        borderColor: isCardFocused
          ? '#0EA5E9'
          : selectionMode && selected
            ? '#0EA5E9'
            : active
              ? '#10B981'
              : isTV
                ? 'rgba(14, 165, 233, 0.22)'
                : colors.outlineVariant,
        borderRadius: isTV ? 22 : 24,
        borderWidth: isCardFocused ? 3 : (selectionMode && selected) || active ? 2 : isTV ? 1.5 : 1,
        transform: [{scale: isCardFocused ? 1.02 : 1}],
        ...(isTV
          ? {
              shadowColor: isCardFocused ? '#0EA5E9' : '#0F172A',
              shadowOffset: {width: 0, height: 6},
              shadowOpacity: isCardFocused ? 0.22 : 0.07,
              shadowRadius: 14,
              elevation: isCardFocused ? 6 : 3,
            }
          : {}),
      }}>
      {/* Header section - Focusable on TV if installed to activate, or always in selectionMode */}
      <TVFocusable
        disabled={selectionMode ? false : isTV ? !installed : false}
        onFocus={() => setIsCardFocused(true)}
        onBlur={() => setIsCardFocused(false)}
        onPress={
          selectionMode
            ? onToggleSelect
            : installed
              ? onActivate
              : undefined
        }
        onLongPress={!selectionMode ? onLongPress : undefined}
        showFocusBorder={false}
        focusScale={1.01}
        borderRadius={24}
        style={{
          width: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          padding: 16,
        }}>
        <View
          style={{
            height: 56,
            width: 56,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            backgroundColor: active
              ? colors.primary
              : colors.surfaceContainerHighest,
            borderRadius: 18,
          }}>
          {provider.icon ? (
            <Image
              source={{uri: provider.icon}}
              style={{height: '100%', width: '100%'}}
              resizeMode="cover"
              resizeMethod="resize"
            />
          ) : (
            <MaterialCommunityIcons
              name="web"
              size={32}
              color={active ? colors.onPrimary : colors.onSurface}
            />
          )}
        </View>

        <View style={{marginLeft: 12, flex: 1, minWidth: 0}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: 'bold',
                  color: colors.onSurface,
                  flexShrink: 1,
                }}
                numberOfLines={1}>
                {provider.display_name || 'Unknown Provider'}
              </Text>
              <Text
                style={{
                  marginLeft: 8,
                  fontSize: 12,
                  fontWeight: '600',
                  color: colors.onSurfaceVariant,
                  flexShrink: 0,
                }}>
                v{provider.version || 'Unknown'}
              </Text>
              {provider.adult === true && <ProviderAdultBadge />}
            </View>
            {selectionMode ? (
              <View style={{marginLeft: 8, flexDirection: 'row', alignItems: 'center', gap: 6}}>
                {installing ? (
                  <ActivityIndicator size="small" color="#0EA5E9" />
                ) : null}
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: installed
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'rgba(14, 165, 233, 0.12)',
                  }}>
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '800',
                      color: installed ? '#059669' : '#0284C7',
                    }}>
                    {installed ? 'Installed' : 'Available'}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                  size={24}
                  color={selected ? '#0EA5E9' : '#94A3B8'}
                />
              </View>
            ) : installed && hasUpdate ? (
              <TVFocusable
                testID={`update-provider-${itemKey}`}
                accessibilityLabel={`Update ${provider.display_name}`}
                disabled={updating}
                onPress={onUpdate}
                borderRadius={14}
                focusScale={1.15}
                style={{
                  marginLeft: 8,
                  height: 36,
                  width: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.primary,
                  borderRadius: 14,
                }}>
                {updating ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <MaterialCommunityIcons
                    name="update"
                    size={20}
                    color={colors.onPrimary}
                  />
                )}
              </TVFocusable>
            ) : null}
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              marginTop: 4,
            }}>
            <View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: 'row',
                flexWrap: 'wrap',
              }}>
              <MetadataChip icon="web" label={provider.type || 'Unknown'} />
              {provider.source?.author && (
                <MetadataChip icon="account" label={provider.source.author} />
              )}
            </View>
            {installed && (
              <View style={{marginLeft: 8, marginTop: 8, flexShrink: 0}}>
                <ProviderStatusBadge status={testStatus} itemKey={itemKey} />
              </View>
            )}
          </View>
        </View>
      </TVFocusable>

      {!selectionMode && installed && deprecated && onDeprecatedPress && (
        <DeprecatedProviderChip itemKey={itemKey} onPress={onDeprecatedPress} />
      )}

      {!selectionMode && (
        <>
          <View
            style={{
              marginHorizontal: 16,
              height: 1,
              backgroundColor: colors.outlineVariant,
            }}
          />

          {/* Action Buttons: Test, Settings, Uninstall or Install */}
          <ProviderCardActions
            provider={provider}
            itemKey={itemKey}
            installed={installed}
            installing={installing}
            testStatus={testStatus}
            hasSettings={hasSettings}
            primary={primary}
            onInstall={onInstall}
            onTest={onTest}
            onUninstall={onUninstall}
            onOpenSettings={onOpenSettings}
          />
        </>
      )}
    </View>
  );
};

export default React.memo(ProviderCard);
