import{createRequire}from'node:module';
import{test}from'node:test';
import assert from'node:assert/strict';
const require=createRequire(import.meta.url);
const{lockDarkTheme}=require('../theme.cjs');

test('desktop keeps Yandex routes on one dark color scheme',()=>{
 const nativeTheme={themeSource:'system',get shouldUseDarkColors(){return this.themeSource==='dark';}};
 lockDarkTheme(nativeTheme);
 assert.equal(nativeTheme.themeSource,'dark');
 assert.equal(nativeTheme.shouldUseDarkColors,true);
});
