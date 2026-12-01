const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createSplashVectorResources, writeSplashVectorResources} = require('../../plugins/splash-vector-resources');
const projectRoot = path.resolve(__dirname, '../..');
const variants = [
  {id: 'White', color: '#FF0EA5E9', splashColor: '#0EA5E9'},
  {id: 'Tomato', color: '#FFF43F5E', splashColor: '#F43F5E'},
  {id: 'Gray', color: '#FF10B981', splashColor: '#10B981'},
  {id: 'Blue', color: '#FF0EA5E9', splashColor: '#0284C7'},
];

test('every color has a completed fallback and an independently animated AltStream launch icon', () => {
  const svg = fs.readFileSync(path.join(projectRoot, 'assets/bootsplash/altstream_splash.svg'), 'utf8');
  const files = createSplashVectorResources(svg, variants);
  const canvas = files['drawable/altstream_splash_canvas.xml'];
  assert.match(canvas, /#F0F9FF/);
  assert.match(canvas, /#ECFDF5/);
  assert.match(canvas, /#FFF7ED/);
  const dialogBackground = files['drawable/vega_bootsplash_background.xml'];
  assert.match(dialogBackground, /android:drawable="@drawable\/altstream_splash_canvas"/);
  assert.match(dialogBackground, /android:drawable="\?attr\/bootSplashLogo" android:gravity="center"/);
  assert.doesNotMatch(dialogBackground, /<bitmap\b/);
  assert.equal(files['animator/bootsplash_play.xml'], undefined);
  assert.match(files['animator/bootsplash_ring_draw.xml'], /android:propertyName="trimPathEnd"/);
  assert.match(files['animator/bootsplash_ring.xml'], /android:propertyName="strokeAlpha"/);
  for (const {id, splashColor} of variants) {
    const suffix = id.toLowerCase();
    const still = files[`drawable/bootsplash_logo_${suffix}.xml`];
    const motion = files[`drawable/bootsplash_motion_${suffix}.xml`];
    const animated = files[`drawable/bootsplash_animated_${suffix}.xml`];
    assert.ok(still.includes(`android:fillColor="${splashColor}"`));
    assert.ok(still.includes('android:strokeColor="#F43F5E"'));
    assert.ok(still.includes('android:strokeColor="#10B981"'));
    assert.ok(still.includes('android:strokeColor="#F59E0B"'));
    assert.ok(still.includes('android:strokeColor="#0EA5E9"'));
    assert.doesNotMatch(still, /#000000\b/);
    assert.match(motion, /android:name="ring_draw"[\s\S]*?android:trimPathEnd="0"/);
    assert.match(motion, /android:name="ring"[\s\S]*?android:strokeAlpha="0.45"/);
    assert.match(animated, /android:name="ring_draw"/);
    assert.match(animated, /android:name="ring"/);
    assert.ok(
      files['values-v31/vega_splash.xml'].includes(
        `<item name="bootSplashLogo">@drawable/bootsplash_logo_${suffix}</item>`,
      ),
    );
    assert.ok(
      files['values-v31/vega_splash.xml'].includes(
        `<item name="android:windowSplashScreenAnimatedIcon">@drawable/bootsplash_motion_${suffix}</item>`,
      ),
    );
    assert.ok(files['values-v31/vega_splash.xml'].includes('<item name="android:windowSplashScreenBackground">#F0F9FF</item>'));
    assert.ok(!files['values-v31/vega_splash.xml'].includes(`@drawable/bootsplash_animated_${suffix}`));
  }
  assert.ok(!files['values-v31/vega_splash.xml'].includes('windowSplashScreenAnimationDuration'));
  assert.throws(() => createSplashVectorResources('<svg/>', variants), /Unexpected/);
});

test('incremental generation removes stale color bitmaps and leaves other artwork intact', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'altstream-splash-'));
  try {
    const bucket = path.join(root, 'drawable-mdpi');
    fs.mkdirSync(bucket);
    fs.writeFileSync(path.join(bucket, 'bootsplash_logo_white.png'), 'old');
    fs.writeFileSync(path.join(bucket, 'bootsplash_logo_lavender.png'), 'old-lavender');
    fs.writeFileSync(path.join(bucket, 'bootsplash_logo.png'), 'original');
    const animatorDir = path.join(root, 'animator');
    fs.mkdirSync(animatorDir);
    fs.writeFileSync(path.join(animatorDir, 'bootsplash_play.xml'), 'stale');
    fs.writeFileSync(path.join(animatorDir, 'other_animation.xml'), 'keep');
    writeSplashVectorResources(projectRoot, root, variants);
    const first = fs.readFileSync(path.join(root, 'drawable/bootsplash_logo_white.xml'), 'utf8');
    writeSplashVectorResources(projectRoot, root, variants);
    assert.equal(fs.existsSync(path.join(bucket, 'bootsplash_logo_white.png')), false);
    assert.equal(fs.existsSync(path.join(bucket, 'bootsplash_logo_lavender.png')), false);
    assert.equal(fs.readFileSync(path.join(bucket, 'bootsplash_logo.png'), 'utf8'), 'original');
    assert.equal(fs.readFileSync(path.join(root, 'drawable/bootsplash_logo_white.xml'), 'utf8'), first);
    assert.equal(fs.existsSync(path.join(animatorDir, 'bootsplash_play.xml')), false);
    assert.equal(fs.readFileSync(path.join(animatorDir, 'other_animation.xml'), 'utf8'), 'keep');
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
