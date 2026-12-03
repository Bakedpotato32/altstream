import React, {memo, useCallback, useMemo} from 'react';
import {FlatList, ScrollView, Text, View} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type {Stream} from '../lib/providers/types';
import {isTV} from '../lib/tv/constants';
import {TVFocusable} from './tv';
import PlayerMenuRow from './PlayerMenuRow';
import {ALTSTREAM_BORDERS, ALTSTREAM_COLORS} from './ui/altstreamTheme';
import {BouncyPressable} from './ui/BouncyPressable';
import {haptics} from './ui/haptics';

type Item = {
  key: string;
  title: string;
  detail?: string;
  quality?: string;
  tags?: string[];
  icon: React.ComponentProps<typeof PlayerMenuRow>['icon'];
  stream?: Stream;
  qualityIndex?: number;
};

type RowProps = {
  item: Item;
  selected: boolean;
  accentColor: string;
  preferredRef?: React.RefObject<View | null>;
  onSelect: (item: Item) => void;
  onTVFocus: () => void;
};

// Rows keep their handlers and native views when another selection or a
// playback update rerenders the menu. Only changed selections need to repaint.
const SourceRow = memo(
  ({
    item,
    selected,
    accentColor,
    preferredRef,
    onSelect,
    onTVFocus,
  }: RowProps) => {
    const onPress = useCallback(() => onSelect(item), [item, onSelect]);
    return (
      <PlayerMenuRow
        ref={preferredRef}
        title={item.title}
        detail={item.detail}
        quality={item.quality}
        tags={item.tags}
        icon={item.icon}
        selected={selected}
        hasTVPreferredFocus={Boolean(preferredRef)}
        accentColor={accentColor}
        onTVFocus={onTVFocus}
        onPress={onPress}
      />
    );
  },
);

const itemKey = (item: Item) => item.key;
const columnStyle = {flex: 1};
const columnContent = {paddingHorizontal: 4, paddingBottom: 8};

type ColumnProps = {
  items: Item[];
  selectedKey: string;
  preferredKey?: string;
  title: string;
  message?: string;
  footer?: React.ReactElement;
  accentColor: string;
  preferredRef?: React.RefObject<View | null>;
  onSelect: (item: Item) => void;
  onTVFocus: () => void;
};

const MenuColumn = memo(
  ({
    items,
    selectedKey,
    preferredKey,
    title,
    message,
    footer,
    accentColor,
    preferredRef,
    onSelect,
    onTVFocus,
  }: ColumnProps) => {
    const focusKey = preferredKey ?? selectedKey;
    const renderItem = useCallback(
      ({item}: {item: Item}) => (
        <SourceRow
          item={item}
          selected={item.key === selectedKey}
          accentColor={accentColor}
          preferredRef={item.key === focusKey ? preferredRef : undefined}
          onSelect={onSelect}
          onTVFocus={onTVFocus}
        />
      ),
      [selectedKey, focusKey, accentColor, preferredRef, onSelect, onTVFocus],
    );
    const header = (
      <>
        <Text
          style={{
            marginBottom: 8,
            textAlign: 'center',
            fontSize: 17,
            fontWeight: '800',
            color: ALTSTREAM_COLORS.text.primary,
          }}>
          {title}
        </Text>
        {message ? (
          <Text
            style={{
              marginBottom: 8,
              textAlign: 'center',
              fontSize: 12,
              color: ALTSTREAM_COLORS.text.secondary,
            }}>
            {message}
          </Text>
        ) : null}
      </>
    );

    // Keep native D-pad traversal and the preferred row's ref available on TV.
    // Phones only mount a small visible window, even with hundreds of sources.
    return isTV ? (
      <ScrollView style={columnStyle} contentContainerStyle={columnContent}>
        {header}
        {items.map(item => (
          <React.Fragment key={item.key}>{renderItem({item})}</React.Fragment>
        ))}
        {footer}
      </ScrollView>
    ) : (
      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={itemKey}
        extraData={selectedKey}
        style={columnStyle}
        contentContainerStyle={columnContent}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={16}
      />
    );
  },
);

