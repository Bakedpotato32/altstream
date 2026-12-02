const {withMainActivity} = require('expo/config-plugins');

const DISPATCH_MARKER = 'RemoteKeyDispatcher.handleDispatchKeyEvent';

const dispatchSnippet = `  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    if (RemoteKeyDispatcher.handleDispatchKeyEvent(event)) {
      return true
    }
    return super.dispatchKeyEvent(event)
  }
`;

module.exports = function withRemoteKeyBridge(config) {
  return withMainActivity(config, cfg => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('AltStream remote key bridge requires a Kotlin MainActivity');
    }

    let contents = cfg.modResults.contents;
    if (contents.includes(DISPATCH_MARKER)) {
      return cfg;
    }

    if (/override\s+fun\s+dispatchKeyEvent\s*\(/.test(contents)) {
      contents = contents.replace(
        /(override\s+fun\s+dispatchKeyEvent\s*\(\s*(\w+)\s*:[^)]*\)\s*:\s*Boolean\s*\{)/,
        (_, header, paramName) =>
          `${header}\n    if (RemoteKeyDispatcher.handleDispatchKeyEvent(${paramName})) {\n      return true\n    }`,
      );
    } else {
      const lastBrace = contents.lastIndexOf('}');
      if (lastBrace < 0) {
        throw new Error('MainActivity class closing brace missing');
      }
      contents =
        contents.slice(0, lastBrace) +
        `\n${dispatchSnippet}` +
        contents.slice(lastBrace);
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
};
