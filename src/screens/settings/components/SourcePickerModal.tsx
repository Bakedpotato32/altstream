import {MaterialCommunityIcons} from '@expo/vector-icons';
import React from 'react';
import {ScrollView, View} from 'react-native';
import Text from '../../../components/ui/Text';
import {TVFocusable, TVFocusGuide} from '../../../components/tv';
import MaterialDialogSurface from '../../../components/ui/MaterialDialogSurface';
import type {ProviderSource} from '../../../lib/storage/extensionStorage';
import {sourceTokenStorage} from '../../../lib/storage/sourceTokenStorage';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
} from '../../../components/ui/altstreamTheme';

interface SourcePickerModalProps {
  visible: boolean;
  sources: ProviderSource[];
  defaultSource?: ProviderSource;
  onDismiss: () => void;
  onSelectSource: (source: ProviderSource) => void;
  onRequestRemoveSource: (author: string) => void;
}

export const SourcePickerModal: React.FC<SourcePickerModalProps> = ({
  visible,
  sources,
  defaultSource,
  onDismiss,
  onSelectSource,
  onRequestRemoveSource,
}) => {
  return (
    <MaterialDialogSurface
      visible={visible}
      onDismiss={onDismiss}
      style={{maxHeight: 560}}>
      <TVFocusGuide autoFocus={true} trapFocusRight={true}>
        <View className="mb-3 flex-row items-center justify-between">
          <View>
            <Text
              className="text-lg font-extrabold"
              style={{color: ALTSTREAM_COLORS.text.primary}}>
              Provider source
            </Text>
            <Text
              className="mt-1 text-xs"
              style={{color: ALTSTREAM_COLORS.text.secondary}}>
              Select or remove a source
            </Text>
          </View>
          <TVFocusable
            accessibilityLabel="Close source picker"
            onPress={onDismiss}
            borderRadius={18}
            focusScale={1.1}
            style={{
              height: 36,
              width: 36,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(15, 23, 42, 0.06)',
              borderRadius: 18,
            }}>
            <MaterialCommunityIcons
              name="close"
              size={20}
              color={ALTSTREAM_COLORS.text.primary}
            />
          </TVFocusable>
        </View>

        <ScrollView focusable={false} accessible={false} nestedScrollEnabled>
          {sources.map(source => {
            const isSelected = source.author === defaultSource?.author;
            return (
              <View
                key={source.author}
                className="mb-2 flex-row items-center border px-3 py-3"
                style={{
                  backgroundColor: isSelected
                    ? ALTSTREAM_COLORS.accents.skySoft
                    : 'rgba(255, 255, 255, 0.88)',
                  borderColor: isSelected
                    ? ALTSTREAM_COLORS.accents.sky
                    : ALTSTREAM_BORDERS.subtleSlate,
                  borderRadius: 18,
                  borderWidth: isSelected ? 1.5 : 1,
                }}>
                <TVFocusable
                  hasTVPreferredFocus={isSelected}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${source.author} source`}
                  onPress={() => onSelectSource(source)}
                  borderRadius={12}
                  focusScale={1.02}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingRight: 8,
                    padding: 4,
                  }}>
                  <View className="flex-1">
                    <View className="flex-row items-center gap-1">
                      <Text
                        className="font-bold"
                        style={{color: ALTSTREAM_COLORS.text.primary}}>
                        {source.author}
                      </Text>
                      {sourceTokenStorage.has(source.author) && (
                        <MaterialCommunityIcons
                          name="lock"
                          size={14}
                          color={ALTSTREAM_COLORS.accents.amberDeep}
                          accessibilityLabel="Private source"
                        />
                      )}
                    </View>
                    <Text
                      className="mt-1 text-xs"
                      style={{color: ALTSTREAM_COLORS.text.secondary}}
                      numberOfLines={1}>
                      {source.url}
                    </Text>
                  </View>
                  {isSelected && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={22}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  )}
                </TVFocusable>
                <TVFocusable
                  accessibilityLabel={`Remove ${source.author} source`}
                  onPress={() => onRequestRemoveSource(source.author)}
                  borderRadius={14}
                  focusScale={1.1}
                  style={{
                    height: 38,
                    width: 38,
                    marginLeft: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
                    borderRadius: 14,
                  }}>
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={19}
                    color={ALTSTREAM_COLORS.accents.coralDeep}
                  />
                </TVFocusable>
              </View>
            );
          })}
        </ScrollView>
      </TVFocusGuide>
    </MaterialDialogSurface>
  );
};
