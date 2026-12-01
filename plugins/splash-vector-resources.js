const fs = require('fs');
const path = require('path');

const ANDROID = 'http://schemas.android.com/apk/res/android';
const XML = '<?xml version="1.0" encoding="utf-8"?>\n';
const DRAW_DURATION_MS = 900;

// Clean geometric vector paths for "AltStream" centered around x=144, y=204..219.
// "Alt" renders in Deep Slate (#0F172A); "Stream" renders in Sky Blue (#0EA5E9) / Emerald (#10B981).
const WORDMARK_ALT_PATH =
  'M 94 218 L 99.5 204 L 105 218 M 96 213.5 L 103 213.5 ' +
  'M 109 204 L 109 218 ' +
  'M 114.5 205.5 L 114.5 216 Q 114.5 218 117 218 M 112 209 L 117.5 209';

const WORDMARK_STREAM_PATH =
  'M 129 206.5 A 3.4 2.8 0 1 0 124.5 211 A 3.4 3.0 0 1 1 121.5 216.2 ' +
  'M 134 205.5 L 134 216 Q 134 218 136.5 218 M 131.5 209 L 137 209 ' +
  'M 141 209 L 141 218 M 141 211.5 A 3 3 0 0 1 145.5 209.5 ' +
  'M 149 213.5 L 155.5 213.5 A 3.5 3.8 0 1 0 154.5 217 ' +
  'M 166 209.5 L 166 218 M 166 213.5 A 3.3 3.5 0 1 1 165.9 213.4 ' +
  'M 171 209 L 171 218 M 171 211.5 A 2.8 2.8 0 0 1 176.5 211.5 L 176.5 218 ' +
  'M 176.5 211.5 A 2.8 2.8 0 0 1 182 211.5 L 182 218';

