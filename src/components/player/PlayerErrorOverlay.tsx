import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, {useEffect, useState} from 'react';
import {
  Clipboard,
  Platform,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {TVFocusable} from '../tv';
import type {PlaybackErrorDetails} from '../../lib/player/playbackErrorRetry';
import {WaterDropButton} from './WaterDropButton';
import {MPV_PALETTE} from './mpvTheme';

interface PlayerErrorOverlayProps {
  error: PlaybackErrorDetails | null;
  primaryColor: string;
  hasNextServer: boolean;
  isTV: boolean;
  onTryNextServer: () => void;
  onRetry: () => void;
  onGoBack: () => void;
}

function ActionButton({
  label,
  icon,
  isTV,
  backgroundColor,
  borderColor,
  textColor,
  onPress,
  hasTVPreferredFocus,
}: {
  label: string;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  isTV: boolean;
  backgroundColor: string;
  borderColor?: string;
  textColor: string;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
}) {
  const buttonStyle = [
    styles.button,
    {
      backgroundColor,
      borderColor: borderColor ?? 'rgba(255, 255, 255, 0.28)',
      borderWidth: 1,
    },
  ];
  const inner = (
    <View style={styles.buttonContent}>
      <MaterialIcons name={icon} size={18} color={textColor} />
      <Text style={[styles.buttonText, {color: textColor}]}>{label}</Text>
    </View>
  );

  if (isTV) {
    return (
      <TVFocusable
        hasTVPreferredFocus={hasTVPreferredFocus}
        focusBorderColor="#ffffff"
        focusScale={1.06}
        borderRadius={999}
        style={buttonStyle}
        onPress={onPress}>
        {inner}
      </TVFocusable>
    );
  }

  return (
    <WaterDropButton
      onPress={onPress}
      backgroundColor={backgroundColor}
      rimColor={borderColor ?? 'rgba(255, 255, 255, 0.30)'}
      borderRadius={999}
      style={styles.button}>
      {inner}
    </WaterDropButton>
  );
}

export default function PlayerErrorOverlay({
  error,
  primaryColor,
  hasNextServer,
  isTV,
  onTryNextServer,
  onRetry,
  onGoBack,
}: PlayerErrorOverlayProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [error]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!error) return null;

  const handleCopyError = () => {
    Clipboard.setString(error.rawMessage);
    setCopied(true);
    if (Platform.OS === 'android') {
      ToastAndroid.show('Error details copied', ToastAndroid.SHORT);
    }
  };

  return (
    <View style={styles.backdrop} pointerEvents="auto">
      <View style={styles.card}>
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.03)']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.headerRow}>
          <View style={styles.iconBadge}>
            <MaterialIcons name="error-outline" size={24} color={MPV_PALETTE.coral} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>{error.title}</Text>
            {error.codeLabel ? (
              <Text style={styles.codeLabel}>{error.codeLabel}</Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.summary} numberOfLines={4}>
          {error.summary}
        </Text>

        <View style={styles.actions}>
          {hasNextServer ? (
            <ActionButton
              label="Try next server"
              icon="skip-next"
              isTV={isTV}
              hasTVPreferredFocus={true}
              backgroundColor={primaryColor}
              borderColor="rgba(255, 255, 255, 0.42)"
              textColor="#FFFFFF"
              onPress={onTryNextServer}
            />
          ) : null}
          <ActionButton
            label={copied ? 'Copied' : 'Copy error'}
            icon={copied ? 'check' : 'content-copy'}
            isTV={isTV}
            hasTVPreferredFocus={!hasNextServer}
            backgroundColor="rgba(15, 23, 42, 0.42)"
            borderColor="rgba(255, 255, 255, 0.28)"
            textColor="#F8FAFC"
            onPress={handleCopyError}
          />
          <ActionButton
            label="Retry"
            icon="refresh"
            isTV={isTV}
            backgroundColor="rgba(14, 165, 233, 0.24)"
            borderColor="rgba(56, 189, 248, 0.55)"
            textColor="#F8FAFC"
            onPress={onRetry}
          />
          <ActionButton
            label="Go back"
            icon="arrow-back"
            isTV={isTV}
            backgroundColor="rgba(15, 23, 42, 0.36)"
            borderColor="rgba(255, 255, 255, 0.22)"
            textColor="#E2E8F0"
            onPress={onGoBack}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 200,
    elevation: 24,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 23, 42, 0.64)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.30)',
    padding: 22,
    gap: 14,
    shadowColor: '#0EA5E9',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(244, 63, 94, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '800',
  },
  codeLabel: {
    color: '#FB7185',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  summary: {
    color: '#E2E8F0',
    fontSize: 13.5,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  button: {
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buttonText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
});
