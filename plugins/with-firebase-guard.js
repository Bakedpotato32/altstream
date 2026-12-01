const {
  withAppBuildGradle,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const GOOGLE_SERVICES_PLUGIN = /apply plugin:\s*['"]com\.google\.gms\.google-services['"]\s*\r?\n?/g;
const CRASHLYTICS_PLUGIN = /apply plugin:\s*['"]com\.google\.firebase\.crashlytics['"]\s*\r?\n?/g;
const GOOGLE_SERVICES_CLASSPATH = /.*com\.google\.gms:google-services.*\r?\n?/g;
const CRASHLYTICS_CLASSPATH = /.*com\.google\.firebase:firebase-crashlytics-gradle.*\r?\n?/g;

/**
 * Ensures Android Gradle does not apply Firebase or Crashlytics plugins when
 * no matching google-services.json exists for the active applicationId.
 */
module.exports = function withFirebaseGuard(config) {
  if (config.extra?.hasFirebase) {
    return config;
  }

  config = withProjectBuildGradle(config, cfg => {
    cfg.modResults.contents = cfg.modResults.contents
      .replace(GOOGLE_SERVICES_CLASSPATH, '')
      .replace(CRASHLYTICS_CLASSPATH, '');
    return cfg;
  });

  config = withAppBuildGradle(config, cfg => {
    cfg.modResults.contents = cfg.modResults.contents
      .replace(GOOGLE_SERVICES_PLUGIN, '')
      .replace(CRASHLYTICS_PLUGIN, '');
    return cfg;
  });

  return config;
};
