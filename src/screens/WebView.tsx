import {
  BackHandler,
  View,
  Linking,
  ToastAndroid,
} from 'react-native';
import ScreenSafeArea from '../components/ui/ScreenSafeArea';
import {AmbientMeshBackground, PrismGlassCard} from '../components/ui';
import React, {useEffect, useRef, useState} from 'react';
import {WebView} from 'react-native-webview';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {HomeStackParamList} from '../App';
import {isSafeExternalUrl} from '../lib/sandbox/urlGuard';
import {settingsStorage} from '../lib/storage';
import IconButton from '../components/ui/IconButton';
import AppText from '../components/ui/Text';

type Props = NativeStackScreenProps<HomeStackParamList, 'Webview'>;

const Webview = ({route, navigation}: Props) => {
  const link = isSafeExternalUrl(route.params.link) ? route.params.link : '';
  const webViewRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(link);

  useEffect(() => {
    if (settingsStorage.isSkipInAppWebview()) {
      if (link) {
        Linking.openURL(link).catch(() => {
          ToastAndroid.show('Failed to open browser', ToastAndroid.SHORT);
        });
      } else {
        ToastAndroid.show('Unsupported link', ToastAndroid.SHORT);
      }
      navigation.goBack();
    }
  }, [link, navigation]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!canGoBack) {
          return false;
        }
        webViewRef.current?.goBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [canGoBack]);

  const openExternally = () => {
    if (!isSafeExternalUrl(currentUrl)) {
      ToastAndroid.show('Unsupported link', ToastAndroid.SHORT);
      return;
    }
    Linking.openURL(currentUrl).catch(() => {
      ToastAndroid.show('Failed to open browser', ToastAndroid.SHORT);
    });
  };

  if (settingsStorage.isSkipInAppWebview()) {
    return null;
  }

  return (
    <ScreenSafeArea style={{flex: 1, backgroundColor: '#F8FAFC'}}>
      <AmbientMeshBackground variant="sky" />
      <View style={{paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8}}>
        <PrismGlassCard accent="sky" radius={20} elevation="soft">
          <View className="h-14 w-full flex-row items-center justify-between px-4">
            <AppText role="titleLargeEmphasized" style={{color: '#0F172A', fontWeight: '800'}}>
              Web
            </AppText>
            <View className="flex-row items-center gap-2">
              <IconButton
                disabled={!canGoBack}
                icon="arrow-left"
                label="Go back"
                onPress={() => webViewRef.current?.goBack()}
              />
              <IconButton
                disabled={!canGoForward}
                icon="arrow-right"
                label="Go forward"
                onPress={() => webViewRef.current?.goForward()}
              />
              <IconButton
                icon="open-in-new"
                label="Open in browser"
                onPress={openExternally}
              />
              <IconButton
                icon="close"
                label="Close web view"
                onPress={() => {
                  navigation.goBack();
                }}
              />
            </View>
          </View>
        </PrismGlassCard>
      </View>
      {link ? (
        <WebView
          ref={webViewRef}
          domStorageEnabled
          javaScriptEnabled
          onNavigationStateChange={state => {
            setCanGoBack(state.canGoBack);
            setCanGoForward(state.canGoForward);
            if (isSafeExternalUrl(state.url)) {
              setCurrentUrl(state.url);
            }
          }}
          onShouldStartLoadWithRequest={request =>
            request.url === 'about:blank' || isSafeExternalUrl(request.url)
          }
          setSupportMultipleWindows={false}
          source={{uri: link}}
        />
      ) : (
        <View className="flex-1 items-center justify-center">
          <AppText role="bodyLarge" className="text-m3-on-surface-variant">
            Unsupported link
          </AppText>
        </View>
      )}
    </ScreenSafeArea>
  );
};

export default Webview;
