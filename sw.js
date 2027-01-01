// Public cache namespace remains 5-integration; program assets follow release version.
importScripts('./shared/offline/public-reading.v1.js', './shared/offline/offline-navigation.v2.js?v=site-home-20261213');

installOfflineNavigation({
  title: 'CLC DX04',
  version: '11-desk-sync-v1',
  family: true,
  assets: [
    'shared/auth/vault.v1.js?v=20261209-entryfix1',
    'js/vendor/firebase-app-compat.10.8.0.js',
    'js/vendor/firebase-auth-compat.10.8.0.js',
    'js/vendor/firebase-firestore-compat.10.8.0.js',
    'js/offline-config.js?v=1',
    'js/desk-merge.js?v=1',
    'js/desk-sync.js?v=1'
  ],
  mountedReading: [{"path":"ya/","label":"離線閱讀｜YA Portal"},{"path":"sr/","label":"離線閱讀｜SR Portal"},{"path":"hymn/","label":"離線閱讀｜Hymn System"}],
  publicReading: [{path:'offline/',kind:'page',label:'離線閱讀說明'}],
  // Event pages and share links use their own navigation, including on mobile.
  exclude: ['lf', 'sr', 'ya', 'hymn', 'events', 'site', 'count', 'deco-photo', 'xmas-count', 'xmas-photo']
});
