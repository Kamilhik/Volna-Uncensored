'use strict';
const {app,session,shell}=require('electron');
const VERSION='0.1.0';
const FEED='https://raw.githubusercontent.com/Kamilhik/Volna-Uncensored/main/releases/stable.json';
class Updater{
  constructor(){this.latestAvailableVersion=null;this.updateStatus='idle';this.listeners=[];}
  async check(){try{const response=await fetch(FEED,{signal:AbortSignal.timeout(10000)});if(!response.ok)return;const release=await response.json();if(release.product!=='Volna Uncensored'||!Array.isArray(release.compatibleBaseVersions)||!release.compatibleBaseVersions.includes(app.getVersion())||!/^https:\/\/github\.com\/Kamilhik\/Volna-Uncensored\/releases\//.test(release.url))return;if(release.version!==VERSION){this.latestAvailableVersion=release.version;this.release=release;for(const listener of this.listeners)listener(release.version);}}catch{}}
  start(){this.stop();void this.check();this.timer=setInterval(()=>void this.check(),3600000);this.timer.unref();}
  stop(){if(this.timer)clearInterval(this.timer);this.timer=null;}
  onUpdate(listener){this.listeners.push(listener);}
  getProbabilityBucket(){return'volna';}
  get netSession(){return session.defaultSession;}
  quitForModUpdate(){app.quit();}
  install(){if(this.release)void shell.openExternal(this.release.url);}
}
let updater;module.exports={Updater,getUpdater:()=>updater||(updater=new Updater())};
