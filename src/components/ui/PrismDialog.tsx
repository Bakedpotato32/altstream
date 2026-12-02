import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Markdown, {MarkdownIt} from 'react-native-markdown-display';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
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

const dialogMarkdown = MarkdownIt({typographer: true, linkify: true});

export type PrismDialogVariant = 'info' | 'success' | 'warning' | 'error';

export interface PrismDialogAction {
  label: string;
  onPress?: () => void;
  variant?: 'default' | 'primary' | 'destructive';
  testID?: string;
  disabled?: boolean;
  dismissOnPress?: boolean;
}

export interface PrismDialogDismissOption {
  label: string;
  onCheckedDismiss: () => void;
}

export interface PrismDialogProps {
  visible: boolean;
  title?: string;
  message?: string;
  messageFormat?: 'plain' | 'markdown';
  variant?: PrismDialogVariant;
  accent?: PrismAccent;
  actions?: PrismDialogAction[];
  dismissOption?: PrismDialogDismissOption;
  progress?: number | null;
  dismissible?: boolean;
  onDismiss: () => void;
  children?: React.ReactNode;
}

const VARIANT_META: Record<
  PrismDialogVariant,
  {
    accent: PrismAccent;
    icon: React.ComponentProps<typeof Ionicons>['name'];
  }
> = {
  info: {accent: 'sky', icon: 'information-circle-outline'},
  success: {accent: 'emerald', icon: 'checkmark-circle-outline'},
  warning: {accent: 'orange', icon: 'warning-outline'},
  error: {accent: 'coral', icon: 'alert-circle-outline'},
};

/**
 * Custom translucent frosted-glass confirmation & alert dialog ("AltStream Prism").
 * Replaces native Android AlertDialog boxes with a spring-animated light-glass surface.
 */
