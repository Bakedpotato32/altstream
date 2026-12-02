import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, {useState} from 'react';
import {Image, Text, View} from 'react-native';
import {TVFocusable} from '../../../components/tv';
import {useTVFocusBorderColor} from '../../../lib/tv/useTVFocusBorderColor';
import {
  formatDownloadBytes,
  formatDownloadProgressLabel,
  formatDownloadSpeed,
} from '../../../lib/downloadFormatting';
import type {
  DownloadItem,
  DownloadStatus,
} from '../../../lib/zustand/downloadsStore';
import {useM3Colors} from '../../../theme/M3PaletteContext';
import DownloadProgressBar from './DownloadProgressBar';
import DownloadConnectionsPanel from './DownloadConnectionsPanel';
import useDownloadConnectionsStore from '../../../lib/zustand/downloadConnectionsStore';
import {
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  PrismGlassCard,
} from '../../../components/ui';
import {WaterDropButton} from '../../../components/player/WaterDropButton';

const statusLabels: Record<DownloadStatus, string> = {
  queued: 'Queued',
  starting: 'Starting',
  downloading: 'Downloading',
  pausing: 'Pausing',
  paused: 'Paused',
  finalizing: 'Finalizing',
  completed: 'Completed',
  interrupted: 'Interrupted',
  error: 'Failed',
  missing: 'Missing',
  canceling: 'Canceling',
};

const getSubtitle = (item: DownloadItem): string => {
  if (item.type === 'movie') {
    return 'Movie';
  }
  return (
    [item.seasonTitle, item.episodeName].filter(Boolean).join(' • ') ||
    'Episode'
  );
};

