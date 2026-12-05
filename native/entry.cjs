'use strict';
const {app}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
app.setName('Volna Uncensored');
app.setAppUserModelId('io.github.kamilhik.volna.native');
app.setPath('userData',path.join(app.getPath('appData'),'VolnaUncensored'));
app.setAsDefaultProtocolClient=()=>false;
app.on('web-contents-created',(_event,contents)=>contents.on('console-message',(_event,details,legacyMessage)=>{
 const message=typeof details==='object'?details.message:legacyMessage;
 if(typeof message==='string'&&/^\[Volna Native\] (?:ready tracks=\d+ artists=\d+ albums=\d+|catalogue failed|likes method=getPlaylistWith(?:RichTracks|TracksIds) count=\d+ restored=\d+|favorites (?:state|playlist) saved=\d+ tracks=\d+)$/.test(message)){
  fs.mkdirSync(app.getPath('userData'),{recursive:true});fs.appendFileSync(path.join(app.getPath('userData'),'volna-native.log'),new Date().toISOString()+' '+message+'\n');
 }
}));
require('./volna/main.cjs').install();
require('./index.js');
