'use strict';

const hosts = new Set([
 'avatars.yandex.net',
 'avatars.mds.yandex.net',
 'avatars-fast.yandex.net',
 'music-avatars.music.yandex.net',
 'raw.githubusercontent.com',
]);

function coverUrl(value) {
 if (typeof value !== 'string') return undefined;
 let source = value.trim().replace(/^https:\/\/(?=https:\/\/)/i, '');
 if (source.startsWith('//')) source = 'https:' + source;
 else if (!/^[a-z][a-z0-9+.-]*:/i.test(source)) source = 'https://' + source;
 try {
  const url = new URL(source.replaceAll('%%', '300x300'));
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.has(url.hostname)) return undefined;
  url.hash = '';
  return url.href.length <= 300 ? url.href : undefined;
 } catch {
  return undefined;
 }
}

function pickArtwork(artwork, entityCover) {
 const supplied = coverUrl(entityCover);
 if (supplied) return supplied;
 let best;
 let largest = -1;
 for (const {src, sizes} of artwork ?? []) {
  const url = coverUrl(src);
  if (!url) continue;
  const match = /^(\d+)x(\d+)$/.exec(sizes);
  const area = match ? Number(match[1]) * Number(match[2]) : 0;
  if (area > largest) {
   largest = area;
   best = url;
  }
 }
 return best;
}

function trackCover(entity) {
 return coverUrl(entity?.coverUri)
  ?? coverUrl(entity?.imageUrl)
  ?? coverUrl(entity?.albums?.[0]?.coverUri);
}

module.exports = {coverUrl, pickArtwork, trackCover};
