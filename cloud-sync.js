import {firebaseConfig} from './firebase-config.js';

const $=id=>document.getElementById(id);
const bridge=window.fireCheck;
const status=(message,state='normal')=>{$('cloudStatus').textContent=message;$('cloudStatus').dataset.state=state;};
const collectionNames={members:'fireCheckMembers',records:'fireCheckRecords'};
const cleanRecord=record=>Object.fromEntries(Object.entries(record).filter(([key])=>!key.startsWith('_')));
const describeError=error=>{
  const code=error?.code||'';
  if(code.includes('permission-denied'))return '未獲授權，或 Firebase 安全規則尚未設定。';
  if(code.includes('unauthorized-domain'))return '此 GitHub Pages 網域尚未加入 Firebase 授權網域。';
  if(code.includes('popup-blocked')||code.includes('operation-not-supported'))return '登入視窗無法開啟，請在 Safari 或 Chrome 瀏覽器重試。';
  if(code.includes('popup-closed')||code.includes('cancelled-popup'))return '已取消登入。';
  if(code.includes('network')||code.includes('unavailable'))return '網路暫時無法連線。';
  if(code.includes('resource-exhausted'))return '可能已達 Firebase 免費配額，請管理者查閱用量。';
  return '雲端操作未完成，請稍後重試或請管理者確認設定。';
};
let account=null,authorized=false,stopMember=null,stopRecords=null,loaded=[],pageSize=100,flushing=false;
let auth,db,api;
function updatePending(){
  if(!account||!authorized)return;
  const local=bridge.list();
  const pending=local.filter(r=>r._sync?.ownerUid===account.uid&&!r._sync.synced).length;
  const old=local.filter(r=>!r._sync).length;
  $('cloudPending').textContent='待同步 '+pending+' 筆｜可匯入舊紀錄 '+old+' 筆';
  $('cloudImport').disabled=old===0;
  $('cloudRetry').disabled=pending===0||!navigator.onLine||flushing;
}
function prepareRecord(record){
  if(!account||!authorized)return record;
  return {...record,_sync:{id:crypto.randomUUID(),ownerUid:account.uid,ownerEmail:account.email,createdAt:Date.now(),synced:false}};
}
window.fireCloud={prepareRecord,onSaved:()=>{updatePending();void flush();}};
function clearCloudList(){
  stopRecords?.();stopRecords=null;loaded=[];
  $('cloudList').replaceChildren();
  $('cloudListStatus').textContent='';
  $('cloudMore').hidden=true;
  $('cloudExport').disabled=true;
}
function setAuthorized(value){
  authorized=value;
  $('cloudAuthorized').hidden=!value;
  if(!value)clearCloudList();
  updatePending();
}
function renderList(){
  const list=$('cloudList');list.replaceChildren();
  for(const item of loaded){
    const rec=item.record||{};
    const block=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent=(rec.日期||'未填日期')+'｜'+(rec.案名||'未命名')+'｜'+(item.ownerEmail||'未知帳號');
    const body=document.createElement('pre');
    body.textContent=Object.entries(rec).map(([key,value])=>key+'：'+(typeof value==='number'?String(Math.round(value*1000)/1000):(value??'待測'))).join('\n');
    block.append(summary,body);list.append(block);
  }
  $('cloudExport').disabled=loaded.length===0;
  $('cloudMore').hidden=loaded.length<pageSize;
}
function watchRecords(){
  stopRecords?.();
  const uid=account?.uid;
  const q=api.query(api.collection(db,collectionNames.records),api.orderBy('createdAt','desc'),api.limit(pageSize));
  stopRecords=api.onSnapshot(q,{includeMetadataChanges:true},snap=>{
    if(!authorized||account?.uid!==uid)return;
    loaded=snap.docs.filter(d=>!d.metadata.hasPendingWrites).map(d=>({id:d.id,...d.data()}));
    $('cloudListStatus').textContent='已顯示 '+loaded.length+' 筆'+(snap.metadata.fromCache?'（離線暫存，尚未與伺服器確認）':'（雲端已同步）');
    renderList();
  },error=>{
    if(account?.uid!==uid)return;
    clearCloudList();
    $('cloudListStatus').textContent=describeError(error);
    if(error?.code==='permission-denied') {setAuthorized(false);status(describeError(error),'error');}
  });
}
async function flush(){
  if(flushing||!account||!authorized||!navigator.onLine||!api)return;
  const uid=account.uid;
  flushing=true;updatePending();
  try{
    const pending=bridge.list().filter(r=>r._sync?.ownerUid===uid&&!r._sync.synced);
    for(const rec of pending){
      if(!authorized||account?.uid!==uid||!navigator.onLine)break;
      const meta=rec._sync;
      const payload={ownerUid:uid,ownerEmail:meta.ownerEmail,createdAt:meta.createdAt,record:cleanRecord(rec)};
      await api.setDoc(api.doc(db,collectionNames.records,meta.id),payload);
      // A stable ID and byte-equivalent payload permit safe retries without duplicate records.
      bridge.replace(bridge.list().map(row=>row._sync?.id===meta.id?{...row,_sync:{...row._sync,synced:true}}:row));
      if(account?.uid===uid&&authorized)status('已授權｜雲端同步已更新');
    }
  }catch(error){
    if(account?.uid===uid&&authorized)status(describeError(error)+' 資料仍保留於本機，未確認同步。','error');
  }finally{
    flushing=false;updatePending();
    if(account?.uid!==uid&&account&&authorized)void flush();
  }
}
async function start(){
  if(!firebaseConfig?.apiKey||!firebaseConfig?.projectId||!firebaseConfig?.appId||!firebaseConfig?.authDomain){
    status('雲端尚未啟用：管理者需先完成 Firebase 專案與權限設定。本機功能可正常使用。');
    return;
  }
  try{
    const base='https://www.gstatic.com/firebasejs/13.5.1/';
    const [appSdk,authSdk,firestoreSdk]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
    api=firestoreSdk;
    const app=appSdk.initializeApp(firebaseConfig);
    auth=authSdk.getAuth(app);
    db=api.getFirestore(app);
    $('cloudLogin').hidden=false;
    const provider=new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    $('cloudLogin').onclick=async()=>{
      $('cloudLogin').disabled=true;
      status('正在開啟 Google 登入…');
      try{await authSdk.signInWithPopup(auth,provider);}catch(error){status(describeError(error),'error');}
      finally{$('cloudLogin').disabled=false;}
    };
    $('cloudLogout').onclick=async()=>{
      try{await authSdk.signOut(auth);}catch(error){status(describeError(error),'error');}
    };
    $('cloudCopyUid').onclick=async()=>{
      if(!account)return;
      try{await navigator.clipboard.writeText(account.uid);status('已複製會員識別碼，請交由管理者核准。');}
      catch{window.prompt('請複製會員識別碼交給管理者',account.uid);}
    };
    $('cloudImport').onclick=()=>{
      if(!account||!authorized)return;
      const old=bridge.list().filter(r=>!r._sync);
      if(!old.length)return;
      if(!confirm('將此裝置 '+old.length+' 筆舊紀錄上傳給已授權同仁共同查看？請確認包含可分享的資料。原本本機紀錄會保留。'))return;
      try{
        bridge.replace(bridge.list().map(r=>r._sync?r:prepareRecord(r)));
        updatePending();void flush();
      }catch{status('無法儲存待同步狀態，未上傳舊紀錄。','error');}
    };
    $('cloudRetry').onclick=()=>void flush();
    $('cloudMore').onclick=()=>{
      if(!account||!authorized)return;
      pageSize+=100;watchRecords();
    };
    $('cloudExport').onclick=()=>{
      if(!account||!authorized||!loaded.length)return;
      bridge.exportCsv(loaded.map(item=>({...item.record,上傳者:item.ownerEmail})), '泡沫查驗_雲端紀錄.csv');
    };
    authSdk.onAuthStateChanged(auth,user=>{
      stopMember?.();stopMember=null;setAuthorized(false);
      account=user;pageSize=100;
      $('cloudLogin').hidden=!!user;
      $('cloudLogout').hidden=!user;
      $('cloudMember').hidden=!user;
      $('cloudIdentity').textContent=user?'登入帳號：'+(user.email||'未提供')+'｜UID：'+user.uid:'';
      if(!user){status('尚未登入｜本機試算與儲存仍可使用');return;}
      if(!user.emailVerified||!user.email){status('此帳號缺少驗證信箱，無法進行雲端同步。','error');return;}
      status('正在確認管理者授權…');
      const uid=user.uid;
      stopMember=api.onSnapshot(api.doc(db,collectionNames.members,uid),{includeMetadataChanges:true},snap=>{
        if(account?.uid!==uid)return;
        // Do not grant access from cached membership on a new login.
        if(snap.metadata.fromCache){if(!authorized)status('尚未連線確認授權，暫不啟用雲端同步。');return;}
        if(snap.exists()&&snap.data().active===true){
          const was=authorized;setAuthorized(true);
          status('已授權｜可與同仁共用雲端紀錄');
          if(!was)watchRecords();
          void flush();
        }else{
          setAuthorized(false);status('此帳號尚未獲得授權，請將 UID 提供給管理者。');
        }
      },error=>{if(account?.uid===uid){setAuthorized(false);status(describeError(error),'error');}});
    },error=>status(describeError(error),'error'));
    window.addEventListener('offline',()=>{if(authorized){status('目前離線｜新紀錄先存本機，恢復網路後同步');updatePending();}});
    window.addEventListener('online',()=>{updatePending();void flush();});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){updatePending();void flush();}});
  }catch(error){status(describeError(error)+' 本機功能仍可使用。','error');}
}
void start();
