const fs = require('fs');
const path = require('path');

const androidGoogleServicesFile = './google-services.json';
const iosGoogleServicesFile = './GoogleService-Info.plist';
const hasMatchingAndroidGoogleServices = (filePath, packageName) => {
  const resolvedPath = path.resolve(__dirname, filePath);
  if (!fs.existsSync(resolvedPath)) {
    return false;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
    return (
      Array.isArray(parsed?.client) &&
      parsed.client.some(
        client =>
          client?.client_info?.android_client_info?.package_name ===
          packageName,
      )
    );
  } catch {
    return false;
  }
};
const hasIosGooglePlist = fs.existsSync(
  path.resolve(__dirname, iosGoogleServicesFile),
);
const tmdbApiKey =
  process.env.TMDB_API_KEY || process.env.EXPO_PUBLIC_TMDB_API_KEY || '';
const proxyApiUrl =
  process.env.PROXY_API_URL ||
  process.env.EXPO_PUBLIC_PROXY_API_URL ||
  process.env.META_PROXY_URL ||
  '';

module.exports = () => {
  const IS_PLAYSTORE = process.env.APP_VARIANT === 'playstore';
  const IS_TV = process.env.EXPO_TV === '1' || process.env.APP_VARIANT === 'tv';
  const ANDROID_ABIS = (process.env.REACT_NATIVE_ARCHITECTURES || 'armeabi-v7a,arm64-v8a')
    .split(',')
    .map(abi => abi.trim())
    .filter(Boolean);
  const PACKAGE_NAME = 'com.bakedpotato32.altstream';
  const APP_SCHEME = 'altstream';
  const hasAndroidGoogleServices = hasMatchingAndroidGoogleServices(
    androidGoogleServicesFile,
    PACKAGE_NAME,
  );
  const HAS_FIREBASE = !IS_PLAYSTORE && hasAndroidGoogleServices;
  const plugins = [
    './plugins/with-custom-native-modules.js',
      [
        'expo-camera',
        {
          cameraPermission: 'Allow AltStream to scan receiver QR codes.',
          recordAudioAndroid: false,
        },
      ],
    './plugins/android-native-config.js',
    './plugins/with-display-density.js',
    './plugins/with-remote-key-bridge.js',
    './plugins/with-saf-copy-module.js',
    './plugins/with-uri-permission-module.js',
    './plugins/with-proguard-rules.js',
    './plugins/with-jvm-args.js',
    './plugins/with-android-notification-icons.js',
    './plugins/with-notifee-service.js',
    './plugins/with-android-release-gradle.js',
    './plugins/with-native-scroll-performance.js',
    './plugins/with-android-signing.js',
    './plugins/with-android-okhttp.js',
    './plugins/with-firebase-guard.js',
    ...(HAS_FIREBASE ? ['@react-native-firebase/app'] : []),
    ...(HAS_FIREBASE ? ['@react-native-firebase/crashlytics'] : []),
    [
      'react-native-video',
      {
        enableNotificationControls: true,
        enableAndroidPictureInPicture: true,
        androidExtensions: {
          useExoplayerRtsp: false,
          useExoplayerSmoothStreaming: true,
          useExoplayerHls: true,
          useExoplayerDash: true,
        },
      },
    ],
    [
      'react-native-google-cast',
      {
        // Avoid unreviewed SDK upgrades requiring a newer compileSdk/AGP/Kotlin.
        androidPlayServicesCastFrameworkVersion: '22.3.1',
        expandedController: true,
      },
    ],
    'react-native-edge-to-edge',
    // Manifest mods execute in reverse order: configure TV before moving its
    // launcher intent onto the color aliases.
    './plugins/with-dynamic-launcher-splash.js',
    [
      'react-native-bootsplash',
      {
        assetsDir: 'assets/bootsplash',
        android: {
          parentTheme: 'EdgeToEdge',
        },
      },
    ],
    [
      'expo-build-properties',
      {
        android: {
          // libtorrent4j's native library is built for API 28 and calls libc
          // functions (getentropy, aligned_alloc) missing before Android 9.
          minSdkVersion: 28,
          usePrecompiledHeaders: true,
          // ByeDPI and WARP run bundled binaries from nativeLibraryDir, so the
          // .so files must be extracted on install.
          useLegacyPackaging: true,
          extraMavenRepos: [
            '../../node_modules/@notifee/react-native/android/libs',
          ],
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          splits: {
            abi: {
              enable: true,
              reset: false,
              include: ANDROID_ABIS,
              universalApk: ANDROID_ABIS.length > 1,
            },
          },
          buildVariants: {
            release: {
              splits: {
                abi: {
                  enable: true,
                  reset: false,
                  include: ANDROID_ABIS,
                },
              },
            },
            debug: {minifyEnabled: false, debuggable: true},
          },
        },
        ios: {},
      },
    ],

    [
      'expo-dev-client',
      {
        launchMode: 'most-recent',
      },
    ],
    'expo-font',
    'expo-status-bar',
    ...(IS_TV
      ? [
          [
            '@react-native-tvos/config-tv',
            {
              isTV: true,
              androidTVBanner: './assets/tv-banner.png',
            },
          ],
        ]
      : []),
  ];
  return {
    expo: {
      name: 'AltStream',
      scheme: [APP_SCHEME, 'vega-cast'],
      displayName: 'AltStream',
      icon: './assets/icon.png',
      jsEngine: 'hermes',
      newArchEnabled: true,
      autolinking: {
        exclude: [
          'expo-splash-screen',
          ...(!HAS_FIREBASE
            ? [
                '@react-native-firebase/app',
                '@react-native-firebase/analytics',
                '@react-native-firebase/crashlytics',
              ]
            : []),
        ],
      },
      plugins,
      slug: 'altstream',
      version:
        process.env.ALTSTREAM_NIGHTLY_DATE || process.env.VEGA_NIGHTLY_DATE
          ? `5.5.2-nightly.${
              process.env.ALTSTREAM_NIGHTLY_DATE ||
              process.env.VEGA_NIGHTLY_DATE
            }`
          : '5.5.2',
      userInterfaceStyle: 'light',
      experiments: {
        reactCompiler: true,
      },
      android: {
        ...(!IS_PLAYSTORE && hasAndroidGoogleServices
          ? {googleServicesFile: androidGoogleServicesFile}
          : {}),
        package: PACKAGE_NAME,
        versionCode: 223,
        permissions: [
          'FOREGROUND_SERVICE',
          'FOREGROUND_SERVICE_DATA_SYNC',
          'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
          'ACCESS_NETWORK_STATE',
          'ACCESS_WIFI_STATE',
          'CHANGE_WIFI_MULTICAST_STATE',
          'INTERNET',
          'WRITE_SETTINGS',
          'WAKE_LOCK',
          'POST_NOTIFICATIONS',
          ...(!IS_PLAYSTORE ? ['REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'] : []),
        ],
        blockedPermissions: [
          // Casting uses WebRTC data channels, not microphone capture.
          'android.permission.RECORD_AUDIO',
          'android.permission.MANAGE_EXTERNAL_STORAGE',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.READ_MEDIA_VIDEO',
          'android.permission.WRITE_EXTERNAL_STORAGE',
          ...(IS_PLAYSTORE
            ? [
                'android.permission.REQUEST_INSTALL_PACKAGES',
                'com.google.android.gms.permission.AD_ID',
              ]
            : []),
        ],
        queries: [
          {action: 'VIEW', data: {scheme: 'http'}},
          {action: 'VIEW', data: {scheme: 'https'}},
          {action: 'VIEW', data: {scheme: 'vlc'}},
        ],
        allowBackup: true,
        adaptiveIcon: {
          foregroundImage: './assets/adaptive_icon.png',
          backgroundImage: './assets/adaptive_icon_background.png',
          backgroundColor: '#F0F9FF',
        },
        launchMode: 'singleTask',
        supportsPictureInPicture: true,
      },
      ios: {
        ...(!IS_PLAYSTORE && hasIosGooglePlist
          ? {googleServicesFile: iosGoogleServicesFile}
          : {}),
      },
      platforms: ['ios', 'android'],
      extra: {
        vegaCastServiceUrl:
          process.env.VEGA_CAST_SERVICE_URL ||
          'https://cast.vega-app.in/vega-cast/v1',
        // Optional STUN/TURN servers. Use short-lived TURN credentials in builds;
        // never commit a permanent relay secret. Empty means same-LAN ICE only.
        vegaCastIceServers: JSON.parse(
          process.env.VEGA_CAST_ICE_SERVERS || '[]',
        ),
        hasFirebase: HAS_FIREBASE,
        isPlayStore: IS_PLAYSTORE,
        startupNoticeBuild: IS_PLAYSTORE
          ? 'playstore'
          : process.env.GITHUB_ACTIONS === 'true' ? 'github' : 'standalone',
        isTV: IS_TV,
        tmdbApiKey,
        proxyApiUrl,
      },
    },
  };
};
