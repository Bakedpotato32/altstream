import React, {useEffect, useRef} from 'react';
import {
  BackHandler,
  Modal,
  Pressable,
  StyleSheet,
  TVFocusGuideView,
  View,
  ViewStyle,
} from 'react-native';
import {isTV} from '../../lib/tv';
import {PrismDialog} from './PrismDialog';

interface MaterialDialogSurfaceProps {
  visible: boolean;
  children: React.ReactNode;
  dismissible?: boolean;
  onDismiss: () => void;
  style?: ViewStyle;
}

const MaterialDialogSurface = ({
  visible,
  children,
  dismissible = true,
  onDismiss,
  style,
}: MaterialDialogSurfaceProps) => {
  const dialogFocusRef = useRef<React.ElementRef<typeof TVFocusGuideView>>(null);

  useEffect(() => {
    if (!isTV || !visible || !dismissible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => sub.remove();
  }, [visible, dismissible, onDismiss]);

  if (!visible) {
    return null;
  }

  if (isTV) {
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onShow={() => dialogFocusRef.current?.requestTVFocus()}
        onRequestClose={() => {
          if (dismissible) onDismiss();
        }}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.32)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}>
          {dismissible && (
            <Pressable
              focusable={false}
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={onDismiss}
            />
          )}
          <TVFocusGuideView
            ref={dialogFocusRef}
            autoFocus
            trapFocusUp
            trapFocusDown
            trapFocusLeft
            trapFocusRight
            style={[
              {
                backgroundColor: '#FFFFFF',
                borderRadius: 24,
                maxWidth: 480,
                width: '90%',
                overflow: 'hidden',
                padding: 24,
                borderWidth: 1,
                borderColor: 'rgba(15, 23, 42, 0.08)',
                zIndex: 10,
              },
              style,
            ]}>
            {children}
          </TVFocusGuideView>
        </View>
      </Modal>
    );
  }

  return (
    <PrismDialog
      visible={visible}
      dismissible={dismissible}
      onDismiss={onDismiss}>
      <View style={style}>{children}</View>
    </PrismDialog>
  );
};

export default MaterialDialogSurface;
