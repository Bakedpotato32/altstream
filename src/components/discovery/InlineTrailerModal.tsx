import React, {useEffect, useMemo, useState} from 'react';
import {
  BackHandler,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import {WebView} from 'react-native-webview';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type {DiscoveryTrailer} from '../../lib/discovery';
import {PRISM_SPRINGS, PRISM_TEXT} from '../../theme/prismTheme';
import {FluidPressable} from '../ui/FluidPressable';
import {haptics} from '../ui/haptics';
import {PrismGlassCard, PrismPill} from '../ui/PrismGlassCard';
import AppText from '../ui/Text';

interface InlineTrailerModalProps {
  visible: boolean;
  title: string;
  trailers: DiscoveryTrailer[];
  onClose: () => void;
}

function extractYouTubeKey(url?: string): string | undefined {
  if (!url) return undefined;
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
  if (watchMatch?.[1]) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
  if (shortMatch?.[1]) return shortMatch[1];
  const embedMatch = url.match(/\/embed\/([a-zA-Z0-9_-]{6,})/);
  if (embedMatch?.[1]) return embedMatch[1];
  return undefined;
}

export function InlineTrailerModal({
  visible,
  title,
  trailers,
  onClose,
}: InlineTrailerModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const scaleAnim = useSharedValue(0.92);
  const opacityAnim = useSharedValue(0);

  useEffect(() => {
    setSelectedIndex(0);
  }, [trailers, visible]);

  useEffect(() => {
    if (visible) {
      scaleAnim.value = 0.92;
      opacityAnim.value = 0;
      scaleAnim.value = withSpring(1, PRISM_SPRINGS.bouncy);
      opacityAnim.value = withTiming(1, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [opacityAnim, scaleAnim, visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose, visible]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: opacityAnim.value,
    transform: [{scale: scaleAnim.value}],
  }));

  const activeTrailer = trailers[selectedIndex] ?? trailers[0];
  const youtubeKey = useMemo(
    () => activeTrailer?.key || extractYouTubeKey(activeTrailer?.url),
    [activeTrailer],
  );

  const playerHtml = useMemo(() => {
    if (youtubeKey) {
      const origin = 'https://altstream.app';
      const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(
        youtubeKey,
      )}?autoplay=1&playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(
        origin,
      )}`;
      return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
    <style>
      html, body, iframe { width: 100%; height: 100%; margin: 0; padding: 0; border: 0; overflow: hidden; background: #0F172A; }
    </style>
  </head>
  <body>
    <iframe
      src="${embedUrl}"
      title="Trailer"
      allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen>
    </iframe>
  </body>
</html>`;
    }
    const directUrl = activeTrailer?.url || '';
    return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1" />
    <style>
      html, body { width: 100%; height: 100%; margin: 0; padding: 0; background: #0F172A; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      video { width: 100%; height: 100%; object-fit: contain; }
    </style>
  </head>
  <body>
    <video src="${directUrl}" controls autoplay playsinline></video>
  </body>
</html>`;
  }, [activeTrailer?.url, youtubeKey]);

  if (!visible || trailers.length === 0) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: 'rgba(15, 23, 42, 0.42)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 16,
          },
        ]}>
        <Pressable
          onPress={onClose}
          accessibilityLabel="Close inline trailer"
          style={StyleSheet.absoluteFill}
        />
        <Animated.View style={[{width: '100%', maxWidth: 440}, cardAnimStyle]}>
          <PrismGlassCard accent="orange" radius={28} elevation="floating">
            <View style={{padding: 16, gap: 12}}>
              {/* Header */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      backgroundColor: 'rgba(254, 243, 199, 0.96)',
                      borderWidth: 1,
                      borderColor: 'rgba(245, 158, 11, 0.35)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <MaterialCommunityIcons
                      name="youtube"
                      size={20}
                      color="#F43F5E"
                    />
                  </View>
                  <View style={{flex: 1}}>
                    <AppText
                      role="titleSmall"
                      numberOfLines={1}
                      style={{color: PRISM_TEXT.primary, fontWeight: '800'}}>
                      {activeTrailer?.name || `${title} Trailer`}
                    </AppText>
                    <AppText
                      role="labelSmall"
                      numberOfLines={1}
                      style={{color: PRISM_TEXT.secondary}}>
                      Inline Trailer Player • {title}
                    </AppText>
                  </View>
                </View>

                <FluidPressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close trailer"
                  sheenBorderRadius={18}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: 'rgba(255, 255, 255, 0.86)',
                    borderWidth: 1,
                    borderColor: 'rgba(15, 23, 42, 0.08)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <MaterialCommunityIcons
                    name="close"
                    size={18}
                    color={PRISM_TEXT.primary}
                  />
                </FluidPressable>
              </View>

              {/* Rounded 16:9 Embedded Player */}
              <View
                style={{
                  width: '100%',
                  aspectRatio: 16 / 9,
                  borderRadius: 20,
                  overflow: 'hidden',
                  backgroundColor: '#0F172A',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.92)',
                }}>
                <WebView
                  key={youtubeKey || activeTrailer?.url || String(selectedIndex)}
                  androidLayerType="hardware"
                  allowsFullscreenVideo
                  allowsInlineMediaPlayback
                  domStorageEnabled
                  javaScriptEnabled
                  mediaPlaybackRequiresUserAction={false}
                  originWhitelist={['https://*', 'http://*']}
                  setSupportMultipleWindows={false}
                  source={{baseUrl: 'https://altstream.app/', html: playerHtml}}
                  style={{flex: 1, backgroundColor: '#0F172A'}}
                  thirdPartyCookiesEnabled
                />
              </View>

              {/* Trailer switcher pills + external fallback */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}>
                <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1}}>
                  {trailers.slice(0, 4).map((tr, idx) => (
                    <PrismPill
                      key={`${tr.key || tr.url}-${idx}`}
                      label={trailers.length > 1 ? `Clip ${idx + 1}` : 'Official Trailer'}
                      accent="orange"
                      active={idx === selectedIndex}
                      onPress={() => {
                        haptics.lightTap();
                        setSelectedIndex(idx);
                      }}
                    />
                  ))}
                </View>

                {activeTrailer?.url ? (
                  <PrismPill
                    label="Open YouTube"
                    icon="open-in-new"
                    accent="coral"
                    onPress={() => {
                      haptics.lightTap();
                      if (activeTrailer?.url) {
                        Linking.openURL(activeTrailer.url).catch(() => {});
                      }
                    }}
                  />
                ) : null}
              </View>
            </View>
          </PrismGlassCard>
        </Animated.View>
      </View>
    </Modal>
  );
}
