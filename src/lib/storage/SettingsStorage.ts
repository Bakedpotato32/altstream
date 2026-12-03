import {normalizePlayerControlStyle, PlayerControlStyle} from '../player/controlStyle';
import {mainStorage} from './StorageService';
import {SettingsKeys} from './settingsKeys';
import {DEFAULT_SEED, isDisallowedSeed} from '../../theme/seeds';
import {normalizePlayerControlLayout, PlayerControlLayout, PlayerControlId, PLAYER_CONTROL_IDS} from '../player/controlLayout';
import {
  clampSubtitleOutlineWidth,
  MPV_DEFAULT_SUBTITLE_PREFS,
  normalizeSubtitleFontId,
  type SubtitleAlignment,
  type SubtitleEdgeStyle,
  type SubtitlePreferences,
} from '../subtitles/style';
import {
  DownloadLocationConfig,
  getDownloadLocationDisplayValue,
  parseDownloadLocation,
  serializeDownloadLocation,
} from '../downloadLocation';

export {SettingsKeys};

/**
 * Storage keys for settings
 */
export type VerificationWindowPolicy = 'ask' | 'allow' | 'block';
export type DiscoveryMode = 'auto' | 'tmdb' | 'aiometadata' | 'off';

/**
 * Settings storage manager
 */
/**
 * Buffer size choices in MB. Size, not time: a minute of a 50 GB remux is far
 * bigger than a minute of a small encode. The patched native load control
 * enforces both caps (and never exceeds 35% of the app heap).
 */
export const BUFFER_LIMITS = {
  forwardMin: 16,
  forwardMax: 256,
  backMax: 128,
  step: 16,
} as const;
/** Connections one download may open; servers that refuse extra ones lower it. */
export const MIN_DOWNLOAD_CONNECTIONS = 1;
export const MAX_DOWNLOAD_CONNECTIONS = 16;
const DEFAULT_DOWNLOAD_CONNECTIONS = 4;

const isValidConnectionCount = (value: number | undefined): value is number =>
  Number.isInteger(value) &&
  (value as number) >= MIN_DOWNLOAD_CONNECTIONS &&
  (value as number) <= MAX_DOWNLOAD_CONNECTIONS;

/** Seek steps in seconds, from 5 to 90 in increments of 5. */
export const SEEK_INTERVAL_OPTIONS = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90,
] as const;
const DEFAULT_SEEK_INTERVAL = 10;

const isValidSeekInterval = (value: number | undefined): value is number =>
  (SEEK_INTERVAL_OPTIONS as readonly number[]).includes(value as number);
/** Speeds offered by the player speed picker. */
export const PLAYBACK_SPEEDS = [
  0.25, 0.5, 0.75, 1.0, 1.25, 1.35, 1.5, 1.75, 2.0, 2.5, 3.0,
] as const;
export const PLAYBACK_SPEED_MIN = 0.25;
export const PLAYBACK_SPEED_MAX = 3;
export const PLAYBACK_SPEED_STEP = 0.05;
const DEFAULT_PLAYBACK_SPEED = 1.0;

/** MPV aspect ratio & zoom modes supported in the player HUD & drawer. */
export const MPV_ASPECT_MODES = [
  {mode: 'fit', label: 'Fit'},
  {mode: 'fill', label: 'Fill'},
  {mode: 'stretch', label: 'Stretch'},
  {mode: '16:9', label: '16:9'},
  {mode: '4:3', label: '4:3'},
] as const;
export type MpvAspectMode = (typeof MPV_ASPECT_MODES)[number]['mode'];
const DEFAULT_MPV_ASPECT_MODE: MpvAspectMode = 'fit';

export const MPV_HUD_TIMEOUT_OPTIONS = [3, 4, 6] as const;
export const MPV_SKIP_INTRO_OPTIONS = [45, 60, 85] as const;
export const MPV_HOLD_SPEED_OPTIONS = [1.5, 2.0, 2.5, 3.0] as const;
export const MPV_HUD_THEMES = ['dark', 'light'] as const;
export type MpvHudTheme = (typeof MPV_HUD_THEMES)[number];

/** Video fit modes in the order the player button cycles through them. */
export const PLAYER_RESIZE_MODES = [
  {mode: 'none', label: 'Fit'},
  {mode: 'cover', label: 'Cover'},
  {mode: 'stretch', label: 'Stretch'},
  {mode: 'contain', label: 'Contain'},
] as const;
export type PlayerResizeMode = (typeof PLAYER_RESIZE_MODES)[number]['mode'];
const DEFAULT_RESIZE_MODE: PlayerResizeMode = 'none';

const isMpvAspectMode = (value: unknown): value is MpvAspectMode =>
  MPV_ASPECT_MODES.some(option => option.mode === value);

const isMpvHudTheme = (value: unknown): value is MpvHudTheme =>
  value === 'dark' || value === 'light';

const isPlayerResizeMode = (value: unknown): value is PlayerResizeMode =>
  PLAYER_RESIZE_MODES.some(option => option.mode === value);

const isAllowedPlaybackSpeed = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= PLAYBACK_SPEED_MIN && value <= PLAYBACK_SPEED_MAX &&
  Math.abs(value / PLAYBACK_SPEED_STEP - Math.round(value / PLAYBACK_SPEED_STEP)) < 1e-6;

const DEFAULT_FORWARD_BUFFER_MB = 64;
const DEFAULT_BACK_BUFFER_MB = 0;

/** Rounds to the slider step and clamps; falls back for missing values. */
const clampBufferMB = (
  value: number | undefined,
  min: number,
  max: number,
  fallback: number,
): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const stepped = Math.round(value / BUFFER_LIMITS.step) * BUFFER_LIMITS.step;
  return Math.min(Math.max(stepped, min), max);
};

export class SettingsStorage {
  getVerificationWindowPolicy(): VerificationWindowPolicy {
    const value = mainStorage.getString(SettingsKeys.VERIFICATION_WINDOWS);
    return value === 'allow' || value === 'block' ? value : 'ask';
  }