const CurrentDownloadRow = ({
  item,
  primary,
  onCancel,
  onPause,
  onResume,
  onRetry,
  onStartNow,
  firstActionRef,
  onFirstActionLayout,
}: {
  item: DownloadItem;
  primary: string;
  onCancel: () => void;
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onStartNow: () => void;
  firstActionRef?: React.RefObject<View | null>;
  onFirstActionLayout?: () => void;
}) => {
  const colors = useM3Colors();
  const focusBorderColor = useTVFocusBorderColor();
  const progress =
    item.totalBytes > 0 ? item.downloadedBytes / item.totalBytes : 0;
  const failed = item.status === 'error' || item.status === 'interrupted';
  const canCancel = item.status !== 'canceling';
  const details = useDownloadConnectionsStore(
    state => state.details[item.id],
  );
  const [expanded, setExpanded] = useState(false);
  const showDetails = expanded && details && item.totalBytes > 0;

  const progressPct =
    item.totalBytes > 0
      ? Math.min(100, Math.round((item.downloadedBytes / item.totalBytes) * 100))
      : null;

  return (
    <PrismGlassCard
      accent={failed ? 'coral' : item.status === 'paused' ? 'neutral' : 'sky'}
      elevated
      radius={22}
      padding={14}
      style={{marginBottom: 12}}>
      <TVFocusable
        testID={`download-details-${item.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? 'Hide' : 'Show'} connections for ${item.title}`}
        accessibilityState={{expanded}}
        disabled={!details}
        onPress={() => setExpanded(value => !value)}
        borderRadius={16}
        focusBorderColor={focusBorderColor}
        style={{flexDirection: 'row'}}>
        <View
          className="h-24 w-16 overflow-hidden"
          style={{
            backgroundColor: colors.surfaceContainerHighest,
            borderRadius: 16,
          }}>
          {item.poster ? (
            <Image
              source={{uri: item.poster}}
              className="h-full w-full"
              resizeMode="cover"
              resizeMethod="resize"
            />
          ) : (
            <View className="h-full w-full items-center justify-center">
              <MaterialCommunityIcons
                name="movie-open-outline"
                size={26}
                color={primary}
              />
            </View>
          )}
        </View>
        <View className="ml-3 flex-1">
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-1">
              <Text
                className="text-base font-semibold"
                style={{color: colors.onSurface}}
                numberOfLines={2}>
                {item.title}
              </Text>
              <Text
                className="mt-1 text-xs"
                style={{color: colors.onSurfaceVariant}}
                numberOfLines={1}>
                {getSubtitle(item)}
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: failed
                  ? ALTSTREAM_COLORS.accents.coralSoft
                  : item.status === 'paused'
                    ? ALTSTREAM_COLORS.accents.amberSoft
                    : ALTSTREAM_COLORS.accents.skySoft,
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.72)',
              }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: failed
                    ? ALTSTREAM_COLORS.accents.coral
                    : item.status === 'paused'
                      ? ALTSTREAM_COLORS.accents.amber
                      : ALTSTREAM_COLORS.accents.sky,
                }}>
                {statusLabels[item.status]}
                {progressPct !== null && !failed ? ` • ${progressPct}%` : ''}
              </Text>
              {details ? (
                <MaterialCommunityIcons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={
                    failed
                      ? ALTSTREAM_COLORS.accents.coral
                      : ALTSTREAM_COLORS.accents.sky
                  }
                />
              ) : null}
            </View>
          </View>

          <View className="mt-3">
            <DownloadProgressBar
              progress={progress}
              color={failed ? colors.error : primary}
            />
            <View className="mt-2 flex-row justify-between">
              <Text
                className="text-xs"
                style={{color: colors.onSurfaceVariant}}>
                {item.sourceType === 'hls' || item.videoType === 'm3u8'
                  ? formatDownloadProgressLabel(item)
                  : `${formatDownloadBytes(item.downloadedBytes)}${
                      item.totalBytes > 0
                        ? ` / ${formatDownloadBytes(item.totalBytes)}`
                        : ''
                    }`}
              </Text>
              {item.speed > 0 && (
                <Text
                  className="text-xs"
                  style={{color: colors.onSurfaceVariant}}>
                  {formatDownloadSpeed(item.speed)}
                </Text>
              )}
            </View>
          </View>
        </View>
      </TVFocusable>

      {showDetails && (
        <DownloadConnectionsPanel
          details={details}
          totalBytes={item.totalBytes}
          primary={primary}
        />
      )}

      {failed && item.errorMessage && (
        <Text className="mt-3 text-sm" style={{color: colors.error}}>
          {item.errorMessage}
        </Text>
      )}

      <View className="mt-3 flex-row flex-wrap items-center justify-end gap-2">
        {item.status === 'queued' && (
          <WaterDropButton
            testID={`start-now-download-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Start ${item.title} now`}
            onPress={onStartNow}
            borderRadius={999}
            backgroundColor={ALTSTREAM_COLORS.accents.skySoft}
            rimColor="rgba(14, 165, 233, 0.42)"
            sheenColors={['rgba(255, 255, 255, 0.75)', 'rgba(255, 255, 255, 0.16)']}
            rippleColor="rgba(14, 165, 233, 0.52)"
            style={{
              height: 36,
              paddingHorizontal: 13,
            }}
            contentStyle={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
            <MaterialCommunityIcons
              name="play-circle-outline"
              size={17}
              color={ALTSTREAM_COLORS.accents.sky}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: ALTSTREAM_COLORS.accents.sky,
              }}>
              Start now
            </Text>
          </WaterDropButton>
        )}
        {item.canPause && item.status === 'downloading' && (
          <WaterDropButton
            testID={`pause-download-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Pause download ${item.title}`}
            onPress={onPause}
            borderRadius={999}
            backgroundColor={ALTSTREAM_COLORS.accents.amberSoft}
            rimColor="rgba(245, 158, 11, 0.42)"
            sheenColors={['rgba(255, 255, 255, 0.75)', 'rgba(255, 255, 255, 0.16)']}
            rippleColor="rgba(245, 158, 11, 0.48)"
            style={{
              height: 36,
              paddingHorizontal: 13,
            }}
            contentStyle={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
            <MaterialCommunityIcons
              name="pause"
              size={17}
              color={ALTSTREAM_COLORS.accents.amber}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: ALTSTREAM_COLORS.text.primary,
              }}>
              Pause
            </Text>
          </WaterDropButton>
        )}
        {item.canResume && item.status === 'paused' && (
          <WaterDropButton
            testID={`resume-download-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Resume download ${item.title}`}
            onPress={onResume}
            borderRadius={999}
            backgroundColor={ALTSTREAM_COLORS.accents.emeraldSoft}
            rimColor="rgba(16, 185, 129, 0.45)"
            sheenColors={['rgba(255, 255, 255, 0.75)', 'rgba(255, 255, 255, 0.16)']}
            rippleColor="rgba(16, 185, 129, 0.52)"
            style={{
              height: 36,
              paddingHorizontal: 13,
            }}
            contentStyle={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
            <MaterialCommunityIcons
              name="play"
              size={17}
              color={ALTSTREAM_COLORS.accents.emerald}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: ALTSTREAM_COLORS.accents.emerald,
              }}>
              Resume
            </Text>
          </WaterDropButton>
        )}
        {failed && item.retryable && (
          <WaterDropButton
            accessibilityRole="button"
            accessibilityLabel={`Retry download ${item.title}`}
            onPress={onRetry}
            borderRadius={999}
            backgroundColor={ALTSTREAM_GLASS.surfaceElevated}
            rimColor="rgba(14, 165, 233, 0.4)"
            sheenColors={['rgba(255, 255, 255, 0.8)', 'rgba(255, 255, 255, 0.18)']}
            rippleColor="rgba(14, 165, 233, 0.48)"
            style={{
              height: 36,
              paddingHorizontal: 13,
            }}
            contentStyle={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
            <MaterialCommunityIcons
              name="refresh"
              size={17}
              color={ALTSTREAM_COLORS.accents.sky}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: ALTSTREAM_COLORS.accents.sky,
              }}>
              Retry
            </Text>
          </WaterDropButton>
        )}
        {canCancel && (
          <WaterDropButton
            ref={firstActionRef}
            onLayout={onFirstActionLayout}
            hasTVPreferredFocus={Boolean(firstActionRef)}
            accessibilityRole="button"
            accessibilityLabel={`Cancel download ${item.title}`}
            onPress={onCancel}
            borderRadius={999}
            backgroundColor="rgba(255, 228, 230, 0.84)"
            rimColor="rgba(244, 63, 94, 0.42)"
            sheenColors={['rgba(255, 255, 255, 0.72)', 'rgba(255, 255, 255, 0.14)']}
            rippleColor="rgba(244, 63, 94, 0.45)"
            style={{
              height: 36,
              paddingHorizontal: 13,
            }}
            contentStyle={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
            <MaterialCommunityIcons
              name="close"
              size={17}
              color={ALTSTREAM_COLORS.accents.coral}
            />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: ALTSTREAM_COLORS.accents.coral,
              }}>
              Cancel
            </Text>
          </WaterDropButton>
        )}
      </View>
    </PrismGlassCard>
  );
};

export default CurrentDownloadRow;
