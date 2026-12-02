import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {FadeInDown, FadeOutUp} from 'react-native-reanimated';
import {
  AUDIO_PREF_OPTIONS,
  CARD_DENSITY_OPTIONS,
  QUALITY_PREF_OPTIONS,
  SORT_ORDER_OPTIONS,
  type SourcesPreferences,
} from '../../lib/discovery';
import {ALTSTREAM_COLORS, BouncyPressable, haptics} from '../ui';

const ACTIVE_GRADIENT = ['#0EA5E9', '#10B981'] as const;

interface SourcesRefineAccordionProps {
  query: string;
  onChangeQuery: (text: string) => void;
  onSubmitQuery: () => void;
  inputRef?: React.RefObject<TextInput | null>;
}

export const SourcesRefineAccordion: React.FC<SourcesRefineAccordionProps> = ({
  query,
  onChangeQuery,
  onSubmitQuery,
  inputRef,
}) => {
  return (
    <Animated.View
      entering={FadeInDown.springify().damping(15).stiffness(240)}
      exiting={FadeOutUp.duration(140)}
      style={styles.accordionCard}>
      <View style={styles.refineHeaderRow}>
        <MaterialCommunityIcons
          name="magnify"
          size={17}
          color={ALTSTREAM_COLORS.accents.skyDeep}
        />
        <Text style={styles.accordionTitle}>Refine Search Query</Text>
      </View>

      <View style={styles.refineInputRow}>
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={onChangeQuery}
          onSubmitEditing={onSubmitQuery}
          placeholder="Type exact movie or series name..."
          placeholderTextColor={ALTSTREAM_COLORS.text.muted}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.refineInput}
        />
        <BouncyPressable
          onPress={onSubmitQuery}
          pressScale={0.93}
          hapticPreset="lightTap"
          accessibilityRole="button"
          accessibilityLabel="Run refined source search">
          <LinearGradient
            colors={[...ACTIVE_GRADIENT]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 0}}
            style={styles.refineSubmitBtn}>
            <MaterialCommunityIcons name="magnify" size={17} color="#FFFFFF" />
            <Text style={styles.refineSubmitText}>Search</Text>
          </LinearGradient>
        </BouncyPressable>
      </View>
    </Animated.View>
  );
};

interface SourcesCustomizeAccordionProps {
  prefs: SourcesPreferences;
  onUpdatePrefs: (patch: Partial<SourcesPreferences>) => void;
  onResetPrefs: () => void;
  onClose: () => void;
}

export const SourcesCustomizeAccordion: React.FC<
  SourcesCustomizeAccordionProps
