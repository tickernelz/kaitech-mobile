/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  extraSources: [
    { type: 'dir', filePath: 'modules/kaitech-call', reasons: ['kaitechCallModule'] },
    { type: 'dir', filePath: 'modules/kaitech-media', reasons: ['kaitechMediaModule'] },
    { type: 'dir', filePath: 'modules/kaitech-voice', reasons: ['kaitechVoiceModule'] },
    { type: 'dir', filePath: 'modules/kaitech-video-effects', reasons: ['kaitechVideoEffectsModule'] },
    { type: 'dir', filePath: 'plugins', reasons: ['localConfigPlugins'] },
  ],
};