  setVerificationWindowPolicy(value: VerificationWindowPolicy): void {
    mainStorage.setString(SettingsKeys.VERIFICATION_WINDOWS, value);
  }

  isOpenVideosFromOtherAppsEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.OPEN_VIDEOS_FROM_OTHER_APPS, true);
  }

  setOpenVideosFromOtherAppsEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.OPEN_VIDEOS_FROM_OTHER_APPS, enabled);
  }

  isAlwaysCastMode(): boolean {
    return mainStorage.getBool(SettingsKeys.ALWAYS_CAST_MODE);
  }

  setAlwaysCastMode(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.ALWAYS_CAST_MODE, enabled);
  }

  /**
   * Opt-in (off by default): when on, tapping a movie/episode first offers to
   * play a file from this device, and only loads online streams if the user
   * declines.
   */
  isAskLocalFileFirst(): boolean {
    return mainStorage.getBool(SettingsKeys.ASK_LOCAL_FILE_FIRST, false);
  }

  setAskLocalFileFirst(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.ASK_LOCAL_FILE_FIRST, enabled);
  }

  /** Off: a torrent downloads only about a minute ahead of playback. */
  isTorrentFullDownload(): boolean {
    return mainStorage.getBool(SettingsKeys.TORRENT_FULL_DOWNLOAD, true);
  }

  setTorrentFullDownload(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.TORRENT_FULL_DOWNLOAD, enabled);
  }

  isSyncEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.SYNC_ENABLED, true);
  }

  setSyncEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.SYNC_ENABLED, enabled);
  }

  // Theme settings
  getPrimaryColor(): string {
    const stored = mainStorage.getString(SettingsKeys.PRIMARY_COLOR);
    if (!stored || isDisallowedSeed(stored)) {
      return DEFAULT_SEED;
    }
    return stored;
  }

  setPrimaryColor(color: string): void {
    mainStorage.setString(SettingsKeys.PRIMARY_COLOR, color);
  }

  isCustomTheme(): boolean {
    return mainStorage.getBool(SettingsKeys.IS_CUSTOM_THEME);
  }

  setCustomTheme(isCustom: boolean): void {
    mainStorage.setBool(SettingsKeys.IS_CUSTOM_THEME, isCustom);
  }

  getCustomColor(): string {
    const stored = mainStorage.getString(SettingsKeys.CUSTOM_COLOR);
    if (!stored || isDisallowedSeed(stored)) {
      return DEFAULT_SEED;
    }
    return stored;
  }

  setCustomColor(color: string): void {
    mainStorage.setString(SettingsKeys.CUSTOM_COLOR, color);
  }

  /**
   * Accent source for the Material 3 palette. `wallpaper` follows Material You
   * (Android 12+), `custom` derives the palette from the stored seed color.
   */
  getAccentSource(): 'wallpaper' | 'custom' {
    return mainStorage.getString(SettingsKeys.ACCENT_SOURCE) === 'wallpaper'
      ? 'wallpaper'
      : 'custom';
  }

  setAccentSource(source: 'wallpaper' | 'custom'): void {
    mainStorage.setString(SettingsKeys.ACCENT_SOURCE, source);
  }

  isDynamicInfoAccentEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.DYNAMIC_INFO_ACCENT, true);
  }

  setDynamicInfoAccentEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.DYNAMIC_INFO_ACCENT, enabled);
  }

  getLauncherIcon(): 'white' | 'tomato' | 'gray' | 'blue' {
    const icon = mainStorage.getString(SettingsKeys.LAUNCHER_ICON);
    return icon === 'white' ||
      icon === 'tomato' ||
      icon === 'gray' ||
      icon === 'blue'
      ? icon
      : 'white';
  }

  setLauncherIcon(
    icon: 'white' | 'tomato' | 'gray' | 'blue',
  ): void {
    mainStorage.setString(SettingsKeys.LAUNCHER_ICON, icon);
  }

  // UI preferences
  showTabBarLabels(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_TAB_BAR_LABELS, true);
  }

  setShowTabBarLabels(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_TAB_BAR_LABELS, show);
  }

  isGlassTabBarEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.GLASS_TAB_BAR, true);
  }

  setGlassTabBarEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.GLASS_TAB_BAR, enabled);
  }

  hideGlassTabBarInSubpages(): boolean {
    return mainStorage.getBool(
      SettingsKeys.HIDE_GLASS_TAB_BAR_IN_SUBPAGES,
      true,
    );
  }

  setHideGlassTabBarInSubpages(hide: boolean): void {
    mainStorage.setBool(SettingsKeys.HIDE_GLASS_TAB_BAR_IN_SUBPAGES, hide);
  }

  hideDownloadsTab(): boolean {
    return mainStorage.getBool(SettingsKeys.HIDE_DOWNLOADS_TAB, false);
  }

  setHideDownloadsTab(hide: boolean): void {
    mainStorage.setBool(SettingsKeys.HIDE_DOWNLOADS_TAB, hide);
  }

  /** Continue watching row on Home. Playback positions are saved either way. */
  showContinueWatching(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_CONTINUE_WATCHING, true);
  }

  setShowContinueWatching(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_CONTINUE_WATCHING, show);
  }

  showHeroLibraryButton(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_HERO_LIBRARY_BUTTON, false);
  }

  hideAdultProviders(): boolean {
    return mainStorage.getBool(SettingsKeys.HIDE_ADULT_PROVIDERS, false);
  }

  setHideAdultProviders(hide: boolean): void {
    mainStorage.setBool(SettingsKeys.HIDE_ADULT_PROVIDERS, hide);
  }

  setShowHeroLibraryButton(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_HERO_LIBRARY_BUTTON, show);
  }

  isHoldPreviewEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.HOLD_PREVIEW_ENABLED, true);
  }

  setHoldPreviewEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.HOLD_PREVIEW_ENABLED, enabled);
  }

  isHoldPreviewOnlyWhileHolding(): boolean {
    return mainStorage.getBool(
      SettingsKeys.HOLD_PREVIEW_ONLY_WHILE_HOLDING,
      false,
    );
  }

  setHoldPreviewOnlyWhileHolding(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.HOLD_PREVIEW_ONLY_WHILE_HOLDING, enabled);
  }

  isHapticFeedbackEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.HAPTIC_FEEDBACK, true);
  }
  setHapticFeedbackEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.HAPTIC_FEEDBACK, enabled);
  }

  isNotificationsEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.NOTIFICATIONS_ENABLED, true);
  }

  setNotificationsEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.NOTIFICATIONS_ENABLED, enabled);
  }

  getSettingsSearchHistory(): string[] {
    return mainStorage.getArray<string>(SettingsKeys.SETTINGS_SEARCH_HISTORY) ?? [];
  }

  setSettingsSearchHistory(history: string[]): void {
    mainStorage.setArray(SettingsKeys.SETTINGS_SEARCH_HISTORY, history);
  }

  // Update settings
  getUpdateChannel(): 'stable' | 'beta' {
    return mainStorage.getString(SettingsKeys.UPDATE_CHANNEL) === 'beta' ? 'beta' : 'stable';
  }

  setUpdateChannel(channel: 'stable' | 'beta'): void {
    mainStorage.setString(SettingsKeys.UPDATE_CHANNEL, channel);
  }

  isAutoCheckUpdateEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AUTO_CHECK_UPDATE, true);
  }

  isProviderAutoUpdateEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AUTO_UPDATE_PROVIDERS, true);
  }

  setProviderAutoUpdateEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AUTO_UPDATE_PROVIDERS, enabled);
  }

  setAutoCheckUpdateEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AUTO_CHECK_UPDATE, enabled);
  }

  isAutoDownloadEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AUTO_DOWNLOAD, true);
  }

  setAutoDownloadEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AUTO_DOWNLOAD, enabled);
  }

  // Player settings
  showMediaControls(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_MEDIA_CONTROLS, true);
  }

  setShowMediaControls(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_MEDIA_CONTROLS, show);
  }

  showHamburgerMenu(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_HAMBURGER_MENU, true);
  }

  setShowHamburgerMenu(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_HAMBURGER_MENU, show);
  }

  hideSeekButtons(): boolean {
    return mainStorage.getBool(SettingsKeys.HIDE_SEEK_BUTTONS, false);
  }

  setHideSeekButtons(hide: boolean): void {
    mainStorage.setBool(SettingsKeys.HIDE_SEEK_BUTTONS, hide);
  }

  showPlayerEpisodeSidebar(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_PLAYER_EPISODE_SIDEBAR, true);
  }

  setShowPlayerEpisodeSidebar(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_PLAYER_EPISODE_SIDEBAR, show);
  }

  isAutoPlayNextEpisodeEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AUTO_PLAY_NEXT_EPISODE, true);
  }

  setAutoPlayNextEpisode(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AUTO_PLAY_NEXT_EPISODE, enabled);
  }

  isAmbientVideoEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AMBIENT_VIDEO, false);
  }

  setAmbientVideoEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AMBIENT_VIDEO, enabled);
  }

  getAmbientIntensity(): number {
    const value = mainStorage.getNumber(SettingsKeys.AMBIENT_INTENSITY);
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.35;
  }

  setAmbientIntensity(value: number): void {
    if (Number.isFinite(value)) mainStorage.setNumber(SettingsKeys.AMBIENT_INTENSITY, Math.max(0, Math.min(1, value)));
  }

  getAmbientSpread(): number {
    const value = mainStorage.getNumber(SettingsKeys.AMBIENT_SPREAD);
    return typeof value === 'number' && Number.isFinite(value) ? Math.max(0.1, Math.min(3, value)) : 1;
  }

  setAmbientSpread(value: number): void {
    if (Number.isFinite(value)) mainStorage.setNumber(SettingsKeys.AMBIENT_SPREAD, Math.max(0.1, Math.min(3, value)));
  }

  getAmbientResponseMs(): number {
    const value = mainStorage.getNumber(SettingsKeys.AMBIENT_RESPONSE);
    return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.max(16, Math.min(1000, value))) : 220;
  }

  setAmbientResponseMs(value: number): void {
    if (Number.isFinite(value)) mainStorage.setNumber(SettingsKeys.AMBIENT_RESPONSE, Math.round(Math.max(16, Math.min(1000, value))));
  }

  showSleepTimer(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_SLEEP_TIMER, true);
  }

  setShowSleepTimer(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_SLEEP_TIMER, show);
  }

  isShowTimeRemaining(): boolean {
    return mainStorage.getBool(SettingsKeys.SHOW_TIME_REMAINING, false);
  }

  setShowTimeRemaining(show: boolean): void {
    mainStorage.setBool(SettingsKeys.SHOW_TIME_REMAINING, show);
  }

  isEnable2xGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.ENABLE_2X_GESTURE, false);
  }

  setEnable2xGesture(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.ENABLE_2X_GESTURE, enabled);
  }

  isSwipeGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.ENABLE_SWIPE_GESTURE, true);
  }

  setSwipeGestureEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.ENABLE_SWIPE_GESTURE, enabled);
  }

  isVolumeBoostEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.ENABLE_VOLUME_BOOST, true);
  }

  setVolumeBoostEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.ENABLE_VOLUME_BOOST, enabled);
  }

  getSeekInterval(): number {
    const value = mainStorage.getNumber(SettingsKeys.SEEK_INTERVAL);
    return isValidSeekInterval(value) ? value : DEFAULT_SEEK_INTERVAL;
  }

  setSeekInterval(seconds: number): void {
    if (isValidSeekInterval(seconds)) {
      mainStorage.setNumber(SettingsKeys.SEEK_INTERVAL, seconds);
    }
  }

  // Quality settings
  getExcludedQualities(): string[] {
    return mainStorage.getArray<string>(SettingsKeys.EXCLUDED_QUALITIES) || [];
  }

  setExcludedQualities(qualities: string[]): void {
    mainStorage.setArray(SettingsKeys.EXCLUDED_QUALITIES, qualities);
  }

  /** Installed provider keys in the user's order (see providerOrderKey). */
  getProviderOrder(): string[] {
    return mainStorage.getArray<string>(SettingsKeys.PROVIDER_ORDER) || [];
  }

  setProviderOrder(keys: string[]): void {
    mainStorage.setArray(SettingsKeys.PROVIDER_ORDER, keys);
  }

  getDownloadLocationConfig(): DownloadLocationConfig | null {
    return parseDownloadLocation(
      mainStorage.getString(SettingsKeys.DOWNLOAD_LOCATION),
    );
  }

  getDownloadLocation(): string {
    return getDownloadLocationDisplayValue(this.getDownloadLocationConfig());
  }

  setDownloadLocation(location: DownloadLocationConfig): void {
    mainStorage.setString(
      SettingsKeys.DOWNLOAD_LOCATION,
      serializeDownloadLocation(location),
    );
  }

  resetDownloadLocation(): void {
    mainStorage.delete(SettingsKeys.DOWNLOAD_LOCATION);
  }

  getForwardBufferMB(): number {
    return clampBufferMB(
      mainStorage.getNumber(SettingsKeys.FORWARD_BUFFER_MB),
      BUFFER_LIMITS.forwardMin,
      BUFFER_LIMITS.forwardMax,
      DEFAULT_FORWARD_BUFFER_MB,
    );
  }

  setForwardBufferMB(mb: number): void {
    mainStorage.setNumber(
      SettingsKeys.FORWARD_BUFFER_MB,
      clampBufferMB(
        mb,
        BUFFER_LIMITS.forwardMin,
        BUFFER_LIMITS.forwardMax,
        DEFAULT_FORWARD_BUFFER_MB,
      ),
    );
  }

  getBackBufferMB(): number {
    return clampBufferMB(
      mainStorage.getNumber(SettingsKeys.BACK_BUFFER_MB),
      0,
      BUFFER_LIMITS.backMax,
      DEFAULT_BACK_BUFFER_MB,
    );
  }

  setBackBufferMB(mb: number): void {
    mainStorage.setNumber(
      SettingsKeys.BACK_BUFFER_MB,
      clampBufferMB(mb, 0, BUFFER_LIMITS.backMax, DEFAULT_BACK_BUFFER_MB),
    );
  }

  getPlaybackSpeed(): number {
    const value = mainStorage.getNumber(SettingsKeys.PLAYBACK_SPEED);
    return isAllowedPlaybackSpeed(value) ? value : DEFAULT_PLAYBACK_SPEED;
  }

  getPlayerControlStyle(): PlayerControlStyle {
    try {
      return normalizePlayerControlStyle(JSON.parse(mainStorage.getString(SettingsKeys.PLAYER_CONTROL_STYLE) || 'null'));
    } catch {
      return normalizePlayerControlStyle(null);
    }
  }

  setPlayerControlStyle(style: PlayerControlStyle): void {
    mainStorage.setString(SettingsKeys.PLAYER_CONTROL_STYLE, JSON.stringify(normalizePlayerControlStyle(style)));
  }

  getPlayerControlLayout(): PlayerControlLayout {
    try {
      return normalizePlayerControlLayout(JSON.parse(mainStorage.getString(SettingsKeys.PLAYER_CONTROL_LAYOUT) || 'null'));
    } catch {
      return normalizePlayerControlLayout(null);
    }
  }

  getPlayerManualOrientation(): 'portrait_up' | 'landscape' {
    return mainStorage.getString(SettingsKeys.PLAYER_MANUAL_ORIENTATION) === 'portrait_up'
      ? 'portrait_up'
      : 'landscape';
  }

  setPlayerManualOrientation(orientation: 'portrait_up' | 'landscape'): void {
    mainStorage.setString(SettingsKeys.PLAYER_MANUAL_ORIENTATION, orientation);
  }

  isPlayerAutoRotateEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.PLAYER_AUTO_ROTATE, false);
  }

  setPlayerAutoRotateEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.PLAYER_AUTO_ROTATE, enabled);
  }

  getHiddenPlayerControls(): PlayerControlId[] {
    const saved = mainStorage.getArray<string>(SettingsKeys.HIDDEN_PLAYER_CONTROLS) || [];
    const hidden = new Set<PlayerControlId>((Array.isArray(saved) ? saved : []).filter(id =>
      PLAYER_CONTROL_IDS.includes(id as PlayerControlId) && id !== 'sleep' && id !== 'episodes' && id !== 'rotate',
    ) as PlayerControlId[]);
    // Preserve the legacy visibility keys used by existing backups and Arrange.
    if (!this.showSleepTimer()) hidden.add('sleep');
    if (!this.showPlayerEpisodeSidebar()) hidden.add('episodes');
    if (!mainStorage.getBool(SettingsKeys.SHOW_PLAYER_ROTATE, false)) hidden.add('rotate');
    return [...hidden];
  }

  setHiddenPlayerControls(hidden: PlayerControlId[]): void {
    const ids = new Set(hidden.filter(id => PLAYER_CONTROL_IDS.includes(id)));
    this.setShowSleepTimer(!ids.has('sleep'));
    this.setShowPlayerEpisodeSidebar(!ids.has('episodes'));
    mainStorage.setBool(SettingsKeys.SHOW_PLAYER_ROTATE, !ids.has('rotate'));
    mainStorage.setArray(SettingsKeys.HIDDEN_PLAYER_CONTROLS, [...ids].filter(id =>
      id !== 'sleep' && id !== 'episodes' && id !== 'rotate',
    ));
  }

  setPlayerControlLayout(layout: PlayerControlLayout): void {
    mainStorage.setString(SettingsKeys.PLAYER_CONTROL_LAYOUT, JSON.stringify(normalizePlayerControlLayout(layout)));
  }

  setPlaybackSpeed(speed: number): void {
    if (isAllowedPlaybackSpeed(speed)) {
      mainStorage.setNumber(SettingsKeys.PLAYBACK_SPEED, speed);
    }
  }

  getDefaultResizeMode(): PlayerResizeMode {
    const value = mainStorage.getString(SettingsKeys.DEFAULT_RESIZE_MODE);
    return isPlayerResizeMode(value) ? value : DEFAULT_RESIZE_MODE;
  }

  setDefaultResizeMode(mode: PlayerResizeMode): void {
    if (isPlayerResizeMode(mode)) {
      mainStorage.setString(SettingsKeys.DEFAULT_RESIZE_MODE, mode);
    }
  }

  getDownloadConcurrency(): number {
    const value = mainStorage.getNumber(SettingsKeys.DOWNLOAD_CONCURRENCY);
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(Math.max(Math.round(value), 1), 5)
      : 2;
  }

  isAutoDownloadServerFallbackEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.AUTO_DOWNLOAD_SERVER_FALLBACK, true);
  }

  setAutoDownloadServerFallbackEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.AUTO_DOWNLOAD_SERVER_FALLBACK, enabled);
  }

  setDownloadConcurrency(value: number): void {
    mainStorage.setNumber(
      SettingsKeys.DOWNLOAD_CONCURRENCY,
      Math.min(Math.max(Math.round(value), 1), 5),
    );
  }

  getDownloadConnections(): number {
    const value = mainStorage.getNumber(SettingsKeys.DOWNLOAD_CONNECTIONS);
    return isValidConnectionCount(value) ? value : DEFAULT_DOWNLOAD_CONNECTIONS;
  }

  setDownloadConnections(value: number): void {
    if (isValidConnectionCount(value)) {
      mainStorage.setNumber(SettingsKeys.DOWNLOAD_CONNECTIONS, value);
    }
  }

  getParallelStreaming(): boolean {
    return mainStorage.getBool(SettingsKeys.PARALLEL_STREAMING, false);
  }

  setParallelStreaming(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.PARALLEL_STREAMING, enabled);
  }

  // Subtitle settings
  getSubtitleFontSize(): number {
    const raw =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_FONT_SIZE) ??
      MPV_DEFAULT_SUBTITLE_PREFS.fontSize;
    return Math.round(Math.max(12, Math.min(44, raw)));
  }

  setSubtitleFontSize(size: number): void {
    const next = Math.round(Math.max(12, Math.min(44, size)));
    mainStorage.setNumber(SettingsKeys.SUBTITLE_FONT_SIZE, next);
  }

  getSubtitleOpacity(): number {
    const opacityStr = mainStorage.getString(SettingsKeys.SUBTITLE_OPACITY);
    if (opacityStr !== undefined && opacityStr !== '') {
      const parsed = parseFloat(opacityStr);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed));
      }
    }
    return MPV_DEFAULT_SUBTITLE_PREFS.backgroundOpacity;
  }

  setSubtitleOpacity(opacity: number): void {
    const clamped = Math.max(0, Math.min(1, opacity));
    mainStorage.setString(SettingsKeys.SUBTITLE_OPACITY, clamped.toString());
  }

  getSubtitleTextOpacity(): number {
    const value = mainStorage.getNumber(SettingsKeys.SUBTITLE_TEXT_OPACITY);
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(Math.max(value, 0.5), 1)
      : MPV_DEFAULT_SUBTITLE_PREFS.textOpacity;
  }

  setSubtitleTextOpacity(opacity: number): void {
    mainStorage.setNumber(
      SettingsKeys.SUBTITLE_TEXT_OPACITY,
      Math.min(Math.max(opacity, 0.5), 1),
    );
  }

  getSubtitleBottomPadding(): number {
    return mainStorage.getNumber(SettingsKeys.SUBTITLE_BOTTOM_PADDING) ?? 10;
  }

  setSubtitleBottomPadding(padding: number): void {
    mainStorage.setNumber(SettingsKeys.SUBTITLE_BOTTOM_PADDING, padding);
  }

  getSubtitleBottomMarginPct(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_BOTTOM_MARGIN_PCT) ??
      MPV_DEFAULT_SUBTITLE_PREFS.bottomMarginPct;
    return Math.round(Math.max(0, Math.min(35, val)));
  }

  setSubtitleBottomMarginPct(pct: number): void {
    const clamped = Math.round(Math.max(0, Math.min(35, pct)));
    mainStorage.setNumber(SettingsKeys.SUBTITLE_BOTTOM_MARGIN_PCT, clamped);
    mainStorage.setNumber(SettingsKeys.SUBTITLE_BOTTOM_PADDING, clamped * 3);
  }

  getSubtitleTextColor(): string {
    return (
      mainStorage.getString(SettingsKeys.SUBTITLE_TEXT_COLOR) ||
      MPV_DEFAULT_SUBTITLE_PREFS.textColor
    );
  }

  setSubtitleTextColor(color: string): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_TEXT_COLOR, color);
  }

  getSubtitleFontFamily(): string {
    return (
      mainStorage.getString(SettingsKeys.SUBTITLE_FONT_FAMILY) || 'default'
    );
  }

  setSubtitleFontFamily(font: string): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_FONT_FAMILY, font);
  }

  isSubtitleBold(): boolean {
    return mainStorage.getBool(
      SettingsKeys.SUBTITLE_BOLD,
      MPV_DEFAULT_SUBTITLE_PREFS.bold,
    );
  }

  setSubtitleBold(bold: boolean): void {
    mainStorage.setBool(SettingsKeys.SUBTITLE_BOLD, bold);
  }

  isSubtitleItalic(): boolean {
    return mainStorage.getBool(
      SettingsKeys.SUBTITLE_ITALIC,
      MPV_DEFAULT_SUBTITLE_PREFS.italic,
    );
  }

  setSubtitleItalic(italic: boolean): void {
    mainStorage.setBool(SettingsKeys.SUBTITLE_ITALIC, italic);
  }

  getSubtitleEdgeType(): SubtitleEdgeStyle {
    const val = mainStorage.getString(SettingsKeys.SUBTITLE_EDGE_TYPE);
    if (
      val === 'heavyOutline' ||
      val === 'dropShadow' ||
      val === 'raised' ||
      val === 'depressed' ||
      val === 'none'
    ) {
      return val;
    }
    return 'outline';
  }

  setSubtitleEdgeType(edgeType: SubtitleEdgeStyle): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_EDGE_TYPE, edgeType);
  }

  getSubtitleEdgeColor(): string {
    return (
      mainStorage.getString(SettingsKeys.SUBTITLE_EDGE_COLOR) ||
      MPV_DEFAULT_SUBTITLE_PREFS.edgeColor
    );
  }

  setSubtitleEdgeColor(color: string): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_EDGE_COLOR, color);
  }

  getSubtitleOutlineWidth(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_OUTLINE_WIDTH) ??
      MPV_DEFAULT_SUBTITLE_PREFS.outlineWidth;
    return clampSubtitleOutlineWidth(val);
  }

  setSubtitleOutlineWidth(width: number): void {
    mainStorage.setNumber(
      SettingsKeys.SUBTITLE_OUTLINE_WIDTH,
      clampSubtitleOutlineWidth(width),
    );
  }

  isSubtitleDropShadowEnabled(): boolean {
    const defaultEnabled =
      this.getSubtitleEdgeType() === 'dropShadow'
        ? true
        : MPV_DEFAULT_SUBTITLE_PREFS.dropShadow;
    return mainStorage.getBool(SettingsKeys.SUBTITLE_DROP_SHADOW, defaultEnabled);
  }

  setSubtitleDropShadowEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.SUBTITLE_DROP_SHADOW, enabled);
  }

  getSubtitleShadowBlur(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_SHADOW_BLUR) ??
      MPV_DEFAULT_SUBTITLE_PREFS.shadowBlur;
    return Math.round(Math.max(0, Math.min(10, val)));
  }

  setSubtitleShadowBlur(blur: number): void {
    mainStorage.setNumber(
      SettingsKeys.SUBTITLE_SHADOW_BLUR,
      Math.round(Math.max(0, Math.min(10, blur))),
    );
  }

  getSubtitleAlignment(): SubtitleAlignment {
    const raw = mainStorage.getString(SettingsKeys.SUBTITLE_ALIGNMENT);
    if (raw === 'left' || raw === 'right') return raw;
    return 'center';
  }

  setSubtitleAlignment(alignment: SubtitleAlignment): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_ALIGNMENT, alignment);
  }

  getSubtitleLineHeight(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_LINE_HEIGHT) ??
      MPV_DEFAULT_SUBTITLE_PREFS.lineHeight;
    return Math.max(1.0, Math.min(1.6, Number(val.toFixed(2))));
  }

  setSubtitleLineHeight(lineHeight: number): void {
    const clamped = Math.max(1.0, Math.min(1.6, Number(lineHeight.toFixed(2))));
    mainStorage.setNumber(SettingsKeys.SUBTITLE_LINE_HEIGHT, clamped);
  }

  getSubtitleMaxWidthPct(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_MAX_WIDTH_PCT) ??
      MPV_DEFAULT_SUBTITLE_PREFS.maxWidthPct;
    return Math.round(Math.max(60, Math.min(100, val)));
  }

  setSubtitleMaxWidthPct(pct: number): void {
    mainStorage.setNumber(
      SettingsKeys.SUBTITLE_MAX_WIDTH_PCT,
      Math.round(Math.max(60, Math.min(100, pct))),
    );
  }

  getSubtitleBgColor(): string {
    return (
      mainStorage.getString(SettingsKeys.SUBTITLE_BG_COLOR) ||
      MPV_DEFAULT_SUBTITLE_PREFS.backgroundColor
    );
  }

  setSubtitleBgColor(color: string): void {
    mainStorage.setString(SettingsKeys.SUBTITLE_BG_COLOR, color);
  }

  getSubtitleBgRadius(): number {
    const val =
      mainStorage.getNumber(SettingsKeys.SUBTITLE_BG_RADIUS) ??
      MPV_DEFAULT_SUBTITLE_PREFS.backgroundRadius;
    return Math.round(Math.max(0, Math.min(16, val)));
  }

  setSubtitleBgRadius(radius: number): void {
    mainStorage.setNumber(
      SettingsKeys.SUBTITLE_BG_RADIUS,
      Math.round(Math.max(0, Math.min(16, radius))),
    );
  }

  getSubtitlePreferences(): SubtitlePreferences {
    return {
      fontSize: this.getSubtitleFontSize(),
      fontFamily: normalizeSubtitleFontId(this.getSubtitleFontFamily()),
      bold: this.isSubtitleBold(),
      italic: this.isSubtitleItalic(),
      textColor: this.getSubtitleTextColor(),
      textOpacity: this.getSubtitleTextOpacity(),
      edgeType: this.getSubtitleEdgeType(),
      outlineWidth: this.getSubtitleOutlineWidth(),
      edgeColor: this.getSubtitleEdgeColor(),
      dropShadow: this.isSubtitleDropShadowEnabled(),
      shadowBlur: this.getSubtitleShadowBlur(),
      bottomMarginPct: this.getSubtitleBottomMarginPct(),
      alignment: this.getSubtitleAlignment(),
      lineHeight: this.getSubtitleLineHeight(),
      maxWidthPct: this.getSubtitleMaxWidthPct(),
      backgroundColor: this.getSubtitleBgColor(),
      backgroundOpacity: this.getSubtitleOpacity(),
      backgroundRadius: this.getSubtitleBgRadius(),
    };
  }

  setSubtitlePreferences(
    patch: Partial<SubtitlePreferences>,
  ): SubtitlePreferences {
    if (patch.fontSize !== undefined) this.setSubtitleFontSize(patch.fontSize);
    if (patch.fontFamily !== undefined)
      this.setSubtitleFontFamily(patch.fontFamily);
    if (patch.bold !== undefined) this.setSubtitleBold(patch.bold);
    if (patch.italic !== undefined) this.setSubtitleItalic(patch.italic);
    if (patch.textColor !== undefined)
      this.setSubtitleTextColor(patch.textColor);
    if (patch.textOpacity !== undefined)
      this.setSubtitleTextOpacity(patch.textOpacity);
    if (patch.edgeType !== undefined) this.setSubtitleEdgeType(patch.edgeType);
    if (patch.outlineWidth !== undefined)
      this.setSubtitleOutlineWidth(patch.outlineWidth);
    if (patch.edgeColor !== undefined)
      this.setSubtitleEdgeColor(patch.edgeColor);
    if (patch.dropShadow !== undefined)
      this.setSubtitleDropShadowEnabled(patch.dropShadow);
    if (patch.shadowBlur !== undefined)
      this.setSubtitleShadowBlur(patch.shadowBlur);
    if (patch.bottomMarginPct !== undefined)
      this.setSubtitleBottomMarginPct(patch.bottomMarginPct);
    if (patch.alignment !== undefined)
      this.setSubtitleAlignment(patch.alignment);
    if (patch.lineHeight !== undefined)
      this.setSubtitleLineHeight(patch.lineHeight);
    if (patch.maxWidthPct !== undefined)
      this.setSubtitleMaxWidthPct(patch.maxWidthPct);
    if (patch.backgroundColor !== undefined)
      this.setSubtitleBgColor(patch.backgroundColor);
    if (patch.backgroundOpacity !== undefined)
      this.setSubtitleOpacity(patch.backgroundOpacity);
    if (patch.backgroundRadius !== undefined)
      this.setSubtitleBgRadius(patch.backgroundRadius);
    return this.getSubtitlePreferences();
  }

  resetSubtitlePreferencesToMpvDefault(): SubtitlePreferences {
    return this.setSubtitlePreferences(MPV_DEFAULT_SUBTITLE_PREFS);
  }

  getListViewType(): number {
    return parseInt(
      mainStorage.getString(SettingsKeys.LIST_VIEW_TYPE) || '1',
      10,
    );
  }

  setListViewType(type: number): void {
    mainStorage.setString(SettingsKeys.LIST_VIEW_TYPE, type.toString());
  }

  // Telemetry / Privacy
  isTelemetryOptIn(): boolean {
    return mainStorage.getBool(SettingsKeys.TELEMETRY_OPT_IN, true);
  }

  setTelemetryOptIn(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.TELEMETRY_OPT_IN, enabled);
  }

  getTmdbApiKey(): string {
    return mainStorage.getString(SettingsKeys.TMDB_API_KEY)?.trim() || '';
  }

  setTmdbApiKey(apiKey: string): void {
    const normalizedKey = apiKey.trim();
    if (normalizedKey) {
      mainStorage.setString(SettingsKeys.TMDB_API_KEY, normalizedKey);
    } else {
      mainStorage.delete(SettingsKeys.TMDB_API_KEY);
    }
    mainStorage.setNumber(
      SettingsKeys.TMDB_API_KEY_REVISION,
      this.getTmdbApiKeyRevision() + 1,
    );
  }

  getTmdbApiKeyRevision(): number {
    return mainStorage.getNumber(SettingsKeys.TMDB_API_KEY_REVISION) || 0;
  }

  getDiscoveryMode(): DiscoveryMode {
    const raw = mainStorage.getString(SettingsKeys.DISCOVERY_MODE);
    return raw === 'tmdb' || raw === 'aiometadata' || raw === 'off' || raw === 'auto'
      ? raw
      : 'auto';
  }

  setDiscoveryMode(mode: DiscoveryMode): void {
    mainStorage.setString(SettingsKeys.DISCOVERY_MODE, mode);
  }

  getAioMetadataManifestUrl(): string {
    return mainStorage.getString(SettingsKeys.AIOMETADATA_MANIFEST_URL)?.trim() || '';
  }

  setAioMetadataManifestUrl(url: string): void {
    const normalized = url.trim();
    if (normalized) {
      mainStorage.setString(SettingsKeys.AIOMETADATA_MANIFEST_URL, normalized);
    } else {
      mainStorage.delete(SettingsKeys.AIOMETADATA_MANIFEST_URL);
    }
  }

  getDiscoveryPriorityProviders(): string[] {
    return mainStorage.getArray<string>(SettingsKeys.DISCOVERY_PRIORITY_PROVIDERS) || [];
  }

  setDiscoveryPriorityProviders(providerKeys: string[]): void {
    mainStorage.setArray(SettingsKeys.DISCOVERY_PRIORITY_PROVIDERS, providerKeys);
  }

  // Generic get/set methods for settings not covered by specific methods
  getBool(key: string, defaultValue = false): boolean {
    return mainStorage.getBool(key, defaultValue);
  }

  setBool(key: string, value: boolean): void {
    mainStorage.setBool(key, value);
  }
  // DNS over HTTPS
  isDohEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.DOH_ENABLED, true);
  }

  setDohEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.DOH_ENABLED, enabled);
  }

  getDohProvider(): string {
    return mainStorage.getString(SettingsKeys.DOH_PROVIDER) || 'cloudflare';
  }

  setDohProvider(provider: string): void {
    mainStorage.setString(SettingsKeys.DOH_PROVIDER, provider);
  }

  getDohCustomUrl(): string {
    return mainStorage.getString(SettingsKeys.DOH_CUSTOM_URL) || '';
  }

  setDohCustomUrl(url: string): void {
    mainStorage.setString(SettingsKeys.DOH_CUSTOM_URL, url);
  }

  // Cloudflare WARP
  isWarpEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.WARP_ENABLED, false);
  }

  setWarpEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.WARP_ENABLED, enabled);
  }

  // ByeDPI Anti-DPI
  isByeDpiEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.BYEDPI_ENABLED, true);
  }

  setByeDpiEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.BYEDPI_ENABLED, enabled);
  }

  getByeDpiCmdArgs(): string {
    return mainStorage.getString(SettingsKeys.BYEDPI_CMD_ARGS) || '';
  }

  setByeDpiCmdArgs(args: string): void {
    mainStorage.setString(SettingsKeys.BYEDPI_CMD_ARGS, args);
  }

  // Webview
  isSkipInAppWebview(): boolean {
    return mainStorage.getBool(SettingsKeys.SKIP_IN_APP_WEBVIEW, false);
  }

  setSkipInAppWebview(skip: boolean): void {
    mainStorage.setBool(SettingsKeys.SKIP_IN_APP_WEBVIEW, skip);
  }

  // MPV Player Customization & Gestures
  getMpvAspectMode(): MpvAspectMode {
    const raw = mainStorage.getString(SettingsKeys.MPV_ASPECT_MODE);
    return isMpvAspectMode(raw) ? raw : DEFAULT_MPV_ASPECT_MODE;
  }

  setMpvAspectMode(mode: MpvAspectMode): void {
    mainStorage.setString(
      SettingsKeys.MPV_ASPECT_MODE,
      isMpvAspectMode(mode) ? mode : DEFAULT_MPV_ASPECT_MODE,
    );
  }

  getMpvHudTimeoutSec(): number {
    const val = mainStorage.getNumber(SettingsKeys.MPV_HUD_TIMEOUT_SEC);
    return val !== undefined && MPV_HUD_TIMEOUT_OPTIONS.includes(val as 3 | 4 | 6)
      ? val
      : 4;
  }

  setMpvHudTimeoutSec(sec: number): void {
    const next = MPV_HUD_TIMEOUT_OPTIONS.includes(sec as 3 | 4 | 6) ? sec : 4;
    mainStorage.setNumber(SettingsKeys.MPV_HUD_TIMEOUT_SEC, next);
  }

  getMpvSkipIntroSeconds(): number {
    const val = mainStorage.getNumber(SettingsKeys.MPV_SKIP_INTRO_SECONDS);
    return val !== undefined && MPV_SKIP_INTRO_OPTIONS.includes(val as 45 | 60 | 85)
      ? val
      : 85;
  }

  setMpvSkipIntroSeconds(sec: number): void {
    const next = MPV_SKIP_INTRO_OPTIONS.includes(sec as 45 | 60 | 85) ? sec : 85;
    mainStorage.setNumber(SettingsKeys.MPV_SKIP_INTRO_SECONDS, next);
  }

  getMpvHoldSpeedRate(): number {
    const rawStr = mainStorage.getString(SettingsKeys.MPV_HOLD_SPEED_RATE);
    const parsed = rawStr !== undefined ? Number(rawStr) : mainStorage.getNumber(SettingsKeys.MPV_HOLD_SPEED_RATE);
    return parsed !== undefined &&
      MPV_HOLD_SPEED_OPTIONS.includes(parsed as 1.5 | 2.0 | 2.5 | 3.0)
      ? parsed
      : 2.0;
  }

  setMpvHoldSpeedRate(rate: number): void {
    const next = MPV_HOLD_SPEED_OPTIONS.includes(rate as 1.5 | 2.0 | 2.5 | 3.0)
      ? rate
      : 2.0;
    // Store as string so fractional rates (1.5x, 2.5x) are never truncated by MMKV setInt.
    mainStorage.setString(SettingsKeys.MPV_HOLD_SPEED_RATE, String(next));
  }

  getMpvHudTheme(): MpvHudTheme {
    const raw = mainStorage.getString(SettingsKeys.MPV_HUD_THEME);
    return isMpvHudTheme(raw) ? raw : 'dark';
  }

  setMpvHudTheme(theme: MpvHudTheme): void {
    mainStorage.setString(
      SettingsKeys.MPV_HUD_THEME,
      isMpvHudTheme(theme) ? theme : 'dark',
    );
  }

  isMpvClockBatteryEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_SHOW_CLOCK_BATTERY, true);
  }

  setMpvClockBatteryEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_SHOW_CLOCK_BATTERY, enabled);
  }

  isMpvPinchToZoomEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_PINCH_TO_ZOOM, true);
  }

  setMpvPinchToZoomEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_PINCH_TO_ZOOM, enabled);
  }

  isMpvBrightnessGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_GESTURE_BRIGHTNESS, true);
  }

  setMpvBrightnessGestureEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_GESTURE_BRIGHTNESS, enabled);
  }

  isMpvVolumeGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_GESTURE_VOLUME, true);
  }

  setMpvVolumeGestureEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_GESTURE_VOLUME, enabled);
  }

  isMpvSeekGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_GESTURE_SEEK, true);
  }

  setMpvSeekGestureEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_GESTURE_SEEK, enabled);
  }

  isMpvHoldSpeedGestureEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_GESTURE_HOLD_SPEED, true);
  }

  setMpvHoldSpeedGestureEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_GESTURE_HOLD_SPEED, enabled);
  }

  isMpvShowStatsEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_SHOW_STATS, false);
  }

  setMpvShowStatsEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_SHOW_STATS, enabled);
  }

  isMpvAutoSkipIntroEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_AUTO_SKIP_INTRO, false);
  }

  setMpvAutoSkipIntroEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_AUTO_SKIP_INTRO, enabled);
  }

  isMpvAutoSkipRecapEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_AUTO_SKIP_RECAP, false);
  }

  setMpvAutoSkipRecapEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_AUTO_SKIP_RECAP, enabled);
  }

  isMpvAutoSkipEndingEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_AUTO_SKIP_ENDING, false);
  }

  setMpvAutoSkipEndingEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_AUTO_SKIP_ENDING, enabled);
  }

  isMpvShowSmartSkipPillEnabled(): boolean {
    return mainStorage.getBool(SettingsKeys.MPV_SHOW_SMART_SKIP_PILL, true);
  }

  setMpvShowSmartSkipPillEnabled(enabled: boolean): void {
    mainStorage.setBool(SettingsKeys.MPV_SHOW_SMART_SKIP_PILL, enabled);
  }
}

// Export a singleton instance
export const settingsStorage = new SettingsStorage();
