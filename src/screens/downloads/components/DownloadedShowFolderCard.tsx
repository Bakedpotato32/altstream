import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useMemo} from 'react';
import {Image, Pressable, View} from 'react-native';
import Animated, {FadeIn, LinearTransition} from 'react-native-reanimated';
import AppText from '../../../components/ui/Text';
import {
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  FluidPressable,
  PrismGlassCard,
} from '../../../components/ui';
import {WaterDropButton} from '../../../components/player/WaterDropButton';
import {formatDownloadBytes} from '../../../lib/downloadFormatting';
import {
  sortDownloadedEpisodes,
  type DownloadedMediaGroup,
} from '../../../lib/downloadLibrary';
import {watchProgressStorage, type WatchProgress} from '../../../lib/storage';
import type {DownloadItem} from '../../../lib/zustand/downloadsStore';

const getEpisodeProgress = (item: DownloadItem): WatchProgress | null => {
  return (
    watchProgressStorage.getProgress(item.filePath) ||
    (item.sourceLink ? watchProgressStorage.getProgress(item.sourceLink) : null) ||
    null
  );
};

export const pickNextDownloadEpisode = (
  items: DownloadItem[],
): DownloadItem | undefined => {
  const sorted = sortDownloadedEpisodes(items);
  if (sorted.length === 0) {
    return undefined;
  }
  // Prefer the first episode currently in progress or not yet finished (>= 90%).
  const nextUnfinished = sorted.find(ep => {
    const progress = getEpisodeProgress(ep);
    if (!progress || progress.duration <= 0) {
      return true;
    }
    return progress.position / progress.duration < 0.9;
  });
  return nextUnfinished || sorted[0];
};

interface DownloadedShowFolderCardProps {
  group: DownloadedMediaGroup;
  expanded: boolean;
  selectionMode: boolean;
  selected: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onLongPressSelect: () => void;
  onPlayEpisode: (item: DownloadItem) => void;
  onOpenDetails: () => void;
}