export const PrismDialog: React.FC<PrismDialogProps> = ({
  visible,
  title,
  message,
  messageFormat = 'plain',
  variant = 'info',
  accent,
  actions = [{label: 'OK', variant: 'primary'}],
  dismissOption,
  progress,
  dismissible = true,
  onDismiss,
  children,
}) => {
  const [checkedOption, setCheckedOption] =
    useState<PrismDialogDismissOption | undefined>();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(0.92);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = reducedMotion ? 1 : withTiming(1, {duration: 180});
      scale.value = reducedMotion ? 1 : withSpring(1, PRISM_SPRINGS.bouncy);
    } else {
      opacity.value = withTiming(0, {duration: 140});
      scale.value = 0.92;
      setCheckedOption(undefined);
    }
  }, [opacity, reducedMotion, scale, visible]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{scale: scale.value}],
  }));

  if (!visible) {
    return null;
  }

  const meta = VARIANT_META[variant];
  const resolvedAccent = accent ?? meta.accent;
  const token = PRISM_ACCENTS[resolvedAccent];
  const checked = dismissOption !== undefined && checkedOption === dismissOption;

  const handleDismiss = () => {
    if (checked && dismissOption) {
      dismissOption.onCheckedDismiss();
      setCheckedOption(undefined);
    }
    onDismiss();
  };

  const handleAction = (action: PrismDialogAction) => {
    action.onPress?.();
    if (action.dismissOnPress !== false) {
      handleDismiss();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) {
          handleDismiss();
        }
      }}>
      <View style={styles.backdrop}>
        {dismissible ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleDismiss}
            accessibilityLabel="Dismiss dialog"
          />
        ) : null}

        <Animated.View
          style={[styles.cardShadow, token.shadow, cardAnimatedStyle]}>
          <View style={[styles.cardSurface, {borderColor: token.border}]}>
            <LinearGradient
              pointerEvents="none"
              colors={[...token.sheen]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={[StyleSheet.absoluteFill, styles.sheenOpacity]}
            />
            <View pointerEvents="none" style={styles.innerBorder} />
            <View pointerEvents="none" style={styles.specularTopEdge} />

            {title ? (
              <View style={styles.headerRow}>
                <View
                  style={[
                    styles.iconBadge,
                    {backgroundColor: token.soft, borderColor: token.border},
                  ]}>
                  <Ionicons name={meta.icon} size={20} color={token.deep} />
                </View>
                <Text testID="app-dialog-title" style={styles.titleText}>
                  {title}
                </Text>
              </View>
            ) : null}

            {children ? (
              <View style={styles.customBody}>{children}</View>
            ) : (
              <>
                {(message || progress !== undefined) && (
                  <ScrollView
                    style={styles.messageScroll}
                    showsVerticalScrollIndicator={false}>
                    {message ? (
                      messageFormat === 'markdown' ? (
                        <View testID="app-dialog-message">
                          <Markdown
                            markdownit={dialogMarkdown}
                            style={{
                              body: {
                                color: PRISM_TEXT.secondary,
                                fontSize: 14,
                                lineHeight: 20,
                              },
                              paragraph: {marginTop: 0, marginBottom: 8},
                              link: {
                                color: token.deep,
                                textDecorationLine: 'underline',
                              },
                              code_inline: {
                                backgroundColor: token.soft,
                                color: PRISM_TEXT.primary,
                              },
                            }}>
                            {message}
                          </Markdown>
                        </View>
                      ) : (
                        <Text
                          testID="app-dialog-message"
                          style={styles.messageText}>
                          {message}
                        </Text>
                      )
                    ) : null}

                    {progress === null ? (
                      <ActivityIndicator
                        color={token.main}
                        style={{marginTop: 12}}
                      />
                    ) : progress !== undefined ? (
                      <View
                        accessibilityRole="progressbar"
                        accessibilityValue={{
                          min: 0,
                          max: 100,
                          now: Math.floor(progress * 100),
                        }}
                        style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              backgroundColor: token.main,
                              width: `${Math.max(0, Math.min(100, progress * 100))}%`,
                            },
                          ]}
                        />
                      </View>
                    ) : null}
                  </ScrollView>
                )}

                {dismissOption ? (
                  <FluidPressable
                    onPress={() =>
                      setCheckedOption(checked ? undefined : dismissOption)
                    }
                    accessibilityRole="checkbox"
                    accessibilityLabel={dismissOption.label}
                    accessibilityState={{checked}}
                    sheenBorderRadius={12}
                    style={styles.checkboxRow}>
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={checked ? token.main : PRISM_TEXT.muted}
                    />
                    <Text style={styles.checkboxLabel}>
                      {dismissOption.label}
                    </Text>
                  </FluidPressable>
                ) : null}

                {actions.length > 0 ? (
                  <View style={styles.actionsRow}>
                    {actions.map((action, index) => {
                      const isDestructive = action.variant === 'destructive';
                      const isPrimary = action.variant === 'primary';
                      const btnAccent = isDestructive
                        ? PRISM_ACCENTS.coral
                        : token;

                      return (
                        <FluidPressable
                          key={`${action.label}-${index}`}
                          testID={action.testID}
                          disabled={action.disabled}
                          onPress={() => handleAction(action)}
                          hapticPreset={
                            isPrimary || isDestructive
                              ? 'softSelect'
                              : 'lightTap'
                          }
                          sheenBorderRadius={999}
                          accessibilityRole="button"
                          accessibilityLabel={action.label}
                          style={[
                            styles.actionPill,
                            isPrimary || isDestructive
                              ? {
                                  backgroundColor: btnAccent.main,
                                  borderColor: btnAccent.main,
                                }
                              : {
                                  backgroundColor:
                                    PRISM_GLASS_LAYERS.translucentBase,
                                  borderColor:
                                    PRISM_GLASS_LAYERS.subtleSlateBorder,
                                },
                            action.disabled && {opacity: 0.45},
                          ]}>
                          {isPrimary || isDestructive ? (
                            <LinearGradient
                              pointerEvents="none"
                              colors={[...btnAccent.gradient]}
                              start={{x: 0, y: 0}}
                              end={{x: 1, y: 0}}
                              style={StyleSheet.absoluteFill}
                            />
                          ) : null}
                          <Text
                            style={[
                              styles.actionLabel,
                              {
                                color:
                                  isPrimary || isDestructive
                                    ? PRISM_TEXT.inverse
                                    : PRISM_TEXT.secondary,
                              },
                            ]}>
                            {action.label}
                          </Text>
                        </FluidPressable>
                      );
                    })}
                  </View>
                ) : null}
              </>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: PRISM_GLASS_LAYERS.backdropScrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  cardShadow: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'transparent',
  },
  cardSurface: {
    borderRadius: PRISM_RADII.xl,
    backgroundColor: PRISM_GLASS_LAYERS.translucentElevated,
    borderWidth: 1,
    padding: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  sheenOpacity: {
    opacity: 0.62,
  },
  innerBorder: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: PRISM_RADII.xl - 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PRISM_GLASS_LAYERS.innerBorderWhite,
    margin: 1,
  },
  specularTopEdge: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 1.5,
    backgroundColor: PRISM_GLASS_LAYERS.specularTopEdge,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  titleText: {
    flex: 1,
    color: PRISM_TEXT.primary,
    fontSize: 18,
    fontWeight: '800',
  },
  customBody: {
    width: '100%',
  },
  messageScroll: {
    maxHeight: 300,
    marginBottom: 16,
  },
  messageText: {
    color: PRISM_TEXT.secondary,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.08)',
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    marginBottom: 10,
  },
  checkboxLabel: {
    color: PRISM_TEXT.primary,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  actionPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: PRISM_RADII.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: '800',
  },
});

export default PrismDialog;