> = ({prefs, onUpdatePrefs, onResetPrefs, onClose}) => {
  const renderChoiceGroup = <T extends string>(
    title: string,
    options: ReadonlyArray<{value: T; label: string}>,
    selectedValue: T,
    onSelect: (val: T) => void,
  ) => (
    <View style={styles.groupBlock}>
      <Text style={styles.groupLabel}>{title}</Text>
      <View style={styles.choiceWrap}>
        {options.map(opt => {
          const active = opt.value === selectedValue;
          return (
            <BouncyPressable
              key={opt.value}
              onPress={() => onSelect(opt.value)}
              pressScale={0.92}
              hapticPreset="softSelect"
              accessibilityRole="button"
              accessibilityState={{selected: active}}
              accessibilityLabel={`${title} ${opt.label}`}>
              {active ? (
                <LinearGradient
                  colors={[...ACTIVE_GRADIENT]}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 0}}
                  style={[styles.choicePill, styles.choicePillActive]}>
                  <Text
                    numberOfLines={1}
                    style={[styles.choicePillText, styles.choicePillTextActive]}>
                    {opt.label}
                  </Text>
                </LinearGradient>
              ) : (
                <View style={[styles.choicePill, styles.choicePillInactive]}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.choicePillText,
                      styles.choicePillTextInactive,
                    ]}>
                    {opt.label}
                  </Text>
                </View>
              )}
            </BouncyPressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(15).stiffness(240)}
      exiting={FadeOutUp.duration(150)}
      style={styles.accordionCard}>
      <View style={styles.customizeHeader}>
        <View style={styles.customizeTitleWrap}>
          <View style={styles.customizeIconBadge}>
            <MaterialCommunityIcons
              name="tune-variant"
              size={18}
              color={ALTSTREAM_COLORS.accents.skyDeep}
            />
          </View>
          <View>
            <Text style={styles.accordionTitle}>Source Filters & Studio</Text>
            <Text style={styles.accordionSub}>Saved automatically</Text>
          </View>
        </View>

        <View style={styles.headerActionsRow}>
          <BouncyPressable
            onPress={() => {
              haptics.softSelect();
              onResetPrefs();
            }}
            pressScale={0.93}
            hapticPreset="softSelect"
            accessibilityRole="button"
            accessibilityLabel="Reset source preferences">
            <View style={styles.resetPill}>
              <Text style={styles.resetPillText}>Reset</Text>
            </View>
          </BouncyPressable>

          <BouncyPressable
            onPress={onClose}
            pressScale={0.93}
            hapticPreset="lightTap"
            accessibilityRole="button"
            accessibilityLabel="Done configuring filters">
            <LinearGradient
              colors={[...ACTIVE_GRADIENT]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={styles.donePill}>
              <Text style={styles.donePillText}>Done</Text>
            </LinearGradient>
          </BouncyPressable>
        </View>
      </View>

      <ScrollView
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        style={styles.customizeScroll}
        contentContainerStyle={styles.customizeScrollContent}>
        {renderChoiceGroup(
          'PREFERRED AUDIO',
          AUDIO_PREF_OPTIONS,
          prefs.preferredAudio,
          val => onUpdatePrefs({preferredAudio: val}),
        )}

        {renderChoiceGroup(
          'PREFERRED QUALITY',
          QUALITY_PREF_OPTIONS,
          prefs.preferredQuality,
          val => onUpdatePrefs({preferredQuality: val}),
        )}

        {renderChoiceGroup(
          'SORT ORDER',
          SORT_ORDER_OPTIONS,
          prefs.smartSortOrder,
          val => onUpdatePrefs({smartSortOrder: val}),
        )}

        {renderChoiceGroup(
          'CARD DENSITY',
          CARD_DENSITY_OPTIONS,
          prefs.cardDensity,
          val => onUpdatePrefs({cardDensity: val}),
        )}

        <View style={styles.togglesWrap}>
          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Silent Verification Skip</Text>
              <Text style={styles.toggleSubtitle}>
                Skip blocking website prompts during background search
              </Text>
            </View>
            <Switch
              value={prefs.silentVerificationSkip}
              onValueChange={val => {
                haptics.softSelect();
                onUpdatePrefs({silentVerificationSkip: val});
              }}
              trackColor={{
                false: 'rgba(15, 23, 42, 0.16)',
                true: ALTSTREAM_COLORS.accents.emerald,
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>Exact & Strong Matches Only</Text>
              <Text style={styles.toggleSubtitle}>
                Hide partial matches unless expanded at bottom
              </Text>
            </View>
            <Switch
              value={prefs.exactAndStrongOnly}
              onValueChange={val => {
                haptics.softSelect();
                onUpdatePrefs({exactAndStrongOnly: val});
              }}
              trackColor={{
                false: 'rgba(15, 23, 42, 0.16)',
                true: ALTSTREAM_COLORS.accents.sky,
              }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  accordionCard: {
    marginTop: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    padding: 14,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  refineHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  accordionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  accordionSub: {
    fontSize: 12,
    fontWeight: '600',
    color: ALTSTREAM_COLORS.text.secondary,
  },
  refineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refineInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(241, 245, 249, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(14, 165, 233, 0.34)',
    color: ALTSTREAM_COLORS.text.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  refineSubmitBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  refineSubmitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  customizeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customizeTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  customizeIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resetPill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(254, 243, 199, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.42)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetPillText: {
    color: ALTSTREAM_COLORS.accents.amberDeep,
    fontSize: 13,
    fontWeight: '800',
  },
  donePill: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.58)',
  },
  donePillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  customizeScroll: {
    maxHeight: 340,
  },
  customizeScrollContent: {
    gap: 14,
    paddingBottom: 4,
  },
  groupBlock: {
    gap: 8,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: ALTSTREAM_COLORS.text.secondary,
  },
  choiceWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  choicePill: {
    height: 36,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  choicePillActive: {
    borderColor: 'rgba(255, 255, 255, 0.58)',
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.24,
  },
  choicePillInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderColor: 'rgba(14, 165, 233, 0.26)',
  },
  choicePillText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  choicePillTextActive: {
    color: '#FFFFFF',
  },
  choicePillTextInactive: {
    color: ALTSTREAM_COLORS.text.primary,
  },
  togglesWrap: {
    gap: 8,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.1)',
  },
  toggleTextCol: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  toggleSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: ALTSTREAM_COLORS.text.secondary,
  },
});

export default SourcesCustomizeAccordion;