function createSplashVectorResources(svg, variants) {
  if (typeof svg !== 'string' || !svg.includes('altstreamBg')) {
    throw new Error('Unexpected AltStream splash SVG source; verify assets/bootsplash/altstream_splash.svg.');
  }

  const files = {};

  // Soft sky-mint-peach light gradient canvas for pre-Android 12 and windowBackground.
  files['drawable/altstream_splash_canvas.xml'] = `${XML}<shape xmlns:android="${ANDROID}" android:shape="rectangle">
  <gradient
      android:angle="315"
      android:startColor="#F0F9FF"
      android:centerColor="#ECFDF5"
      android:endColor="#FFF7ED" />
</shape>\n`;

  files['drawable/vega_bootsplash_background.xml'] = `${XML}<layer-list xmlns:android="${ANDROID}">
  <item android:drawable="@drawable/altstream_splash_canvas" />
  <item android:drawable="?attr/bootSplashLogo" android:gravity="center" />
</layer-list>\n`;

  const vector = (accentColor, animated) => `${XML}<vector xmlns:android="${ANDROID}"
    android:width="288dp" android:height="288dp"
    android:viewportWidth="288" android:viewportHeight="288">
  <path android:name="badge"
      android:pathData="M 116 68 H 172 A 32 32 0 0 1 204 100 V 156 A 32 32 0 0 1 172 188 H 116 A 32 32 0 0 1 84 156 V 100 A 32 32 0 0 1 116 68 Z"
      android:fillColor="#FFFFFF"
      android:strokeColor="#E0F2FE"
      android:strokeWidth="2" />
  <path android:name="ring"
      android:pathData="M 117 98 A 42 42 0 0 1 171 98"
      android:fillColor="#00000000"
      android:strokeColor="#F43F5E"
      android:strokeWidth="7.5"
      android:strokeLineCap="round"
      android:strokeAlpha="${animated ? 0.45 : 1}" />
  <path android:name="wave_bottom"
      android:pathData="M 171 158 A 42 42 0 0 1 117 158"
      android:fillColor="#00000000"
      android:strokeColor="#0EA5E9"
      android:strokeWidth="7.5"
      android:strokeLineCap="round"
      android:strokeAlpha="${animated ? 0.45 : 1}" />
  <path android:name="wave_right"
      android:pathData="M 164 108 A 30 30 0 0 1 164 148"
      android:fillColor="#00000000"
      android:strokeColor="#F59E0B"
      android:strokeWidth="7.5"
      android:strokeLineCap="round" />
  <path android:name="wave_left"
      android:pathData="M 124 148 A 30 30 0 0 1 124 108"
      android:fillColor="#00000000"
      android:strokeColor="#10B981"
      android:strokeWidth="7.5"
      android:strokeLineCap="round" />
  ${animated ? `<path android:name="ring_draw"
      android:pathData="M 117 98 A 42 42 0 0 1 171 98 M 171 158 A 42 42 0 0 1 117 158"
      android:fillColor="#00000000"
      android:strokeColor="#0EA5E9"
      android:strokeWidth="7.5"
      android:strokeLineCap="round"
      android:trimPathEnd="0" />` : ''}
  <path android:name="play"
      android:pathData="M 136 111 L 163 128 L 136 145 Z"
      android:fillColor="${accentColor}"
      android:strokeColor="${accentColor}"
      android:strokeWidth="5"
      android:strokeLineJoin="round" />
  <path android:name="wordmark_alt"
      android:pathData="${WORDMARK_ALT_PATH}"
      android:fillColor="#00000000"
      android:strokeColor="#0F172A"
      android:strokeWidth="2.4"
      android:strokeLineCap="round"
      android:strokeLineJoin="round" />
  <path android:name="wordmark_stream"
      android:pathData="${WORDMARK_STREAM_PATH}"
      android:fillColor="#00000000"
      android:strokeColor="#0EA5E9"
      android:strokeWidth="2.4"
      android:strokeLineCap="round"
      android:strokeLineJoin="round" />
</vector>\n`;

  for (const variant of variants) {
    const id = variant.id.toLowerCase();
    const playColor = variant.splashColor || '#0EA5E9';
    files[`drawable/bootsplash_logo_${id}.xml`] = vector(playColor, false);
    files[`drawable/bootsplash_motion_${id}.xml`] = vector(playColor, true);
    files[`drawable/bootsplash_animated_${id}.xml`] = `${XML}<animated-vector xmlns:android="${ANDROID}"
    android:drawable="@drawable/bootsplash_motion_${id}">
  ${['ring_draw', 'ring'].map(name => `<target android:name="${name}" android:animation="@animator/bootsplash_${name}" />`).join('\n  ')}
</animated-vector>\n`;
  }

  for (const [name, property, from, to, delay, duration, interpolator] of [
    ['ring_draw', 'trimPathEnd', 0, 1, 0, DRAW_DURATION_MS, 'fast_out_slow_in'],
    ['ring', 'strokeAlpha', 0.45, 1, 550, 350, 'decelerate_cubic'],
  ]) {
    files[`animator/bootsplash_${name}.xml`] = `${XML}<objectAnimator xmlns:android="${ANDROID}"
    android:propertyName="${property}" android:valueFrom="${from}" android:valueTo="${to}"
    android:valueType="floatType" android:startOffset="${delay}" android:duration="${duration}"
    android:interpolator="@android:interpolator/${interpolator}" />\n`;
  }

  files['values-v31/vega_splash.xml'] = `${XML}<resources>
${variants.map(variant => `  <style name="BootTheme.${variant.id}" parent="BootTheme.Base">
    <item name="bootSplashLogo">@drawable/bootsplash_logo_${variant.id.toLowerCase()}</item>
    <item name="android:windowSplashScreenBackground">#F0F9FF</item>
    <item name="android:windowSplashScreenAnimatedIcon">@drawable/bootsplash_motion_${variant.id.toLowerCase()}</item>
    <item name="android:windowLightStatusBar">true</item>
  </style>`).join('\n')}
</resources>\n`;

  return files;
}

function writeSplashVectorResources(projectRoot, resRoot, variants) {
  const svg = fs.readFileSync(path.join(projectRoot, 'assets/bootsplash/altstream_splash.svg'), 'utf8');
  const files = createSplashVectorResources(svg, variants);
  for (const [relative, contents] of Object.entries(files)) {
    const target = path.join(resRoot, relative);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.writeFileSync(target, contents);
  }
  // Remove old color PNGs on incremental prebuilds so Android picks the vector splash.
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    for (const variant of [...variants, {id: 'Lavender'}]) {
      const old = path.join(resRoot, `drawable-${density}`, `bootsplash_logo_${variant.id.toLowerCase()}.png`);
      if (fs.existsSync(old)) fs.unlinkSync(old);
    }
  }
  const animatorDir = path.join(resRoot, 'animator');
  if (fs.existsSync(animatorDir)) {
    for (const name of fs.readdirSync(animatorDir)) {
      if (!/^bootsplash_.*\.xml$/.test(name)) continue;
      if (files[`animator/${name}`] !== undefined) continue;
      fs.unlinkSync(path.join(animatorDir, name));
    }
  }
}

module.exports = {createSplashVectorResources, writeSplashVectorResources};