export const DownloadedShowFolderCard: React.FC<DownloadedShowFolderCardProps> = ({
  group,
  expanded,
  selectionMode,
  selected,
  onToggleExpand,
  onToggleSelect,
  onLongPressSelect,
  onPlayEpisode,
  onOpenDetails,
}) => {
  const sortedEpisodes = useMemo(
    () => sortDownloadedEpisodes(group.items),
    [group.items],
  );

  const nextEpisode = useMemo(
    () => pickNextDownloadEpisode(sortedEpisodes),
    [sortedEpisodes],
  );

  const totalBytes = useMemo(
    () =>
      group.items.reduce(
        (sum, entry) => sum + (entry.totalBytes || entry.downloadedBytes || 0),
        0,
      ),
    [group.items],
  );

  const episodeCount = sortedEpisodes.length;
  const isSingleMovie =
    episodeCount === 1 && sortedEpisodes[0]?.type === 'movie';
  const nextLabel = nextEpisode
    ? nextEpisode.episodeName ||
      (isSingleMovie ? 'Ready to play' : nextEpisode.title)
    : '';

  const handleHeaderPress = () => {
    if (selectionMode) {
      onToggleSelect();
      return;
    }
    onToggleExpand();
  };

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(16).stiffness(220)}
      style={{marginBottom: 12}}>
      <PrismGlassCard
        accent={selected ? 'emerald' : 'sky'}
        elevated
        radius={22}
        padding={0}
        borderColor={
          selected ? ALTSTREAM_COLORS.accents.emerald : undefined
        }>
        <Pressable
          onPress={handleHeaderPress}
          onLongPress={onLongPressSelect}
          accessibilityRole="button"
          accessibilityLabel={`${group.title} folder, ${episodeCount} ${
            episodeCount === 1 ? 'episode' : 'episodes'
          }`}
          accessibilityState={{expanded}}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 12,
          }}>
          {/* Poster + Folder / Selection Badge */}
          <View
            style={{
              width: 56,
              height: 78,
              borderRadius: 14,
              overflow: 'hidden',
              backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.72)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {group.poster ? (
              <Image
                source={{uri: group.poster}}
                resizeMode="cover"
                resizeMethod="resize"
                style={{width: '100%', height: '100%'}}
              />
            ) : (
              <MaterialCommunityIcons
                name="folder-play-outline"
                size={26}
                color={ALTSTREAM_COLORS.accents.sky}
              />
            )}
            {selectionMode ? (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: selected
                    ? ALTSTREAM_COLORS.accents.emerald
                    : 'rgba(15, 23, 42, 0.56)',
                  borderWidth: 1.5,
                  borderColor: '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {selected ? (
                  <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
                ) : null}
              </View>
            ) : (
              <View
                style={{
                  position: 'absolute',
                  bottom: 5,
                  right: 5,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 999,
                  backgroundColor: 'rgba(15, 23, 42, 0.72)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.3)',
                }}>
                <AppText
                  role="labelSmall"
                  style={{color: '#FFFFFF', fontWeight: '800', fontSize: 10}}>
                  {episodeCount}
                </AppText>
              </View>
            )}
          </View>

          {/* Show Metadata & Next Up */}
          <View style={{flex: 1, minWidth: 0, gap: 4}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
              <MaterialCommunityIcons
                name={expanded ? 'folder-open-outline' : 'folder-outline'}
                size={15}
                color={ALTSTREAM_COLORS.accents.sky}
              />
              <AppText
                role="titleMediumEmphasized"
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: ALTSTREAM_COLORS.text.primary,
                  fontWeight: '800',
                }}>
                {group.title}
              </AppText>
            </View>

            <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6}}>
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                  borderWidth: 1,
                  borderColor: 'rgba(14, 165, 233, 0.25)',
                }}>
                <AppText
                  role="labelSmall"
                  style={{
                    color: ALTSTREAM_COLORS.accents.sky,
                    fontWeight: '700',
                  }}>
                  {isSingleMovie
                    ? '1 Movie'
                    : `${episodeCount} ${episodeCount === 1 ? 'Episode' : 'Episodes'}`}
                </AppText>
              </View>
              {totalBytes > 0 ? (
                <AppText
                  role="labelSmall"
                  style={{color: ALTSTREAM_COLORS.text.secondary, fontWeight: '600'}}>
                  {formatDownloadBytes(totalBytes)}
                </AppText>
              ) : null}
            </View>

            {nextLabel ? (
              <AppText
                role="labelSmall"
                numberOfLines={1}
                style={{color: ALTSTREAM_COLORS.text.secondary}}>
                Next: {nextLabel}
              </AppText>
            ) : null}

            {/* Primary 1-tap Play Next + Manage actions */}
            {!selectionMode && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 4,
                }}>
                {nextEpisode ? (
                  <WaterDropButton
                    accessibilityRole="button"
                    accessibilityLabel={`Play Next for ${group.title}`}
                    onPress={() => onPlayEpisode(nextEpisode)}
                    borderRadius={999}
                    backgroundColor={ALTSTREAM_COLORS.accents.emeraldSoft}
                    rimColor="rgba(16, 185, 129, 0.48)"
                    sheenColors={[
                      'rgba(255, 255, 255, 0.8)',
                      'rgba(255, 255, 255, 0.16)',
                    ]}
                    rippleColor="rgba(16, 185, 129, 0.52)"
                    style={{height: 32, paddingHorizontal: 12}}
                    contentStyle={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                    }}>
                    <MaterialCommunityIcons
                      name="play"
                      size={15}
                      color={ALTSTREAM_COLORS.accents.emerald}
                    />
                    <AppText
                      role="labelSmall"
                      style={{
                        color: ALTSTREAM_COLORS.accents.emerald,
                        fontWeight: '800',
                      }}>
                      {isSingleMovie ? 'Play' : 'Play Next'}
                    </AppText>
                  </WaterDropButton>
                ) : null}

                <WaterDropButton
                  accessibilityRole="button"
                  accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${group.title}`}
                  onPress={onToggleExpand}
                  size={32}
                  backgroundColor={ALTSTREAM_GLASS.surfaceElevated}
                  rimColor="rgba(255, 255, 255, 0.82)"
                  sheenColors={[
                    'rgba(255, 255, 255, 0.8)',
                    'rgba(255, 255, 255, 0.14)',
                  ]}
                  rippleColor="rgba(14, 165, 233, 0.42)">
                  <MaterialCommunityIcons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={ALTSTREAM_COLORS.text.primary}
                  />
                </WaterDropButton>
              </View>
            )}
          </View>
        </Pressable>

        {/* Collapsible Episode Drawer */}
        {expanded && !selectionMode ? (
          <Animated.View
            entering={FadeIn.duration(180)}
            style={{
              borderTopWidth: 1,
              borderTopColor: 'rgba(15, 23, 42, 0.08)',
              paddingHorizontal: 12,
              paddingTop: 10,
              paddingBottom: 12,
              gap: 8,
            }}>
            {sortedEpisodes.map((ep, idx) => {
              const progress = getEpisodeProgress(ep);
              const pct =
                progress && progress.duration > 0
                  ? Math.min(
                      100,
                      Math.round((progress.position / progress.duration) * 100),
                    )
                  : 0;
              const isNext = nextEpisode?.id === ep.id;

              return (
                <FluidPressable
                  key={ep.id}
                  onPress={() => onPlayEpisode(ep)}
                  accessibilityRole="button"
                  accessibilityLabel={`Play ${ep.episodeName || ep.title}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 9,
                    borderRadius: 14,
                    backgroundColor: isNext
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(255, 255, 255, 0.56)',
                    borderWidth: 1,
                    borderColor: isNext
                      ? 'rgba(16, 185, 129, 0.34)'
                      : 'rgba(255, 255, 255, 0.78)',
                  }}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 10,
                      backgroundColor: isNext
                        ? ALTSTREAM_COLORS.accents.emerald
                        : ALTSTREAM_COLORS.accents.skySoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="play"
                      size={16}
                      color={isNext ? '#FFFFFF' : ALTSTREAM_COLORS.accents.sky}
                    />
                  </View>

                  <View style={{flex: 1, minWidth: 0, gap: 3}}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}>
                      <AppText
                        role="labelMediumEmphasized"
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          color: ALTSTREAM_COLORS.text.primary,
                          fontWeight: isNext ? '800' : '600',
                        }}>
                        {ep.episodeName || ep.title || `Episode ${idx + 1}`}
                      </AppText>
                      <AppText
                        role="labelSmall"
                        style={{color: ALTSTREAM_COLORS.text.secondary}}>
                        {ep.totalBytes > 0
                          ? formatDownloadBytes(ep.totalBytes)
                          : ''}
                        {pct > 0 ? ` • ${pct}%` : ''}
                      </AppText>
                    </View>
                    {pct > 0 ? (
                      <View
                        style={{
                          height: 4,
                          borderRadius: 999,
                          backgroundColor: 'rgba(15, 23, 42, 0.08)',
                          overflow: 'hidden',
                        }}>
                        <View
                          style={{
                            height: '100%',
                            width: `${pct}%`,
                            borderRadius: 999,
                            backgroundColor:
                              pct >= 90
                                ? ALTSTREAM_COLORS.accents.emerald
                                : ALTSTREAM_COLORS.accents.sky,
                          }}
                        />
                      </View>
                    ) : null}
                  </View>
                </FluidPressable>
              );
            })}

            <FluidPressable
              onPress={onOpenDetails}
              accessibilityRole="button"
              accessibilityLabel={`Open full folder for ${group.title}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 8,
                borderRadius: 12,
                backgroundColor: 'rgba(14, 165, 233, 0.1)',
                borderWidth: 1,
                borderColor: 'rgba(14, 165, 233, 0.22)',
                marginTop: 2,
              }}>
              <AppText
                role="labelSmall"
                style={{
                  color: ALTSTREAM_COLORS.accents.sky,
                  fontWeight: '700',
                }}>
                Manage Episodes & Storage
              </AppText>
              <MaterialCommunityIcons
                name="arrow-right"
                size={15}
                color={ALTSTREAM_COLORS.accents.sky}
              />
            </FluidPressable>
          </Animated.View>
        ) : null}
      </PrismGlassCard>
    </Animated.View>
  );
};

export default React.memo(DownloadedShowFolderCard);
