// Public cache namespace remains 5-integration; program assets follow release version.
importScripts('./shared/offline/public-reading.v1.js', './shared/offline/offline-navigation.v2.js');

installOfflineNavigation({
  title: 'CLC DX04',
  version: '7-mounted-guides',
  mountedReading: [{"path":"ya/","label":"離線閱讀｜YA Portal"},{"path":"sr/","label":"離線閱讀｜SR Portal"},{"path":"hymn/","label":"離線閱讀｜Hymn System"}],
  publicReading: [{path:'offline/',kind:'page',label:'離線閱讀說明'}],
  // Event pages and share links use their own navigation, including on mobile.
  exclude: ['lf', 'sr', 'ya', 'hymn', 'events', 'site', 'count', 'deco-photo', 'xmas-count', 'xmas-photo']
});
