import React, {useCallback, useMemo, useState} from 'react';
import {
  ImageBackground,
  LayoutChangeEvent,
  Pressable,
  Text,
  View,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import GoogleCast, {
  CastButton,
  MediaPlayerState,
  RemoteMediaClient,
  useCastDevice,
  useMediaStatus,
  useStreamPosition,
} from 'react-native-google-cast';
import {settingsStorage} from '../lib/storage';
import {BouncyPressable} from './ui/BouncyPressable';
import {
  ALTSTREAM_BORDERS,
  ALTSTREAM_COLORS,
  ALTSTREAM_GLASS,
  ALTSTREAM_SHADOWS,
} from './ui/altstreamTheme';

type CastRemotePlayerProps = {
  client: RemoteMediaClient;
  title?: string;
  subtitle?: string;
  artwork?: string;
  accentColor: string;
  onBack: () => void;
  onError?: (message: string) => void;
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }

  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds
      .toString()
      .padStart(2, '0')}`;
  }

  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
};

type IconName = React.ComponentProps<typeof MaterialIcons>['name'];

// MaterialIcons only has numbered seek glyphs for these steps.
const SEEK_BACK_ICONS: Record<number, IconName> = {
  5: 'replay-5',
  10: 'replay-10',
  30: 'replay-30',
};
const SEEK_FORWARD_ICONS: Record<number, IconName> = {
  5: 'forward-5',
  10: 'forward-10',
  30: 'forward-30',
};

const CastRemotePlayer = ({
  client,
  title,
  subtitle,
  artwork,
  accentColor,
  onBack,
  onError,
}: CastRemotePlayerProps) => {
  const device = useCastDevice({ignoreSessionUpdatesInBackground: true});
  const mediaStatus = useMediaStatus();
  const streamPosition = useStreamPosition(0.5) || 0;
  const [seekSeconds] = useState(() => settingsStorage.getSeekInterval());
  const [showTimeRemaining, setShowTimeRemaining] = useState(() =>
    settingsStorage.isShowTimeRemaining(),
  );
  const [seekBarWidth, setSeekBarWidth] = useState(0);
  const [pendingAction, setPendingAction] = useState(false);

  const duration = mediaStatus?.mediaInfo?.streamDuration || 0;
  const isPlaying = mediaStatus?.playerState === MediaPlayerState.PLAYING;
  const isBuffering =
    mediaStatus?.playerState === MediaPlayerState.BUFFERING ||
    mediaStatus?.playerState === MediaPlayerState.LOADING;
  const progress = duration > 0 ? Math.min(streamPosition / duration, 1) : 0;

  const deviceLabel = useMemo(
    () => device?.friendlyName || 'Cast device',
    [device?.friendlyName],
  );

  const runAction = useCallback(
    async (action: () => Promise<unknown>, errorMessage: string) => {
      if (pendingAction) {
        return;
      }

      setPendingAction(true);
      try {
        await action();
      } catch (error) {
        console.warn(errorMessage, error);
        onError?.(errorMessage);
      } finally {
        setPendingAction(false);
      }
    },
    [onError, pendingAction],
  );

  const togglePlayback = useCallback(() => {
    runAction(
      () => (isPlaying ? client.pause() : client.play()),
      'Could not control Cast playback',
    );
  }, [client, isPlaying, runAction]);

  const seekBy = useCallback(
    (offset: number) => {
      const position = Math.max(
        0,
        duration > 0
          ? Math.min(streamPosition + offset, duration)
          : streamPosition + offset,
      );
      runAction(
        () => client.seek({position}),
        'Could not seek on the Cast device',
      );
    },
    [client, duration, runAction, streamPosition],
  );

  const seekFromPress = useCallback(
    (locationX: number) => {
      if (!duration || !seekBarWidth) {
        return;
      }

      const position =
        Math.max(0, Math.min(locationX / seekBarWidth, 1)) * duration;
      runAction(
        () => client.seek({position}),
        'Could not seek on the Cast device',
      );
    },
    [client, duration, runAction, seekBarWidth],
  );

  const stopCasting = useCallback(() => {
    runAction(
      () => GoogleCast.getSessionManager().endCurrentSession(true),
      'Could not stop casting',
    );
  }, [runAction]);

  const handleSeekBarLayout = useCallback((event: LayoutChangeEvent) => {
    setSeekBarWidth(event.nativeEvent.layout.width);
  }, []);

  return (
    <ImageBackground
      source={artwork ? {uri: artwork} : undefined}
      resizeMode="cover"
      resizeMethod="resize"
      className="flex-1 bg-slate-50">
      <View
        className="absolute inset-0"
        style={{backgroundColor: 'rgba(248, 250, 252, 0.84)'}}
      />

      <View className="absolute top-5 left-5 right-5 z-20 flex-row items-center justify-between">
        <View className="flex-row items-center flex-1 mr-6">
          <BouncyPressable
            hapticPreset="lightTap"
            accessibilityLabel="Leave player"
            onPress={onBack}
            className="w-11 h-11 rounded-full items-center justify-center mr-3"
            style={{
              backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
              borderWidth: 1,
              borderColor: ALTSTREAM_BORDERS.hairlineWhite,
            }}>
            <MaterialIcons
              name="arrow-back"
              size={25}
              color={ALTSTREAM_COLORS.text.primary}
            />
          </BouncyPressable>
          <View className="flex-1">
            <Text
              className="text-lg font-bold"
              style={{color: ALTSTREAM_COLORS.text.primary}}
              numberOfLines={1}>
              {title || 'AltStream'}
            </Text>
            {!!subtitle && (
              <Text
                className="text-xs mt-0.5"
                style={{color: ALTSTREAM_COLORS.text.secondary}}
                numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
        </View>

        <View
          className="w-11 h-11 rounded-full items-center justify-center"
          style={{
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderWidth: 1,
            borderColor: ALTSTREAM_BORDERS.hairlineWhite,
          }}>
          <CastButton
            accessibilityLabel="Cast options"
            tintColor={ALTSTREAM_COLORS.text.primary}
            style={{width: 26, height: 26}}
          />
        </View>
      </View>

      <View className="flex-1 items-center justify-center px-12 pb-20">
        <View
          className="w-20 h-20 rounded-full items-center justify-center mb-5"
          style={{
            backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
            borderWidth: 1,
            borderColor: ALTSTREAM_BORDERS.hairlineWhite,
            ...ALTSTREAM_SHADOWS.skyGlow,
          }}>
          <MaterialIcons name="cast-connected" size={42} color={accentColor} />
        </View>
        <Text
          className="text-sm font-medium"
          style={{color: ALTSTREAM_COLORS.text.secondary}}>
          Playing on
        </Text>
        <Text
          className="text-2xl font-bold mt-1"
          style={{color: ALTSTREAM_COLORS.text.primary}}
          numberOfLines={1}>
          {deviceLabel}
        </Text>
        <Text
          className="text-base mt-3 max-w-[70%] text-center"
          style={{color: ALTSTREAM_COLORS.text.secondary}}
          numberOfLines={2}>
          {subtitle || title}
        </Text>
      </View>

      <View
        className="absolute left-8 right-8 bottom-5 rounded-3xl px-6 py-4"
        style={{
          backgroundColor: ALTSTREAM_GLASS.surfaceElevated,
          borderWidth: 1,
          borderColor: ALTSTREAM_BORDERS.hairlineWhite,
          ...ALTSTREAM_SHADOWS.skyGlow,
        }}>
        <View className="flex-row items-center">
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              showTimeRemaining ? 'Show total duration' : 'Show remaining time'
            }
            onPress={() => {
              setShowTimeRemaining(prev => {
                const next = !prev;
                settingsStorage.setShowTimeRemaining(next);
                return next;
              });
            }}>
            <Text
              className="text-xs font-medium w-14"
              style={{color: ALTSTREAM_COLORS.text.secondary}}>
              {formatTime(streamPosition)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="adjustable"
            accessibilityLabel="Cast playback position"
            onLayout={handleSeekBarLayout}
            onPress={event => seekFromPress(event.nativeEvent.locationX)}
            className="flex-1 h-7 justify-center mx-3">
            <View
              className="h-1.5 rounded-full overflow-hidden"
              style={{backgroundColor: '#CBD5E1'}}>
              <View
                className="h-full rounded-full"
                style={{width: `${progress * 100}%`, backgroundColor: accentColor}}
              />
            </View>
          </Pressable>
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              showTimeRemaining ? 'Show total duration' : 'Show remaining time'
            }
            onPress={() => {
              setShowTimeRemaining(prev => {
                const next = !prev;
                settingsStorage.setShowTimeRemaining(next);
                return next;
              });
            }}>
            <Text
              className="text-xs font-medium w-14 text-right"
              style={{color: ALTSTREAM_COLORS.text.secondary}}>
              {showTimeRemaining && duration > 0
                ? `-${formatTime(Math.max(0, duration - streamPosition))}`
                : formatTime(duration)}
            </Text>
          </Pressable>
        </View>

        <View className="flex-row items-center justify-center mt-2 gap-7">
          <BouncyPressable
            hapticPreset="lightTap"
            accessibilityLabel={`Seek backward ${seekSeconds} seconds`}
            disabled={pendingAction}
            onPress={() => seekBy(-seekSeconds)}
            className="w-11 h-11 rounded-full items-center justify-center"
            style={{
              backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
              borderWidth: 1,
              borderColor: ALTSTREAM_BORDERS.subtleSlate,
            }}>
            <MaterialIcons
              name={SEEK_BACK_ICONS[seekSeconds] ?? 'fast-rewind'}
              size={26}
              color={ALTSTREAM_COLORS.text.primary}
            />
          </BouncyPressable>

          <BouncyPressable
            hapticPreset="softSelect"
            accessibilityLabel={isPlaying ? 'Pause casting' : 'Play casting'}
            disabled={pendingAction}
            onPress={togglePlayback}
            className="w-14 h-14 rounded-full items-center justify-center"
            style={{backgroundColor: accentColor}}>
            <MaterialIcons
              name={isBuffering ? 'hourglass-top' : isPlaying ? 'pause' : 'play-arrow'}
              size={34}
              color="#FFFFFF"
            />
          </BouncyPressable>

          <BouncyPressable
            hapticPreset="lightTap"
            accessibilityLabel={`Seek forward ${seekSeconds} seconds`}
            disabled={pendingAction}
            onPress={() => seekBy(seekSeconds)}
            className="w-11 h-11 rounded-full items-center justify-center"
            style={{
              backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
              borderWidth: 1,
              borderColor: ALTSTREAM_BORDERS.subtleSlate,
            }}>
            <MaterialIcons
              name={SEEK_FORWARD_ICONS[seekSeconds] ?? 'fast-forward'}
              size={26}
              color={ALTSTREAM_COLORS.text.primary}
            />
          </BouncyPressable>

          <BouncyPressable
            hapticPreset="lightTap"
            accessibilityLabel="Stop casting"
            disabled={pendingAction}
            onPress={stopCasting}
            className="absolute right-0 flex-row items-center rounded-full px-4 h-11"
            style={{
              backgroundColor: ALTSTREAM_COLORS.accents.coralSoft,
              borderWidth: 1,
              borderColor: ALTSTREAM_BORDERS.subtleSlate,
            }}>
            <MaterialIcons name="stop-circle" size={22} color={ALTSTREAM_COLORS.accents.coralDark} />
            <Text
              className="text-xs font-semibold ml-2"
              style={{color: ALTSTREAM_COLORS.accents.coralDark}}>
              Stop casting
            </Text>
          </BouncyPressable>
        </View>
      </View>
    </ImageBackground>
  );
};

export default CastRemotePlayer;
