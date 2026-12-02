import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {
  extractAudioStreamTags,
  type DubBucketOption,
  type MatchedProviderPost,
  type PreferredAudioFilter,
} from '../../lib/discovery';
import type {ProviderHealthEntry} from '../../lib/providers/providerHealth';
import {isTV} from '../../lib/tv';
import {LiquidRingSpinner} from '../player/LiquidRingSpinner';
import {TVFocusable} from '../tv';
import {ALTSTREAM_COLORS, BouncyPressable} from '../ui';
import {
  formatDubTrackLabel,
  isPreferredDubTrack,
} from './sourcesUiHelpers';

const PLAY_GRADIENT = ['#0EA5E9', '#10B981'] as const;
const POSTER_FALLBACK_GRADIENT = ['#E0F2FE', '#ECFDF5'] as const;

const MATCH_BADGE_MAP: Record<
  MatchedProviderPost['matchQuality'],
  {label: string; bg: string; border: string; text: string}
> = {
  exact: {
    label: 'Exact Match',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.36)',
    text: '#047857',
  },
  year: {
    label: 'Year + Title',
    bg: 'rgba(14, 165, 233, 0.14)',
    border: 'rgba(14, 165, 233, 0.36)',
    text: '#0369A1',
  },
  good: {
    label: 'Strong Match',
    bg: 'rgba(6, 182, 212, 0.14)',
    border: 'rgba(6, 182, 212, 0.36)',
    text: '#0E7490',
  },
  partial: {
    label: 'Partial Match',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.36)',
    text: '#B45309',
  },
};

export interface SourceResultCardProps {
  match: MatchedProviderPost;
  index: number;
  compact: boolean;
  autoExpandTags: boolean;
  hasExactMatch: boolean;
  preferredAudio: PreferredAudioFilter;
  isPinned: boolean;
  health?: ProviderHealthEntry;
  isResolving: boolean;
  actionLoadingKey: string | null;
  dubBuckets?: DubBucketOption[];
  actionsOpen: boolean;
  focusBorderColor: string;
  onToggleActions: () => void;
  onPlay: (dub?: DubBucketOption) => void;
  onExternalPlayer: () => void;
  onCopyLink: () => void;
  onTogglePin: () => void;
  onOpenRawPage: () => void;
  onFocusCard?: () => void;
}

