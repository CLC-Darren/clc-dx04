importScripts('./offline-navigation.v1.js');

installOfflineNavigation({
  title: 'CLC DX04',
  version: '3',
  // Event pages and share links use their own navigation, including on mobile.
  exclude: ['lf', 'sr', 'ya', 'events', 'site', 'count', 'deco-photo', 'xmas-count', 'xmas-photo']
});
