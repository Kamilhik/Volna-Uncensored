'use strict';

function lockDarkTheme(nativeTheme){
 if(!nativeTheme)throw new TypeError('Electron nativeTheme is required');
 nativeTheme.themeSource='dark';
 if(nativeTheme.shouldUseDarkColors!==true)throw new Error('Electron did not enable the dark color scheme');
}

module.exports={lockDarkTheme};