export const SourceResultCard: React.FC<SourceResultCardProps> = ({
  match,
  index,
  compact,
  autoExpandTags,
  hasExactMatch,
  preferredAudio,
  isPinned,
  health,
  isResolving,
  actionLoadingKey,
  dubBuckets,
  actionsOpen,
  focusBorderColor,
  onToggleActions,
  onPlay,
  onExternalPlayer,
  onCopyLink,
  onTogglePin,
  onOpenRawPage,
  onFocusCard,
}) => {
  const [posterFailed, setPosterFailed] = useState(false);
  const chevronDeg = useSharedValue(actionsOpen ? 180 : 0);

  useEffect(() => {
    chevronDeg.value = withSpring(actionsOpen ? 180 : 0, {
      damping: 14,
      stiffness: 260,
    });
  }, [actionsOpen, chevronDeg]);

  const chevronAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${chevronDeg.value}deg`}],
  }));

  const rowKey = `${match.providerKey}:${match.post.link}`;
  const streamTags = extractAudioStreamTags(match.post.title);
  const qualityBadge = MATCH_BADGE_MAP[match.matchQuality];
  // Hide noisy "Partial" badge whenever exact matches exist.
  const showMatchBadge =
    match.matchQuality !== 'partial' || !hasExactMatch;
  const hasDubs = Boolean(dubBuckets && dubBuckets.length > 0);
  const showTags = !compact || autoExpandTags;

  const isExternalLoading = actionLoadingKey === `${rowKey}:external`;
  const isCopyLoading = actionLoadingKey === `${rowKey}:copy`;

  const renderPlayButton = () => {
    const content = (
      <LinearGradient
        colors={[...PLAY_GRADIENT]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 0}}
        style={styles.playBtnInner}>
        {isResolving ? (
          <>
            <LiquidRingSpinner
              size={20}
              strokeWidth={2.5}
              accessibilityLabel="Resolving source"
            />
            <Text style={styles.playBtnText}>Resolving...</Text>
          </>
        ) : (
          <>
            <MaterialCommunityIcons name="play" size={20} color="#FFFFFF" />
            <Text style={styles.playBtnText}>Play Now</Text>
          </>
        )}
      </LinearGradient>
    );

    if (isTV) {
      return (
        <TVFocusable
          registerScreenFocus={false}
          hasTVPreferredFocus={index === 0 && !hasDubs}
          onPress={() => onPlay()}
          onFocus={onFocusCard}
          disabled={isResolving}
          focusBorderColor={focusBorderColor}
          borderRadius={14}
          accessibilityRole="button"
          accessibilityLabel={`Play ${match.post.title} from ${match.providerName}`}
          style={styles.playBtnTouch}>
          {content}
        </TVFocusable>
      );
    }

    return (
      <BouncyPressable
        onPress={() => onPlay()}
        disabled={isResolving}
        pressScale={0.95}
        hapticPreset="lightTap"
        accessibilityRole="button"
        accessibilityLabel={`Play ${match.post.title} from ${match.providerName}`}
        containerStyle={styles.playBtnFlex}>
        <View style={styles.playBtnTouch}>{content}</View>
      </BouncyPressable>
    );
  };

  const renderMoreButton = () => {
    const moreInner = (
      <View style={[styles.moreBtn, actionsOpen && styles.moreBtnActive]}>
        <Text
          style={[
            styles.moreBtnText,
            actionsOpen && styles.moreBtnTextActive,
          ]}>
          More
        </Text>
        <Animated.View style={chevronAnimatedStyle}>
          <MaterialCommunityIcons
            name="chevron-down"
            size={18}
            color={
              actionsOpen
                ? ALTSTREAM_COLORS.accents.skyDeep
                : ALTSTREAM_COLORS.text.primary
            }
          />
        </Animated.View>
      </View>
    );

    if (isTV) {
      return (
        <TVFocusable
          registerScreenFocus={false}
          onPress={onToggleActions}
          focusBorderColor={focusBorderColor}
          borderRadius={14}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${match.providerName}`}
          accessibilityState={{expanded: actionsOpen}}>
          {moreInner}
        </TVFocusable>
      );
    }

    return (
      <BouncyPressable
        onPress={onToggleActions}
        pressScale={0.92}
        hapticPreset="lightTap"
        accessibilityRole="button"
        accessibilityLabel={`More options for ${match.providerName}`}
        accessibilityState={{expanded: actionsOpen}}>
        {moreInner}
      </BouncyPressable>
    );
  };

  return (
    <View
      style={[
        styles.cardContainer,
        hasDubs ? styles.cardContainerActive : styles.cardContainerDefault,
      ]}>
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(255, 255, 255, 0.94)',
          'rgba(248, 250, 252, 0.84)',
          'rgba(240, 249, 255, 0.78)',
        ]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={StyleSheet.absoluteFill}
      />

      {/* Top Row: Larger 68x98 Poster + Bold Title + Color-Coded Pills */}
      <View style={styles.topRow}>
        <View style={styles.posterFrame}>
          {match.post.image && !posterFailed ? (
            <Image
              source={{uri: match.post.image}}
              onError={() => setPosterFailed(true)}
              resizeMode="cover"
              style={styles.posterImg}
            />
          ) : (
            <View style={styles.posterFallback}>
              <LinearGradient
                colors={[...POSTER_FALLBACK_GRADIENT]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={StyleSheet.absoluteFill}
              />
              <MaterialCommunityIcons
                name="movie-open-outline"
                size={26}
                color={ALTSTREAM_COLORS.accents.sky}
              />
              <Text numberOfLines={1} style={styles.posterFallbackLabel}>
                {match.providerName.slice(0, 6).toUpperCase()}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.infoCol}>
          <Text
            numberOfLines={compact ? 1 : 2}
            style={styles.titleText}>
            {match.post.title}
          </Text>

          <View style={styles.badgesWrap}>
            {/* Provider Name (Amber badge) */}
            <View style={[styles.badgePill, styles.badgeAmber]}>
              <MaterialCommunityIcons
                name={isPinned ? 'pin' : 'server-network'}
                size={12}
                color={ALTSTREAM_COLORS.accents.amberDeep}
              />
              <Text numberOfLines={1} style={styles.badgeAmberText}>
                {match.providerName}
              </Text>
            </View>

            {/* Quality / Audio stream tags */}
            {showTags &&
              streamTags.map(tag => {
                const isAudioTag =
                  tag === 'Hindi' ||
                  tag === 'Dual Audio' ||
                  tag === 'Multi Audio';
                const isQualityTag =
                  tag === '4K' ||
                  tag === '1080p' ||
                  tag === '720p' ||
                  tag === '480p';
                return (
                  <View
                    key={tag}
                    style={[
                      styles.badgePill,
                      isAudioTag
                        ? styles.badgeEmerald
                        : isQualityTag
                          ? styles.badgeSky
                          : styles.badgeAmber,
                    ]}>
                    <Text
                      style={
                        isAudioTag
                          ? styles.badgeEmeraldText
                          : isQualityTag
                            ? styles.badgeSkyText
                            : styles.badgeAmberText
                      }>
                      {tag}
                    </Text>
                  </View>
                );
              })}

            {/* Match Quality Pill (Partial hidden whenever an exact match exists) */}
            {showMatchBadge ? (
              <View
                style={[
                  styles.badgePill,
                  {
                    backgroundColor: qualityBadge.bg,
                    borderColor: qualityBadge.border,
                  },
                ]}>
                <Text style={[styles.badgeLabelText, {color: qualityBadge.text}]}>
                  {qualityBadge.label}
                </Text>
              </View>
            ) : null}

            {/* Provider Latency Pill */}
            {health?.latencyMs ? (
              <View
                style={[
                  styles.badgePill,
                  health.status === 'fast'
                    ? styles.badgeEmerald
                    : styles.badgeCyan,
                ]}>
                <Text
                  style={
                    health.status === 'fast'
                      ? styles.badgeEmeraldText
                      : styles.badgeCyanText
                  }>
                  {health.latencyMs}ms
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* Expandable 2-Column Audio / Dub Track Picker Grid */}
      {hasDubs && dubBuckets ? (
        <Animated.View
          entering={FadeInDown.springify().damping(15).stiffness(240)}
          style={styles.dubTray}>
          <View style={styles.dubTrayHeader}>
            <MaterialCommunityIcons
              name="headphones"
              size={16}
              color={ALTSTREAM_COLORS.accents.emeraldDeep}
            />
            <Text style={styles.dubTrayTitle}>
              Choose Audio / Dub Track ({dubBuckets.length})
            </Text>
          </View>

          <View style={styles.dubGrid}>
            {dubBuckets.map((dub, idx) => {
              const displayLabel = formatDubTrackLabel(dub.label);
              const preferred = isPreferredDubTrack(dub.label, preferredAudio);

              const pillBody = (
                <View
                  style={[
                    styles.dubPillInner,
                    preferred ? styles.dubPillPreferred : styles.dubPillDefault,
                  ]}>
                  <View
                    style={[
                      styles.dubIconCircle,
                      preferred
                        ? styles.dubIconCirclePreferred
                        : styles.dubIconCircleDefault,
                    ]}>
                    <MaterialCommunityIcons
                      name={preferred ? 'volume-high' : 'play-circle-outline'}
                      size={16}
                      color={
                        preferred
                          ? '#FFFFFF'
                          : ALTSTREAM_COLORS.accents.skyDeep
                      }
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.dubLabel,
                      preferred
                        ? styles.dubLabelPreferred
                        : styles.dubLabelDefault,
                    ]}>
                    {displayLabel}
                  </Text>
                </View>
              );

              if (isTV) {
                return (
                  <View key={dub.id} style={styles.dubGridItem}>
                    <TVFocusable
                      registerScreenFocus={false}
                      hasTVPreferredFocus={index === 0 && idx === 0}
                      onPress={() => onPlay(dub)}
                      focusBorderColor={focusBorderColor}
                      borderRadius={16}
                      accessibilityRole="button"
                      accessibilityLabel={`Play ${displayLabel} on ${match.providerName}`}>
                      {pillBody}
                    </TVFocusable>
                  </View>
                );
              }

              return (
                <View key={dub.id} style={styles.dubGridItem}>
                  <BouncyPressable
                    onPress={() => onPlay(dub)}
                    pressScale={0.94}
                    hapticPreset="softSelect"
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${displayLabel} on ${match.providerName}`}>
                    {pillBody}
                  </BouncyPressable>
                </View>
              );
            })}
          </View>
        </Animated.View>
      ) : null}

      {/* Big Primary Action Row (Full-Height Play Button + 46x46 More Droplet) */}
      <View style={styles.primaryActionRow}>
        {renderPlayButton()}
        {renderMoreButton()}
      </View>

      {/* Inline Secondary Actions Drawer (No Nested Overlay Popup!) */}
      {actionsOpen ? (
        <Animated.View
          entering={FadeInDown.springify().damping(16).stiffness(260)}
          style={styles.inlineActionsDrawer}>
          {[
            {
              id: 'external',
              label: 'External Player (VLC / MX)',
              icon: 'open-in-new' as const,
              accentBg: 'rgba(14, 165, 233, 0.14)',
              accentColor: ALTSTREAM_COLORS.accents.skyDeep,
              loading: isExternalLoading,
              onPress: onExternalPlayer,
            },
            {
              id: 'copy',
              label: 'Copy Stream URL',
              icon: 'content-copy' as const,
              accentBg: 'rgba(16, 185, 129, 0.14)',
              accentColor: ALTSTREAM_COLORS.accents.emeraldDeep,
              loading: isCopyLoading,
              onPress: onCopyLink,
            },
            {
              id: 'pin',
              label: isPinned
                ? `Unpin ${match.providerName}`
                : 'Pin Provider',
              icon: (isPinned ? 'pin-off' : 'pin') as 'pin-off' | 'pin',
              accentBg: 'rgba(245, 158, 11, 0.14)',
              accentColor: ALTSTREAM_COLORS.accents.amberDeep,
              loading: false,
              onPress: onTogglePin,
            },
            {
              id: 'raw',
              label: 'Open Source Page',
              icon: 'web' as const,
              accentBg: 'rgba(15, 23, 42, 0.08)',
              accentColor: ALTSTREAM_COLORS.text.primary,
              loading: false,
              onPress: onOpenRawPage,
            },
          ].map(action => (
            <BouncyPressable
              key={action.id}
              onPress={action.onPress}
              disabled={actionLoadingKey !== null}
              pressScale={0.96}
              hapticPreset="softSelect"
              accessibilityRole="button"
              accessibilityLabel={action.label}>
              <View style={styles.drawerActionBtn}>
                <View
                  style={[
                    styles.drawerActionIcon,
                    {backgroundColor: action.accentBg},
                  ]}>
                  {action.loading ? (
                    <LiquidRingSpinner size={16} strokeWidth={2} />
                  ) : (
                    <MaterialCommunityIcons
                      name={action.icon}
                      size={17}
                      color={action.accentColor}
                    />
                  )}
                </View>
                <Text numberOfLines={1} style={styles.drawerActionText}>
                  {action.label}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color={ALTSTREAM_COLORS.text.muted}
                />
              </View>
            </BouncyPressable>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  cardContainerDefault: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderColor: 'rgba(255, 255, 255, 0.98)',
  },
  cardContainerActive: {
    backgroundColor: 'rgba(240, 249, 255, 0.94)',
    borderColor: 'rgba(14, 165, 233, 0.42)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
  },
  posterFrame: {
    width: 68,
    height: 98,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.9)',
  },
  posterImg: {
    width: '100%',
    height: '100%',
  },
  posterFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    gap: 5,
  },
  posterFallbackLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  titleText: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeLabelText: {
    fontSize: 11,
    fontWeight: '800',
  },
  badgeAmber: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.36)',
  },
  badgeAmberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  badgeSky: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
    borderColor: 'rgba(14, 165, 233, 0.36)',
  },
  badgeSkyText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369A1',
  },
  badgeEmerald: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.38)',
  },
  badgeEmeraldText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#047857',
  },
  badgeCyan: {
    backgroundColor: 'rgba(6, 182, 212, 0.14)',
    borderColor: 'rgba(6, 182, 212, 0.36)',
  },
  badgeCyanText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0E7490',
  },
  dubTray: {
    backgroundColor: 'rgba(248, 250, 252, 0.92)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.28)',
    padding: 10,
    gap: 9,
  },
  dubTrayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dubTrayTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  dubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  dubGridItem: {
    width: '48.5%',
  },
  dubPillInner: {
    minHeight: 46,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  dubPillDefault: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(14, 165, 233, 0.28)',
  },
  dubPillPreferred: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.48)',
  },
  dubIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dubIconCircleDefault: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  dubIconCirclePreferred: {
    backgroundColor: '#10B981',
  },
  dubLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  dubLabelDefault: {
    color: ALTSTREAM_COLORS.text.primary,
  },
  dubLabelPreferred: {
    color: '#047857',
  },
  primaryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playBtnFlex: {
    flex: 1,
  },
  playBtnTouch: {
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 5},
    shadowOpacity: 0.26,
    shadowRadius: 10,
    elevation: 4,
  },
  playBtnInner: {
    height: 46,
    borderRadius: 14,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.42)',
  },
  playBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  moreBtn: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(14, 165, 233, 0.10)',
    borderWidth: 1.5,
    borderColor: 'rgba(14, 165, 233, 0.30)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  moreBtnActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.18)',
    borderColor: '#0EA5E9',
  },
  moreBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: ALTSTREAM_COLORS.text.primary,
  },
  moreBtnTextActive: {
    color: ALTSTREAM_COLORS.accents.skyDeep,
  },
  inlineActionsDrawer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.08)',
    gap: 8,
  },
  drawerActionBtn: {
    minHeight: 44,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(248, 250, 252, 0.96)',
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  drawerActionIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerActionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: ALTSTREAM_COLORS.text.primary,
  },
});

export default React.memo(SourceResultCard);
