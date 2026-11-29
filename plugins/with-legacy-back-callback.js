const { withMainActivity } = require('expo/config-plugins');

const marker = 'legacyBackCallback';

const field = `  private val legacyBackCallback = object : OnBackPressedCallback(Build.VERSION.SDK_INT in Build.VERSION_CODES.TIRAMISU until Build.VERSION_CODES.BAKLAVA) {
    override fun handleOnBackPressed() {
      isEnabled = false
      onBackPressed()
      isEnabled = true
    }
  }
`;

const defaultBack = `  override fun invokeDefaultOnBackPressed() {
    val legacy = legacyBackCallback.isEnabled
    legacyBackCallback.isEnabled = false
    try {
      invokeSystemBack()
    } finally {
      legacyBackCallback.isEnabled = legacy
    }
  }

  private fun invokeSystemBack() {`;

function replaceOnce(source, pattern, replacement, what) {
  if (!pattern.test(source)) throw new Error(`with-legacy-back-callback: MainActivity has no ${what}`);
  return source.replace(pattern, replacement);
}

function withLegacyBackCallback(contents) {
  if (contents.includes(marker)) return contents;
  let next = replaceOnce(contents, /^(import android\.os\.Bundle)$/m, '$1\nimport androidx.activity.OnBackPressedCallback', 'android.os.Bundle import');
  next = replaceOnce(next, /^(class MainActivity : ReactActivity\(\) \{)$/m, `$1\n${field}`, 'MainActivity class header');
  next = replaceOnce(next, /^(\s*super\.onCreate\([^)]*\))$/m, '$1\n    onBackPressedDispatcher.addCallback(this, legacyBackCallback)', 'super.onCreate call');
  next = replaceOnce(next, /^ {2}override fun invokeDefaultOnBackPressed\(\) \{$/m, defaultBack, 'invokeDefaultOnBackPressed override');
  return next;
}

module.exports = function withLegacyBackCallbackPlugin(config) {
  return withMainActivity(config, (current) => {
    if (current.modResults.language !== 'kt') throw new Error('with-legacy-back-callback: MainActivity is not Kotlin');
    current.modResults.contents = withLegacyBackCallback(current.modResults.contents);
    return current;
  });
};

module.exports.withLegacyBackCallback = withLegacyBackCallback;
