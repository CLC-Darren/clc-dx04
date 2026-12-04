/* Phase 4A: pure cross-site App registry contract. No database or auth calls. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.clcPlatformApps=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const sites=Object.freeze(['dx','lf','ya','sr']);
 const origins=Object.freeze({dx:'https://clc-dx04.pages.dev/',lf:'https://linfamily.pages.dev/',ya:'https://clc-ya-portal.pages.dev/',sr:'https://clc-sr-portal.pages.dev/'});
 function site(v){if(!sites.includes(v))throw new Error('Invalid site');return v;}
 function id(v){if(typeof v!=='string'||!v.trim()||v.length>200||/[\x00-\x1f\x7f]/.test(v))throw new Error('Invalid app ID');return v;}
 function appKey(owner,scope,localId){return site(owner)+':'+encodeURIComponent(id(scope))+':'+encodeURIComponent(id(localId));}
 function url(owner,value){site(owner);if(typeof value!=='string'||!value.trim()||/[\x00-\x20\x7f\\]/.test(value)||value.startsWith('//'))throw new Error('Invalid URL');const u=new URL(value,origins[owner]);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw new Error('Invalid URL');return u.href;}
 function describe(owner,scope,local){site(owner);if(!local||typeof local!=='object')throw new Error('Invalid app');const name=typeof local.name==='string'?local.name.trim():'';if(!name)throw new Error('Missing app name');return {schemaVersion:1,key:appKey(owner,scope,local.id),ownerSite:owner,ownerScope:scope,localId:local.id,name,url:url(owner,local.url)};}
 // Publication is a discoverability record, never an authentication grant.
 // The server must validate actor identity, source authority and destination policy.
 function publication(app,target){site(target);if(!app||app.schemaVersion!==1||app.key!==appKey(app.ownerSite,app.ownerScope,app.localId))throw new Error('Invalid registry record');if(target===app.ownerSite)throw new Error('Same-site publication');return {schemaVersion:1,appKey:app.key,ownerSite:app.ownerSite,targetSite:target,status:'pending'};}
 function visible(record,target){return !!record&&sites.includes(target)&&record.schemaVersion===1&&typeof record.appKey==='string'&&record.appKey.startsWith(record.ownerSite+':')&&record.targetSite===target&&sites.includes(record.ownerSite)&&record.ownerSite!==target&&record.status==='active';}
 return Object.freeze({sites,appKey,describe,publication,visible});
});
