import React, {useEffect, useMemo} from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  PRISM_ACCENTS,
  PRISM_GLASS_LAYERS,
  PRISM_RADII,
  PRISM_SPRINGS,
  PRISM_TEXT,
  type PrismAccent,
} from '../../theme/prismTheme';
import {FluidPressable} from './FluidPressable';

export interface PrismBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  accent?: PrismAccent;
  rightHeaderAction?: React.ReactNode;
  dismissible?: boolean;
  maxHeightPct?: number;
  contentStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Spring-animated translucent frosted-glass bottom sheet with backdrop scrim,
 * drag-to-dismiss gesture, and rounded specular handle.
 */
export const PrismBottomSheet: React.FC<PrismBottomSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  accent = 'sky',
  rightHeaderAction,
  dismissible = true,
  maxHeightPct = 0.86,
  contentStyle,
  children,
}) => {
  const insets = useSafeAreaInsets();
  const {height: windowHeight} = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const translateY = useSharedValue(windowHeight);
  const backdropOpacity = useSharedValue(0);
  const token = PRISM_ACCENTS[accent];

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = reducedMotion
        ? 1
        : withTiming(1, {duration: 200});
      translateY.value = reducedMotion
        ? 0
        : withSpring(0, PRISM_SPRINGS.sheet);
    } else {
      backdropOpacity.value = withTiming(0, {duration: 160});
      translateY.value = windowHeight;
    }
  }, [backdropOpacity, reducedMotion, translateY, visible, windowHeight]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(visible && dismissible)
        .onUpdate(event => {
          'worklet';
          translateY.value = Math.max(0, event.translationY);
        })
        .onEnd(event => {
          'worklet';
          if (event.translationY > 95 || event.velocityY > 750) {
            translateY.value = withTiming(windowHeight, {duration: 180});
            backdropOpacity.value = withTiming(0, {duration: 180});
            runOnJS(onClose)();
          } else {
            translateY.value = withSpring(0, PRISM_SPRINGS.sheet);
          }
        }),
    [backdropOpacity, dismissible, onClose, translateY, visible, windowHeight],
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{translateY: translateY.value}],
  }));

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) {
          onClose();
        }
      }}>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          {dismissible ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={onClose}
              accessibilityLabel="Close sheet"
            />
          ) : null}
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetShadow,
            token.shadow,
            {
              maxHeight: Math.round(windowHeight * maxHeightPct),
            },
            sheetStyle,
          ]}>
          <View
            style={[
              styles.sheetSurface,
              {
                borderColor: token.border,
                paddingBottom: Math.max(16, insets.bottom + 10),
              },
            ]}>
            <LinearGradient
              pointerEvents="none"
              colors={[...token.sheen]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={[StyleSheet.absoluteFill, styles.sheenOpacity]}
            />
            <View pointerEvents="none" style={styles.innerBorder} />

            {/* Drag handle + optional header */}
            <GestureDetector gesture={panGesture}>
              <View style={styles.handleRegion}>
                <View style={styles.handleBar} />
                {(title || subtitle || rightHeaderAction || dismissible) && (
                  <View style={styles.headerRow}>
                    <View style={styles.headerTitles}>
                      {title ? (
                        <View style={styles.titleRow}>
                          <View
                            style={[
                              styles.accentPip,
                              {backgroundColor: token.main},
                            ]}
                          />
                          <Text numberOfLines={1} style={styles.titleText}>
                            {title}
                          </Text>
                        </View>
                      ) : null}
                      {subtitle ? (
                        <Text numberOfLines={2} style={styles.subtitleText}>
                          {subtitle}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.headerActions}>
                      {rightHeaderAction}
                      {dismissible ? (
                        <FluidPressable
                          onPress={onClose}
                          sheenBorderRadius={17}
                          accessibilityRole="button"
                          accessibilityLabel="Close"
                          style={[
                            styles.closeBtn,
                            {
                              backgroundColor: token.soft,
                              borderColor: token.border,
                            },
                          ]}>
                          <Ionicons
                            name="close"
                            size={18}
                            color={PRISM_TEXT.primary}
                          />
                        </FluidPressable>
                      ) : null}
                    </View>
                  </View>
                )}
              </View>
            </GestureDetector>

            <View style={[styles.contentWrap, contentStyle]}>{children}</View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: PRISM_GLASS_LAYERS.backdropScrim,
  },
  sheetShadow: {
    width: '100%',
    backgroundColor: 'transparent',
  },
  sheetSurface: {
    width: '100%',
    borderTopLeftRadius: PRISM_RADII.xl,
    borderTopRightRadius: PRISM_RADII.xl,
    backgroundColor: PRISM_GLASS_LAYERS.translucentElevated,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  sheenOpacity: {
    opacity: 0.62,
  },
  innerBorder: {
    ...StyleSheet.absoluteFillObject,
    borderTopLeftRadius: PRISM_RADII.xl - 1,
    borderTopRightRadius: PRISM_RADII.xl - 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
    margin: 1,
  },
  handleRegion: {
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  handleBar: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(15, 23, 42, 0.18)',
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTitles: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accentPip: {
    width: 8,
    height: 18,
    borderRadius: 4,
  },
  titleText: {
    color: PRISM_TEXT.primary,
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  subtitleText: {
    color: PRISM_TEXT.secondary,
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 16,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  contentWrap: {
    paddingHorizontal: 18,
  },
});

export default PrismBottomSheet;
