import React, {useCallback, useEffect, useState} from 'react';
import {
  FlatList,
  Image,
  RefreshControl,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {
  FluidPressable,
  PrismGlassCard,
  PrismPill,
  PrismSkeletonBox,
  haptics,
} from '../ui';
import AppText from '../ui/Text';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
} from '../ui/altstreamTheme';
import {
  formatAiringCountdown,
  getTodayAiringSchedule,
  type AiringScheduleItem,
} from '../../lib/trackers';
import type {DiscoveryItem} from '../../lib/discovery/types';
import useTitlePreviewStore from '../../lib/zustand/titlePreviewStore';
import {useFloatingTabBarInset} from '../navigation/FloatingTabBarInsetContext';

interface AiringScheduleViewProps {
  onSelectEntry: (
    item: DiscoveryItem,
    options?: {autoPlay?: boolean; targetEpisode?: number},
  ) => void;
}

export const AiringScheduleView: React.FC<AiringScheduleViewProps> = ({
  onSelectEntry,
}) => {
  const floatingTabBarInset = useFloatingTabBarInset();
  const [items, setItems] = useState<AiringScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filterMode, setFilterMode] = useState<'all' | 'aired' | 'upcoming'>('all');

  const loadSchedule = useCallback(async (force = false) => {
    try {
      setError(null);
      const data = await getTodayAiringSchedule(force);
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load airing schedule',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule(false);
  }, [loadSchedule]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const filteredItems = items.filter(it => {
    const aired = it.airingAtMs <= nowMs;
    if (filterMode === 'aired') return aired;
    if (filterMode === 'upcoming') return !aired;
    return true;
  });

  if (loading && items.length === 0) {
    return (
      <View style={{flex: 1, paddingHorizontal: 16, paddingTop: 10, gap: 12}}>
        {[0, 1, 2, 3, 4].map(i => (
          <PrismGlassCard key={i} accent="orange" radius={20} elevation="soft">
            <View style={{flexDirection: 'row', padding: 12, gap: 12, alignItems: 'center'}}>
              <PrismSkeletonBox width={58} height={84} borderRadius={12} />
              <View style={{flex: 1, gap: 8}}>
                <PrismSkeletonBox width="78%" height={16} borderRadius={6} />
                <PrismSkeletonBox width="45%" height={13} borderRadius={6} />
                <PrismSkeletonBox width="56%" height={24} borderRadius={999} />
              </View>
            </View>
          </PrismGlassCard>
        ))}
      </View>
    );
  }

  return (
    <FlatList
      data={filteredItems}
      keyExtractor={item => item.id}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void loadSchedule(true);
          }}
          tintColor={ALTSTREAM_COLORS.accents.sky}
        />
      }
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: 6,
        paddingBottom: 28 + floatingTabBarInset,
        gap: 11,
      }}
      ListHeaderComponent={
        <View style={{gap: 10, marginBottom: 4}}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
              <View
                style={{
                  width: 4,
                  height: 18,
                  borderRadius: 2,
                  backgroundColor: ALTSTREAM_COLORS.accents.amber,
                }}
              />
              <AppText
                role="titleMediumEmphasized"
                style={{color: ALTSTREAM_COLORS.text.primary, fontWeight: '800'}}>
                Airing Today
              </AppText>
            </View>
            <AppText
              role="labelSmall"
              style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '700'}}>
              AniList + TMDB Live
            </AppText>
          </View>

          <View style={{flexDirection: 'row', gap: 8}}>
            <PrismPill
              label="All Today"
              accent="sky"
              active={filterMode === 'all'}
              onPress={() => setFilterMode('all')}
            />
            <PrismPill
              label="Aired Now"
              accent="emerald"
              active={filterMode === 'aired'}
              onPress={() => setFilterMode('aired')}
            />
            <PrismPill
              label="Upcoming"
              accent="orange"
              active={filterMode === 'upcoming'}
              onPress={() => setFilterMode('upcoming')}
            />
          </View>
        </View>
      }
      ListEmptyComponent={
        <PrismGlassCard
          accent="coral"
          radius={22}
          elevation="soft"
          style={{padding: 20, alignItems: 'center', marginTop: 12}}>
          <MaterialCommunityIcons
            name="calendar-clock-outline"
            size={30}
            color={ALTSTREAM_COLORS.accents.coralDeep}
          />
          <AppText
            role="titleSmall"
            style={{
              color: ALTSTREAM_COLORS.text.primary,
              fontWeight: '800',
              marginTop: 8,
            }}>
            {error ? 'Schedule unavailable' : 'No episodes in this window'}
          </AppText>
          <AppText
            role="bodySmall"
            style={{
              color: ALTSTREAM_COLORS.text.secondary,
              marginTop: 4,
              textAlign: 'center',
            }}>
            {error || 'Pull down to refresh today’s airing timetable.'}
          </AppText>
        </PrismGlassCard>
      }
      renderItem={({item}) => {
        const status = formatAiringCountdown(item.airingAtMs, nowMs);
        const airClock = new Date(item.airingAtMs).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <FluidPressable
            onPress={() => {
              haptics.lightTap();
              onSelectEntry(
                item.discoveryItem,
                status.aired
                  ? {autoPlay: true, targetEpisode: item.episodeNumber}
                  : undefined,
              );
            }}
            onLongPress={() => {
              haptics.mediumImpact();
              useTitlePreviewStore.getState().showPreview({
                dismissOnRelease: false,
                peek: {
                  title: item.title,
                  poster: item.poster,
                  backdrop: item.backdrop || item.poster,
                  year: item.year,
                  rating: item.rating,
                  mediaType: item.mediaType,
                  overview: item.overview,
                  link: item.discoveryItem.id,
                  discoveryItem: item.discoveryItem,
                },
                onOpenDetails: () => onSelectEntry(item.discoveryItem),
                onPlayNow: () =>
                  onSelectEntry(item.discoveryItem, {
                    autoPlay: true,
                    targetEpisode: item.episodeNumber,
                  }),
              });
            }}
            sheenBorderRadius={20}
            hapticPreset="lightTap">
            <PrismGlassCard
              accent={status.aired ? 'emerald' : 'orange'}
              radius={20}
              elevation="soft">
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: 11,
                  gap: 12,
                }}>
                {item.poster ? (
                  <Image
                    source={{uri: item.poster}}
                    style={{
                      width: 58,
                      height: 84,
                      borderRadius: 12,
                      backgroundColor: '#E2E8F0',
                    }}
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    style={{
                      width: 58,
                      height: 84,
                      borderRadius: 12,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="television-play"
                      size={24}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                  </View>
                )}

                <View style={{flex: 1, gap: 6}}>
                  <AppText
                    numberOfLines={2}
                    role="titleSmall"
                    style={{
                      color: ALTSTREAM_COLORS.text.primary,
                      fontWeight: '800',
                      lineHeight: 19,
                    }}>
                    {item.title}
                  </AppText>

                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}>
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
                        borderWidth: 1,
                        borderColor: ALTSTREAM_BORDERS.subtleSlate,
                      }}>
                      <AppText
                        role="labelSmall"
                        style={{
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: '700',
                        }}>
                        E{item.episodeNumber}
                        {item.totalEpisodes ? ` / ${item.totalEpisodes}` : ''}
                      </AppText>
                    </View>
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.text.secondary,
                        fontWeight: '600',
                      }}>
                      {item.mediaType === 'anime' ? 'Anime' : 'Series'} • {airClock}
                    </AppText>
                  </View>

                  <View style={{flexDirection: 'row', alignItems: 'center'}}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: status.aired
                          ? ALTSTREAM_COLORS.accents.emeraldSoft
                          : ALTSTREAM_COLORS.accents.amberSoft,
                        borderWidth: 1,
                        borderColor: status.aired
                          ? 'rgba(16, 185, 129, 0.35)'
                          : 'rgba(245, 158, 11, 0.35)',
                      }}>
                      <MaterialCommunityIcons
                        name={status.aired ? 'play-circle' : 'clock-outline'}
                        size={14}
                        color={
                          status.aired
                            ? ALTSTREAM_COLORS.accents.emeraldDeep
                            : ALTSTREAM_COLORS.accents.amberDeep
                        }
                      />
                      <AppText
                        role="labelSmall"
                        style={{
                          color: status.aired
                            ? ALTSTREAM_COLORS.accents.emeraldDeep
                            : ALTSTREAM_COLORS.accents.amberDeep,
                          fontWeight: '800',
                        }}>
                        {status.label}
                      </AppText>
                    </View>
                  </View>
                </View>
              </View>
            </PrismGlassCard>
          </FluidPressable>
        );
      }}
    />
  );
};
