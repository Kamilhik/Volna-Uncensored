import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const previous = JSON.parse(await readFile('releases/stable.json', 'utf8'));
const { base, sha256, bytes } = JSON.parse(await readFile('dist/android/build-info.json', 'utf8'));
const name = `Volna-Uncensored-${base.versionCode}.apk`;
const apk = await readFile(`dist/android/${name}`);
const contents = unzipSync(apk, { filter: entry => entry.name === 'assets/volna-version.txt' });
if (Buffer.from(contents['assets/volna-version.txt']).toString('utf8').trim() !== version
    || apk.length !== bytes || createHash('sha256').update(apk).digest('hex') !== sha256) {
    throw new Error('APK does not match the release version or build report');
}
const url = `https://github.com/Kamilhik/Volna-Uncensored/releases/tag/v${version}`;
const feed = {
    ...previous, version, url,
    android: {
        versionCode: base.versionCode, bytes, sha256,
        url: url.replace('/tag/', '/download/') + '/' + name
    }
};
await mkdir('dist/release', { recursive: true });
await writeFile('dist/release/stable.json', JSON.stringify(feed, null, 2) + '\n');
console.log('Update feed prepared at dist/release/stable.json');
