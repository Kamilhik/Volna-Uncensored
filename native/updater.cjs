'use strict';
const {app,session,shell}=require('electron');
const {volna,version}=require('../package.json');
const VERSION=volna?.version??version;
const FEED='https://raw.githubusercontent.com/Kamilhik/Volna-Uncensored/main/releases/stable.json';
const RELEASE_PAGE='https://github.com/Kamilhik/Volna-Uncensored/releases/tag/v';
const VERSION_PATTERN=/^[0-9]{1,6}(?:\.[0-9]{1,6}){2}$/;

function isNewerVersion(candidate, current){
  if(typeof candidate!=='string'||!VERSION_PATTERN.test(candidate)||!VERSION_PATTERN.test(current))return false;
  const available=candidate.split('.').map(Number);
  const installed=current.split('.').map(Number);
  const different=available.findIndex((part,index)=>part!==installed[index]);
  return different!==-1&&available[different]>installed[different];
}

class Updater{
  constructor(){this.latestAvailableVersion=null;this.updateStatus='idle';this.listeners=[];}
  async check(){
    let feed;
    try{
      const response=await fetch(FEED,{signal:AbortSignal.timeout(10000)});
      if(!response.ok)return;
      feed=await response.json();
    }catch{return;}
    if(feed?.product!=='Volna Uncensored')return;
    const release=feed.windows??feed;
    const compatible=Array.isArray(release.compatibleBaseVersions)&&release.compatibleBaseVersions.includes(app.getVersion());
    if(!compatible||!isNewerVersion(release.version,VERSION)||release.url!==RELEASE_PAGE+release.version){
      this.latestAvailableVersion=null;
      this.release=null;
      return;
    }
    const alreadyAvailable=this.latestAvailableVersion===release.version;
    this.latestAvailableVersion=release.version;
    this.release=release;
    if(!alreadyAvailable)for(const listener of this.listeners)listener(release.version);
  }
  start(){this.stop();void this.check();this.timer=setInterval(()=>void this.check(),3600000);this.timer.unref();}
  stop(){if(this.timer)clearInterval(this.timer);this.timer=null;}
  onUpdate(listener){this.listeners.push(listener);}
  getProbabilityBucket(){return'volna';}
  get netSession(){return session.defaultSession;}
  quitForModUpdate(){app.quit();}
  install(){if(this.release)void shell.openExternal(this.release.url);}
}
let updater;module.exports={Updater,getUpdater:()=>updater||(updater=new Updater())};
