// Green start screen instead of the template's white picture.
const { withAndroidColors, withAndroidStyles, AndroidConfig } = require('expo/config-plugins');

module.exports = (config) => {
  config = withAndroidColors(config, (c) => {
    c.modResults = AndroidConfig.Colors.assignColorValue(c.modResults, { name: 'splashscreen_background', value: '#0F2E2B' });
    return c;
  });
  return withAndroidStyles(config, (c) => {
    for (const style of c.modResults.resources.style) {
      if (style.$.name !== 'Theme.App.SplashScreen') continue;
      for (const item of style.item || []) if (item.$.name === 'android:windowBackground') item._ = '@color/splashscreen_background';
    }
    return c;
  });
};
