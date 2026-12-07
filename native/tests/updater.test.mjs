import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../updater.cjs',import.meta.url),'utf8');
const release=version=>({
  version,
  compatibleBaseVersions:['5.130.1'],
  url:`https://github.com/Kamilhik/Volna-Uncensored/releases/tag/v${version}`,
});

test('only newer Windows releases are announced, even when the Android version differs',async()=>{
  const module={exports:{}};
  const opened=[];
  const notices=[];
  let feed={product:'Volna Uncensored',...release('0.2.3')};
  runInNewContext(source,{
    module,
    AbortSignal,
    fetch:async()=>({ok:true,json:async()=>feed}),
    require:name=>{
      if(name==='electron')return{app:{getVersion:()=>'5.130.1'},shell:{openExternal:url=>opened.push(url)}};
      assert.equal(name,'../package.json');
      return{version:'5.130.1',volna:{version:'0.2.4'}};
    },
  });
  const updater=new module.exports.Updater();
  updater.onUpdate(version=>notices.push(version));

  await updater.check();
  feed={product:'Volna Uncensored',...release('0.2.99'),windows:release('0.2.4')};
  await updater.check();
  assert.equal(updater.latestAvailableVersion,null);
  assert.deepEqual(notices,[]);

  feed.windows=release('0.2.10');
  await updater.check();
  await updater.check();
  assert.deepEqual(notices,['0.2.10']);
  updater.install();
  assert.deepEqual(opened,[release('0.2.10').url]);

  feed.windows={...release('0.2.11'),url:release('0.2.3').url};
  await updater.check();
  assert.equal(updater.latestAvailableVersion,null);
  updater.install();
  assert.deepEqual(opened,[release('0.2.10').url]);
});