type Props = {
  streams: Stream[];
  selectedUrl: string;
  isLocal: boolean;
  videoTracks: any[];
  selectedQualityIndex: number;
  activeResolution?: string;
  videoLoaded: boolean;
  loading: boolean;
  accentColor: string;
  preferredRef: React.RefObject<View | null>;
  getQualityIcon: (height?: number | string) => Item['icon'];
  onSelectStream: (stream: Stream) => void;
  onSelectQuality: (index: number) => void;
  onSelectLocal: () => unknown;
  onTVFocus: () => void;
  streamUrl?: string;
  onOpenExternalPlayer?: () => void;
  onCopyStreamUrl?: () => void;
};

const PlayerSourceMenu = memo(
  ({
    streams,
    selectedUrl,
    isLocal,
    videoTracks,
    selectedQualityIndex,
    activeResolution,
    videoLoaded,
    loading,
    accentColor,
    preferredRef,
    getQualityIcon,
    onSelectStream,
    onSelectQuality,
    onSelectLocal,
    onTVFocus,
    streamUrl,
    onOpenExternalPlayer,
    onCopyStreamUrl,
  }: Props) => {
    const servers = useMemo(
      () =>
        streams.map((stream, index): Item => {
          const rawTags = Array.isArray(stream.tags)
            ? stream.tags
            : typeof stream.tag === 'string'
              ? [stream.tag]
              : [];
          const tags = rawTags
            .map(tag => (typeof tag === 'string' ? tag.trim() : ''))
            .filter(
              tag =>
                tag &&
                tag.toLowerCase() !== stream.quality?.trim().toLowerCase(),
            );
          return {
            key: `${index}:${stream.link}`,
            title: stream.server || `Server ${index + 1}`,
            quality: stream.quality,
            tags: tags.length ? tags : undefined,
            icon: 'dns',
            stream,
          };
        }),
      [streams],
    );
    const qualities = useMemo(() => {
      const items: Item[] = videoTracks.map((track, index) => {
        const bitrate = track.bitrate
          ? track.bitrate >= 1000000
            ? `${(track.bitrate / 1000000).toFixed(1)} Mbps`
            : `${Math.round(track.bitrate / 1000)} kbps`
          : undefined;
        return {
          key: String(index),
          title: track.height
            ? `${track.height}p`
            : track.width
              ? `${track.width}p`
              : 'Standard',
          detail: [
            bitrate,
            track.width && track.height && `${track.width}x${track.height}`,
            track.codecs,
          ]
            .filter(Boolean)
            .join(' · '),
          icon: getQualityIcon(track.height),
          qualityIndex: index,
        };
      });
      if (videoTracks.length > 1)
        items.unshift({
          key: '1000',
          title: 'Auto',
          detail: selectedQualityIndex === 1000 && activeResolution ? `Adaptive bitrate · ${activeResolution}` : 'Adaptive bitrate',
          icon: 'video-settings',
          qualityIndex: 1000,
        });
      return items;
    }, [videoTracks, getQualityIcon, selectedQualityIndex, activeResolution]);
    const selectServer = useCallback(
      (item: Item) => {
        if (item.stream) onSelectStream(item.stream);
      },
      [onSelectStream],
    );
    const selectQuality = useCallback(
      (item: Item) => {
        if (item.qualityIndex !== undefined) onSelectQuality(item.qualityIndex);
      },
      [onSelectQuality],
    );
    const local = useMemo(
      () => (
        <View
          style={{marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: ALTSTREAM_BORDERS.subtleSlate}}>
          <PlayerMenuRow
            title="Local video"
            detail="Choose a file from this device"
            selected={isLocal}
            accentColor={accentColor}
            icon="folder-open"
            onPress={onSelectLocal}
            onTVFocus={onTVFocus}
          />
        </View>
      ),
      [isLocal, accentColor, onSelectLocal, onTVFocus],
    );
    const selectedServerKey = useMemo(
      () => servers.find(item => item.stream?.link === selectedUrl)?.key || '',
      [servers, selectedUrl],
    );
    const preferredServerKey = selectedServerKey || servers[0]?.key || '';
    const hasExternalHandoff = Boolean(
      streamUrl && (onOpenExternalPlayer || onCopyStreamUrl),
    );

    return (
      <View style={{flex: 1, width: '100%', height: '100%'}}>
        <View style={{flex: 1, flexDirection: 'row', width: '100%', padding: 4, paddingHorizontal: 14}}>
          <MenuColumn
            items={servers}
            selectedKey={selectedServerKey}
            preferredKey={preferredServerKey}
            title="Server"
            message={loading ? 'Loading online servers...' : undefined}
            footer={local}
            accentColor={accentColor}
            preferredRef={preferredRef}
            onSelect={selectServer}
            onTVFocus={onTVFocus}
          />
          <View
            style={{
              width: 1,
              backgroundColor: ALTSTREAM_BORDERS.subtleSlate,
              marginHorizontal: 4,
            }}
          />
          <MenuColumn
            items={qualities}
            selectedKey={String(selectedQualityIndex)}
            title="Quality"
            message={
              videoTracks.length === 0
                ? videoLoaded
                  ? 'No quality options reported for this stream'
                  : 'Loading video tracks...'
                : videoTracks.length === 1
                  ? 'This stream has a single quality'
                  : undefined
            }
            accentColor={accentColor}
            onSelect={selectQuality}
            onTVFocus={onTVFocus}
          />
        </View>
        {hasExternalHandoff && (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 14,
              paddingTop: 8,
              paddingBottom: 6,
              borderTopWidth: 1,
              borderTopColor: ALTSTREAM_BORDERS.subtleSlate,
            }}>
            {onOpenExternalPlayer && (
              isTV ? (
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel="Open in External Player (VLC / mpvKt / MX)"
                  borderRadius={999}
                  focusScale={1.04}
                  onPress={onOpenExternalPlayer}
                  style={{flex: 1, minWidth: 180}}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.sky,
                    }}>
                    <MaterialCommunityIcons
                      name="open-in-new"
                      size={15}
                      color={ALTSTREAM_COLORS.accents.skyDeep}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: ALTSTREAM_COLORS.accents.skyDeep,
                        fontSize: 12,
                        fontWeight: '800',
                      }}>
                      Open in External Player (VLC / mpvKt / MX)
                    </Text>
                  </View>
                </TVFocusable>
              ) : (
                <BouncyPressable
                  accessibilityRole="button"
                  accessibilityLabel="Open in External Player (VLC / mpvKt / MX)"
                  onPress={() => {
                    haptics.softSelect();
                    onOpenExternalPlayer();
                  }}
                  containerStyle={{flex: 1, minWidth: 180}}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.skySoft,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.sky,
                  }}>
                  <MaterialCommunityIcons
                    name="open-in-new"
                    size={15}
                    color={ALTSTREAM_COLORS.accents.skyDeep}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.accents.skyDeep,
                      fontSize: 12,
                      fontWeight: '800',
                    }}>
                    Open in External Player (VLC / mpvKt / MX)
                  </Text>
                </BouncyPressable>
              )
            )}
            {onCopyStreamUrl && (
              isTV ? (
                <TVFocusable
                  accessibilityRole="button"
                  accessibilityLabel="Copy Stream URL"
                  borderRadius={999}
                  focusScale={1.04}
                  onPress={onCopyStreamUrl}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 999,
                      backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                      borderWidth: 1,
                      borderColor: ALTSTREAM_BORDERS.emerald,
                    }}>
                    <MaterialCommunityIcons
                      name="content-copy"
                      size={14}
                      color={ALTSTREAM_COLORS.accents.emeraldDeep}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: ALTSTREAM_COLORS.accents.emeraldDeep,
                        fontSize: 12,
                        fontWeight: '800',
                      }}>
                      Copy Stream URL
                    </Text>
                  </View>
                </TVFocusable>
              ) : (
                <BouncyPressable
                  accessibilityRole="button"
                  accessibilityLabel="Copy Stream URL"
                  onPress={() => {
                    haptics.bouncySuccess();
                    onCopyStreamUrl();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: ALTSTREAM_COLORS.accents.emeraldSoft,
                    borderWidth: 1,
                    borderColor: ALTSTREAM_BORDERS.emerald,
                  }}>
                  <MaterialCommunityIcons
                    name="content-copy"
                    size={14}
                    color={ALTSTREAM_COLORS.accents.emeraldDeep}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: ALTSTREAM_COLORS.accents.emeraldDeep,
                      fontSize: 12,
                      fontWeight: '800',
                    }}>
                    Copy Stream URL
                  </Text>
                </BouncyPressable>
              )
            )}
          </View>
        )}
      </View>
    );
  },
);

export default PlayerSourceMenu;
