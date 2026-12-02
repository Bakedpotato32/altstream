import {View, Text, TouchableOpacity, UIManager, findNodeHandle} from 'react-native';
import React from 'react';
import {useState} from 'react';
import useContentStore from '../lib/zustand/contentStore';
import Animated, {FadeInRight} from 'react-native-reanimated';
import {
  NavigationProp,
  useFocusEffect,
  useNavigation,
} from '@react-navigation/native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {settingsStorage} from '../lib/storage';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {RootStackParamList} from '../App';
import {useM3Colors} from '../theme/M3PaletteContext';
import * as DocumentPicker from 'expo-document-picker';
import {TVFocusable} from './tv';
import {isTV} from '../lib/tv/constants';
import {FluidPressable, PrismGlassCard} from './ui';
import LinearGradient from 'react-native-linear-gradient';

const Tutorial = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const colors = useM3Colors();
  const {provider: currentProvider, installedProviders} = useContentStore(
    state => state,
  );
  const hasNoProvider =
    !currentProvider ||
    !currentProvider.value ||
    !installedProviders ||
    installedProviders.length === 0;
  const [showTutorial, setShowTutorial] = useState<boolean>(hasNoProvider);
  const installButtonRef = React.useRef<View>(null);

  // A fresh TV install can leave native focus on the full-screen React root.
  // Request focus after the tutorial button has mounted so the first D-pad
  // press starts from a real control.
  useFocusEffect(
    React.useCallback(() => {
      if (!isTV || !showTutorial) return;
      const timer = setTimeout(() => {
        const handle = findNodeHandle(installButtonRef.current);
        if (handle) {
          UIManager.dispatchViewManagerCommand(handle, 'requestTVFocus', []);
        }
      }, 450);
      return () => clearTimeout(timer);
    }, [showTutorial]),
  );

  // Handle default provider setup
  React.useEffect(() => {
    if (
      !currentProvider ||
      !currentProvider.value ||
      !installedProviders ||
      installedProviders.length === 0
    ) {
      setShowTutorial(true);
    } else {
      setShowTutorial(false);
    }
  }, [installedProviders, currentProvider]);

  const handleGoToExtensions = () => {
    // Add haptic feedback
    if (settingsStorage.isHapticFeedbackEnabled()) {
      ReactNativeHapticFeedback.trigger('effectClick', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }

    const parentNav = navigation.getParent();
    if (parentNav) {
      (parentNav as any).navigate('SettingsStack', {
        screen: 'Extensions',
      });
    } else {
      (navigation as any).navigate('SettingsStack', {
        screen: 'Extensions',
      });
    }
  };

  const handlePlayLocalFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'video/*',
      multiple: false,
      copyToCacheDirectory: false,
    });

    if (result.canceled || !result.assets?.[0]) {
      return;
    }

    const video = result.assets[0];
    navigation.navigate('Player', {
      linkIndex: 0,
      episodeList: [
        {
          id: video.uri,
          title: video.name || 'Local video',
          link: video.uri,
        },
      ],
      directUrl: video.uri,
      type: 'mp4',
      primaryTitle: video.name || 'Local video',
      poster: {},
    });
  };

  return showTutorial ? (
    <View
      style={{
        flex: 1,
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
      }}
      className="z-50">
      <Animated.View
        entering={FadeInRight.duration(400)}
        style={{width: '100%', maxWidth: 380}}>
        <PrismGlassCard
          accent="sky"
          radius={28}
          elevation="floating"
          style={{padding: 24, alignItems: 'center'}}>
          <View
            style={{
              width: 68,
              height: 68,
              borderRadius: 34,
              backgroundColor: 'rgba(224, 242, 254, 0.92)',
              borderWidth: 1,
              borderColor: 'rgba(14, 165, 233, 0.35)',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}>
            <MaterialCommunityIcons
              name="package-variant-closed"
              size={34}
              color="#0284C7"
            />
          </View>
          <Text
            style={{
              color: '#0F172A',
              fontSize: 22,
              fontWeight: '800',
              textAlign: 'center',
              marginBottom: 10,
            }}>
            No Provider Installed
          </Text>
          <Text
            style={{
              color: '#475569',
              fontSize: 15,
              textAlign: 'center',
              marginBottom: 22,
              lineHeight: 22,
            }}>
            Connect a streaming provider or configure Discovery (TMDB / AIOMetadata) to start exploring, or play a local video file.
          </Text>
          <TVFocusable
            ref={installButtonRef}
            onPress={handleGoToExtensions}
            hasTVPreferredFocus={true}
            accessibilityLabel="Install Cloud Providers"
            accessibilityRole="button"
            borderRadius={16}
            focusBorderColor={colors.onPrimary}
            style={{width: '100%', borderRadius: 16, overflow: 'hidden'}}>
            <LinearGradient
              colors={['#0EA5E9', '#10B981']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 0}}
              style={{
                paddingHorizontal: 22,
                paddingVertical: 14,
                borderRadius: 16,
                width: '100%',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <MaterialCommunityIcons
                name="download"
                size={20}
                color="#FFFFFF"
              />
              <Text
                style={{
                  color: '#FFFFFF',
                  fontSize: 15,
                  fontWeight: '800',
                  marginLeft: 8,
                }}>
                Install Cloud Providers
              </Text>
            </LinearGradient>
          </TVFocusable>
          <FluidPressable
            onPress={handlePlayLocalFile}
            accessibilityLabel="Play local file"
            accessibilityRole="button"
            sheenBorderRadius={16}
            containerStyle={{width: '100%', marginTop: 12}}
            style={{
              paddingHorizontal: 22,
              paddingVertical: 13,
              borderRadius: 16,
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.86)',
              borderColor: 'rgba(14, 165, 233, 0.28)',
              borderWidth: 1,
            }}>
            <MaterialCommunityIcons
              name="play-circle-outline"
              size={20}
              color="#0284C7"
            />
            <Text
              style={{
                color: '#0F172A',
                fontSize: 15,
                fontWeight: '700',
                marginLeft: 8,
              }}>
              Play local file
            </Text>
          </FluidPressable>
        </PrismGlassCard>
      </Animated.View>
    </View>
  ) : null;
};

export default Tutorial;
