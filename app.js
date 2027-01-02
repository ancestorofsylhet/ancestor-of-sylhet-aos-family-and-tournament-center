
/* AOS Tournament Center — Supabase client application */
const cfg=window.AOS_CONFIG||{};
const ready=!!(cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_URL.includes("YOUR_")&&!cfg.SUPABASE_ANON_KEY.includes("YOUR_"));
const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
let session=null,me=null,role="player",currentProfile=null,adminPlayerDirectory=[],tournaments=[],teams=[],players=[],matches=[],standings=[],auctionPlayers=[],auctionBids=[],champions=[],auctionTeams=[],matchPosterSoloFixtures=[];
let auctionBidReactions=[],auctionBidReactionChannel=null,auctionBidReactionTournamentId="";
let myParticipation=[];
let myTournamentRegs=[];
let playerMatchStats=[];
let managementMembers=[];
let aosMemories=[];let aosMemoryFilter="all";

let communityPosts=[],communityComments=[],communityShares=[];
async function loadCommunityFeed(){
 const feed=$("communityFeed");if(!feed)return;
 feed.innerHTML='<div class="empty">লোড হচ্ছে...</div>';
 const {data:posts,error}=await db.from("aos_community_posts").select("*").order("created_at",{ascending:false}).limit(100);
 if(error){feed.innerHTML='<div class="empty">Community Feed লোড হয়নি: '+esc(error.message)+'</div>';return;}
 communityPosts=posts||[];
 const approved=communityPosts.filter(p=>p.status==="approved"),ids=approved.map(p=>p.id);
 communityComments=[];communityShares=[];
 if(ids.length){
  const [cr,sr]=await Promise.all([
   db.from("aos_community_comments").select("*").in("post_id",ids).order("created_at",{ascending:true}),
   db.from("aos_community_shares").select("post_id,author_id").in("post_id",ids)
  ]);
  communityComments=cr.data||[];communityShares=sr.data||[];
 }
 const authorIds=[...new Set([...communityPosts.map(p=>p.author_id),...communityComments.map(c=>c.author_id)])];
 let profileMap={};
 if(authorIds.length){const pr=await db.from("profiles").select("id,display_name,avatar_url").in("id",authorIds);(pr.data||[]).forEach(p=>profileMap[p.id]=p);}
 const admin=!!me&&["admin","sub_admin"].includes(String(role).toLowerCase());
 const pending=communityPosts.filter(p=>p.status==="pending"&&admin);
 const queue=$("communityAdminQueue"),queueList=$("communityPendingList");
 if(queue)queue.classList.toggle("hidden",!admin);
 if(queueList)queueList.innerHTML=pending.map(p=>'<div class="community-review-item"><b>'+esc(profileMap[p.author_id]?.display_name||"AOS Player")+'</b><small class="muted"> · '+new Date(p.created_at).toLocaleString()+'</small><p>'+esc(p.content||"")+'</p>'+(p.image_path?'<img class="community-post-image" style="max-height:220px" src="'+db.storage.from("aos-community").getPublicUrl(p.image_path).data.publicUrl+'">':'')+'<div class="community-review-actions"><button class="btn green" onclick="reviewCommunityPost(\''+p.id+'\',\'approved\')">Approve</button><button class="btn light" onclick="reviewCommunityPost(\''+p.id+'\',\'rejected\')">Reject</button></div></div>').join("")||'<div class="empty">কোনো Pending Post নেই।</div>';
 const visible=communityPosts.filter(p=>p.status==="approved"||(me&&p.author_id===me.id));
 feed.innerHTML=visible.map(p=>{
  const own=me&&p.author_id===me.id,author=profileMap[p.author_id]?.display_name||"AOS Player",avatar=profileMap[p.author_id]?.avatar_url;
  const comments=communityComments.filter(c=>c.post_id===p.id),shareCount=communityShares.filter(x=>x.post_id===p.id).length;
  const image=p.image_path?'<img class="community-post-image" loading="lazy" src="'+db.storage.from("aos-community").getPublicUrl(p.image_path).data.publicUrl+'" alt="Community post photo">':"";
  const status=p.status!=="approved"?'<span class="community-status">'+(p.status==="pending"?"Pending Approval":"Rejected")+'</span>':"";
  const commentHtml=p.status==="approved"?'<div class="community-comments"><b>Comments ('+comments.length+')</b>'+comments.map(c=>'<div class="community-comment"><b>'+esc(profileMap[c.author_id]?.display_name||"AOS Player")+'</b> '+esc(c.content)+'</div>').join("")+(me?'<div class="community-comment-form"><input id="communityComment-'+p.id+'" maxlength="1000" placeholder="Write a comment..."><button class="btn green" onclick="addCommunityComment(\''+p.id+'\')">Comment</button></div>':'<small class="muted">Comment করতে Login করুন।</small>')+'</div>':"";
  return '<article class="community-post"><div class="community-post-head"><div class="community-author"><div class="community-avatar">'+(avatar?'<img src="'+esc(avatar)+'" style="width:100%;height:100%;object-fit:cover;border-radius:50%">':esc(author.slice(0,1).toUpperCase()))+'</div><div><b>'+esc(author)+'</b><div class="muted"><small>'+new Date(p.created_at).toLocaleString()+'</small></div></div></div>'+status+'</div><div class="community-post-body">'+esc(p.content||"")+'</div>'+image+(p.status==="approved"?'<div class="community-actions"><button class="btn light" onclick="shareCommunityPost(\''+p.id+'\')">↗ Share ('+shareCount+')</button><button class="btn light" onclick="document.getElementById(\'communityComment-'+p.id+'\')?.focus()">💬 Comment ('+comments.length+')</button></div>':'')+commentHtml+(own&&p.status!=="approved"?'<div class="community-actions"><button class="btn light" onclick="deleteCommunityPost(\''+p.id+'\')">Delete My Post</button></div>':'')+'</article>';
 }).join("")||'<div class="empty">এখনো কোনো Approved Post নেই। প্রথম পোস্টটি শেয়ার করুন!</div>';
}
async function submitCommunityPost(){
 if(!me){msg("Post করতে আগে Login করুন।","error");openAuth();return;}
 const content=$("communityPostText").value.trim(),file=$("communityPostImage").files?.[0];
 if(!content&&!file)return msg("কিছু লিখুন অথবা একটি ছবি নির্বাচন করুন।","error");
 if(file&&(!file.type.startsWith("image/")||file.size>15*1024*1024))return msg("JPG, PNG, WEBP বা GIF ছবি দিন (সর্বোচ্চ 15MB)।","error");
 const btn=$("communityPostBtn");btn.disabled=true;btn.textContent="Submitting...";
 let image_path=null;
 if(file){image_path=me.id+"/"+Date.now()+"-"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const up=await db.storage.from("aos-community").upload(image_path,file,{contentType:file.type,upsert:false});if(up.error){btn.disabled=false;btn.textContent="Submit for Approval";return msg("ছবি Upload হয়নি: "+up.error.message,"error");}}
 const result=await db.from("aos_community_posts").insert({author_id:me.id,content,image_path,status:"pending"});
 if(result.error){if(image_path)await db.storage.from("aos-community").remove([image_path]);btn.disabled=false;btn.textContent="Submit for Approval";return msg("Post Submit হয়নি: "+result.error.message,"error");}
 $("communityPostText").value="";$("communityPostImage").value="";$("communityImageName").textContent="No photo selected";
 btn.disabled=false;btn.textContent="Submit for Approval";msg("আপনার পোস্ট Admin Approval-এর জন্য পাঠানো হয়েছে।","success");await loadCommunityFeed();
}
async function reviewCommunityPost(id,status){
 if(!requireAdmin())return;
 const update={status:status,approved_at:status==="approved"?new Date().toISOString():null,approved_by:status==="approved"?me.id:null};
 const r=await db.from("aos_community_posts").update(update).eq("id",id);
 if(r.error)return msg("Post update হয়নি: "+r.error.message,"error");
 msg(status==="approved"?"Post সবার জন্য প্রকাশ হয়েছে।":"Post Reject করা হয়েছে।","success");await loadCommunityFeed();
}
async function addCommunityComment(postId){
 if(!me){msg("Comment করতে Login করুন।","error");return;}
 const input=$("communityComment-"+postId),content=input?.value.trim();if(!content)return;
 const r=await db.from("aos_community_comments").insert({post_id:postId,author_id:me.id,content});
 if(r.error)return msg("Comment হয়নি: "+r.error.message,"error");
 await loadCommunityFeed();
}
async function shareCommunityPost(id){
 const post=communityPosts.find(p=>p.id===id);if(!post||post.status!=="approved")return;
 if(me){const r=await db.from("aos_community_shares").upsert({post_id:id,author_id:me.id},{onConflict:"post_id,author_id",ignoreDuplicates:true});if(r.error)console.warn("Share count:",r.error.message);}
 const url=location.origin+location.pathname+"?communityPost="+encodeURIComponent(id);
 const data={title:"AOS Community Post",text:(post.content||"AOS Community Post").slice(0,180),url:url};
 try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(url);msg("Post link Copy হয়েছে।","success");}}catch(e){if(e.name!=="AbortError")msg("Share করা যায়নি। Link: "+url,"error");}
 await loadCommunityFeed();
}
async function deleteCommunityPost(id){
 const p=communityPosts.find(x=>x.id===id);if(!p||!me||p.author_id!==me.id)return;
 if(!confirm("নিজের এই Post Delete করবেন?"))return;
 const r=await db.from("aos_community_posts").delete().eq("id",id);if(r.error)return msg("Delete হয়নি: "+r.error.message,"error");
 if(p.image_path)await db.storage.from("aos-community").remove([p.image_path]);
 msg("আপনার Post Delete হয়েছে।","success");await loadCommunityFeed();
}

let managementTableReady=false;
let editingManagementId="";
let awardTab="motm";
let teamMembers=[];
let selectedTournamentId="";
let auctionArenaTab="manualAuction";
let auctionApprovedRegistrations=[];
let auctionManualAllocations=[];
let tournamentDetailTab="overview";
let aosSelectedCategory="";let selectedHubPlayers=[];
let selectedTournamentTeams=[];
let memberTournamentId="";
let memberTeamId="";let auctionTournamentId = "";let auctionPlayerFixtures=[],auctionPlayerSubmissions=[],auctionMatchTab="squads";let auctionTournamentSettings=null,auctionTeamSettings=[],auctionRoom=null,auctionChatMessages=[],auctionRealtimeChannel=null,auctionCallTimer=null,auctionCallAdvancing=false,auctionLastAnnouncedState="";
const $=id=>document.getElementById(id), msg=(s,type="notice")=>{$("globalMsg").innerHTML=`<div class="notice ${type}">${esc(s)}</div>`;setTimeout(()=>{$("globalMsg").innerHTML=""},6500)};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toggleAOSSidebar(force){const side=$("aosSidebar"),shade=$("sidebarShade");if(!side||!shade)return;const open=typeof force==="boolean"?force:!side.classList.contains("open");side.classList.toggle("open",open);shade.classList.toggle("show",open);$("sidebarMenuBtn")?.setAttribute("aria-expanded",String(open));}function filterAOSMemories(type){aosMemoryFilter=type;renderAOSMemories();}
function renderAOSMemories(){
 const grid=$("aosMemoriesGrid");if(!grid)return;
 const rows=aosMemories.filter(x=>aosMemoryFilter==="all"||x.media_type===aosMemoryFilter);
 grid.innerHTML=rows.map(x=>{const url=db.storage.from("aos-memories").getPublicUrl(x.file_path).data.publicUrl;
 const media=x.media_type==="video"?'<video class="aos-memory-media" controls preload="metadata" src="'+url+'"></video>':'<img class="aos-memory-media" loading="lazy" src="'+url+'" alt="'+esc(x.title)+'">';
 return '<article class="aos-memory-card">'+media+'<div class="aos-memory-body"><h3>'+esc(x.title)+'</h3><p class="muted">'+esc(x.description||"")+'</p><small class="muted">'+new Date(x.created_at).toLocaleDateString()+'</small>'+(["admin","sub_admin"].includes(String(role).toLowerCase())&&me?'<button class="btn light" style="margin-top:10px" onclick="deleteAOSMemory(\''+x.id+'\')">Delete</button>':'')+'</div></article>';
 }).join("")||'<div class="empty">এখনো কোনো স্মৃতি Upload করা হয়নি। খুব শিগগিরই AOS-এর স্মৃতির অ্যালবাম ভরে উঠবে।</div>';
}
async function uploadAOSMemory(){
 if(!requireAdmin())return;
 const title=$("memoryTitle").value.trim(),description=$("memoryDescription").value.trim(),file=$("memoryFile").files?.[0];
 if(!title||!file)return msg("স্মৃতির নাম ও Photo/Video নির্বাচন করুন।","error");
 const image=file.type.startsWith("image/"),video=file.type.startsWith("video/");
 if(!image&&!video)return msg("শুধু JPG, PNG, WEBP, GIF, MP4, WEBM বা MOV ফাইল দেওয়া যাবে।","error");
 if(file.size>(image?15:500)*1024*1024)return msg(image?"ছবির সাইজ 15MB-এর মধ্যে রাখুন।":"ভিডিওর সাইজ 500MB-এর মধ্যে রাখুন।","error");
 const btn=$("memoryUploadBtn");btn.disabled=true;btn.textContent="Uploading...";
 const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=Date.now()+"-"+crypto.randomUUID()+"-"+safe;
 const up=await db.storage.from("aos-memories").upload(path,file,{upsert:false,contentType:file.type});
 if(up.error){btn.disabled=false;btn.textContent="Upload Memory";return msg("Upload হয়নি: "+up.error.message,"error");}
 const ins=await db.from("aos_memories").insert({title,description,media_type:image?"photo":"video",file_path:path,file_name:file.name,created_by:me.id});
 if(ins.error){await db.storage.from("aos-memories").remove([path]);btn.disabled=false;btn.textContent="Upload Memory";return msg("Memory save হয়নি: "+ins.error.message,"error");}
 $("memoryTitle").value="";$("memoryDescription").value="";$("memoryFile").value="";
 btn.disabled=false;btn.textContent="Upload Memory";await loadAll();go("memories");msg("AOS Memory সফলভাবে প্রকাশ হয়েছে।","success");
}
async function deleteAOSMemory(id){
 if(!requireAdmin()||!confirm("এই স্মৃতিটি Delete করবেন?"))return;
 const item=aosMemories.find(x=>x.id===id);if(!item)return;
 const del=await db.from("aos_memories").delete().eq("id",id);
 if(del.error)return msg("Delete হয়নি: "+del.error.message,"error");
 await db.storage.from("aos-memories").remove([item.file_path]);await loadAll();go("memories");msg("Memory Delete হয়েছে।","success");
}
document.addEventListener("change",e=>{if(e.target&&e.target.id==="communityPostImage")$("communityImageName").textContent=e.target.files?.[0]?.name||"No photo selected";});
function go(id){if(id==="subAdminManagement"&&!requireMainAdmin())return;document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));const page=$(id);if(!page)return;page.classList.remove("hidden");document.querySelectorAll(".bottom button,.top-nav button,.sidebar-link").forEach(x=>x.classList.toggle("active",x.dataset.id===id));toggleAOSSidebar(false);render();window.scrollTo(0,0)}
function openAuth(){$("authModal").classList.remove("hidden");showAuthView("login")}
function closeAuth(){$("authModal").classList.add("hidden")}
function showAuthView(view){["login","forgotPassword","forgotGmail","resetPassword"].forEach(v=>{const el=$("authView"+v.charAt(0).toUpperCase()+v.slice(1));if(el)el.classList.toggle("hidden",v!==view)});const title=$("authTitle");if(title)title.textContent=({login:"Login",forgotPassword:"Forgot Password",forgotGmail:"Forgot Gmail",resetPassword:"Set New Password"})[view]||"Account Recovery"}
async function requestPasswordReset(){
 if(!db)return msg("Supabase সংযুক্ত নেই।","error");
 const email=$("authEmail").value.trim();if(!email)return msg("Registration Gmail লিখুন।","error");
 const redirectTo=window.location.origin+window.location.pathname+"?password-reset=1";
 const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo});
 if(error)return msg("Reset email পাঠানো যায়নি: "+error.message,"error");
 msg("যদি এই Gmail-এ AOS Account থাকে, Password Reset Link পাঠানো হয়েছে। Inbox ও Spam folder দেখুন।","success");
}
async function saveNewPassword(){
 if(!db)return;
 const password=$("newAuthPassword").value,confirm=$("confirmAuthPassword").value;
 if(password.length<8)return msg("নতুন Password কমপক্ষে ৮ অক্ষরের দিন।","error");
 if(password!==confirm)return msg("দুটি Password মিলছে না।","error");
 const {error}=await db.auth.updateUser({password});
 if(error)return msg("Password পরিবর্তন হয়নি: "+error.message,"error");
 $("newAuthPassword").value="";$("confirmAuthPassword").value="";
 closeAuth();msg("নতুন Password সফলভাবে সেট হয়েছে। এখন Login করতে পারবেন।","success");
}
async function submitGmailRecovery(){
 if(!db)return;
 const display_name=$("recoveryPlayerName").value.trim(),efootball_id=$("recoveryEfootballId").value.trim();
 const device=$("recoveryDevice").value.trim(),club_name=$("recoveryClub").value.trim();
 const contact_email=$("recoveryContact").value.trim(),details=$("recoveryDetails").value.trim();
 if(!display_name||!efootball_id)return msg("Player Name ও eFootball ID আবশ্যক।","error");
 if(contact_email&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(contact_email))return msg("সঠিক Contact Email দিন।","error");
 const {error}=await db.from("aos_account_recovery_requests").insert({display_name,efootball_id,device:device||null,club_name:club_name||null,contact_email:contact_email||null,details:details||null});
 if(error)return msg("Request জমা হয়নি: "+error.message,"error");
 ["recoveryPlayerName","recoveryEfootballId","recoveryDevice","recoveryClub","recoveryContact","recoveryDetails"].forEach(id=>$(id).value="");
 closeAuth();msg("Gmail Recovery Request Admin-এর কাছে জমা হয়েছে। পরিচয় যাচাইয়ের পর Admin যোগাযোগ করবেন।","success");
}
async function sendEmailVerification(){
 if(!db||!me?.email)return msg("আগে Login করুন।","error");
 if(me.email_confirmed_at)return msg("এই Email ইতোমধ্যে Verified হয়েছে।","success");
 const redirectTo=window.location.origin+window.location.pathname+"?email-verified=1";
 const {error}=await db.auth.resend({type:"signup",email:me.email,options:{emailRedirectTo:redirectTo}});
 if(error)return msg("Verification Email পাঠানো যায়নি: "+error.message,"error");
 msg("Verification Link পাঠানো হয়েছে। Gmail Inbox/Spam দেখে Link-এ ক্লিক করুন।","success");
}
async function doAuth(mode){
 if(!db)return msg("Supabase সংযুক্ত নয়। কিছুক্ষণ পর আবার চেষ্টা করুন।","error");
 const email=$("authEmail").value.trim(),password=$("authPass").value;
 if(!email||!password)return msg("Email ও Password দিন।","error");
 let r;
 try{
  r=mode==="login"
   ?await db.auth.signInWithPassword({email,password})
   :await db.auth.signUp({email,password});
 }catch(error){
  console.error("Authentication request failed:",error);
  return msg(/fetch|network|connection/i.test(error?.message||"")
   ?"Supabase-এর সঙ্গে সংযোগ করা যাচ্ছে না। Internet ও Project Status পরীক্ষা করে আবার চেষ্টা করুন।"
   :"Login request সম্পন্ন হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।","error");
 }
 if(r.error)return msg(r.error.message,"error");
 if(mode==="signup"&&!r.data.session){
  msg("Account তৈরি হয়েছে। Gmail Verification সম্পন্ন করে Login করুন; এরপর সরাসরি My Profile Edit করতে পারবেন।","success");
  return;
 }
 session=r.data.session;
 if(mode==="signup"){
  const profileInit=await db.rpc("aos_save_my_profile",{p_display_name:null,p_efootball_id:null,p_device:null,p_club_name:"Ancestor of Sylhet",p_avatar_url:null});
  if(profileInit.error)console.warn("Initial player profile setup:",profileInit.error.message);
 }
 closeAuth();
 try{
  await loadAll();
  if(mode==="signup"||!currentProfile?.display_name||!currentProfile?.efootball_id||!currentProfile?.device)go("profile");
 }catch(error){
  console.error("Post-auth data loading failed:",error);
  try{renderPlayerDashboard();}catch(profileError){console.error("Player dashboard render failed:",profileError);}
  return msg("Login সফল হয়েছে। কিছু Data লোড হয়নি: "+(error?.message||"Unknown error")+"। My Dashboard আলাদাভাবে দেখুন।","error");
 }
 msg(mode==="signup"
  ?"Account তৈরি হয়েছে। এখন My Profile Edit থেকে নিজের সব Player Information পূরণ করে Save করুন।"
  :"সফলভাবে Login হয়েছে।","success");
}
async function logout(){await leaveAuctionVoice();await db.auth.signOut();session=null;me=null;role="player";await loadAll()}
async function init(){if(!ready){msg("Supabase এখনো সংযুক্ত নয়। ZIP-এর SETUP_GUIDE.md অনুসরণ করে config.js তৈরি করুন।");return}const {data}=await db.auth.getSession();session=data.session;db.auth.onAuthStateChange((event,s)=>{session=s;if(event==="PASSWORD_RECOVERY"){setTimeout(()=>{openAuth();showAuthView("resetPassword")},0)}setTimeout(loadAll,0)});await loadAll();setupAuctionRealtime()}
function renderHeaderAccount(){const box=$("userLabel");if(!box)return;if(!me){box.innerHTML="<span class=\"header-guest-avatar\">👤</span><span class=\"header-user-name\">Guest</span>";return;}const name=currentProfile?.display_name||"AOS Player",photo=currentProfile?.avatar_url;box.innerHTML=(photo?"<img class=\"header-user-photo\" src=\""+esc(photo)+"\" alt=\"Profile photo\">":"<span class=\"header-guest-avatar\">"+esc(name.trim().charAt(0).toUpperCase())+"</span>")+"<span class=\"header-user-name\">"+esc(name)+"</span>";}
async function loadAll(){if(!db)return;loadSiteLogo();const {data:authData,error:authError}=await db.auth.getSession();if(authError)console.warn("Auth session load:",authError.message);session=authData?.session||null;const user=session?.user||null;me=user;if(user){const p=await db.from("profiles").select("id,display_name,efootball_id,device,club_name,role,avatar_url,is_active,created_at").eq("id",user.id).maybeSingle();if(p.error)console.warn("Admin profile load:",p.error.message);const isMainAdminIdentity=user.id==="e8e50f0f-f713-4552-bda9-63f40e671fef";currentProfile=p.data||(isMainAdminIdentity?{id:user.id,display_name:"Shipu Ahmed",role:"admin"}:null);role=isMainAdminIdentity?"admin":String(currentProfile?.role||"player").trim().toLowerCase()}else{role="player";currentProfile=null}renderHeaderAccount();$("authBtn").textContent=user?"Logout":"Login";$("authBtn").onclick=user?logout:openAuth;
const [t,p,tm,m,st,a,b,ch,soloFixtures]=await Promise.all([
  db.from("tournaments").select("*").order("created_at",{ascending:false}),
  db.from("profiles").select("id,display_name,efootball_id,device,club_name,role,avatar_url,is_active").eq("is_active",true),
  db.from("teams").select("*"),
  db.from("matches").select("*,home:teams!matches_home_team_id_fkey(name,logo_url),away:teams!matches_away_team_id_fkey(name,logo_url)").order("round_no"),
  db.from("standings").select("*,team:teams(name)").order("points",{ascending:false}),
  db.from("auction_players").select("*,profile:profiles(display_name,efootball_id,device,club_name,avatar_url,is_active),team:teams(id,name)").order("created_at",{ascending:false}),
  db.from("auction_bids").select("*,team:teams(name)").order("created_at",{ascending:false}),
  db.from("champions").select("*").order("created_at",{ascending:false}),
  db.from("auction_player_fixtures").select("*").order("round_no",{ascending:true}).order("created_at",{ascending:true})
]);

tournaments=t.data||[];
players=p.data||[];
teams=tm.data||[];
matches=m.data||[];
standings=st.data||[];
auctionPlayers=(a.data||[]).filter(x=>x.profile?.is_active!==false);
auctionBids=b.data||[];
champions=ch.data||[];matchPosterSoloFixtures=soloFixtures.error?[]:(soloFixtures.data||[]);// Current player's tournament participation // Team Members Load
const {data:memberData,error:memberError}=await db
  .from("team_members")
  .select(`
    id,
    team_id,
    player_id,
    created_at,
    team:teams(id,name,logo_url,description,captain_id),
    player:profiles(display_name,efootball_id,device,club_name,avatar_url,is_active)
  `);

if(memberError){
  console.error("Team Members Load Error:",memberError);
  teamMembers=[];
}else{
  teamMembers=(memberData||[]).filter(m=>m.player?.is_active!==false);
}
const {data:assignedRegs,error:assignedRegsError}=await db.from("tournament_participants")
 .select("id,tournament_id,team_id,profile_id,player_name,efootball_id,device,club_name,photo_path,created_at,profile:profiles(display_name,efootball_id,device,club_name,avatar_url,is_active),team:teams(id,name,logo_url,description,captain_id)")
 .eq("status","approved").not("team_id","is",null);
if(assignedRegsError)console.warn("Auction assigned squad registrations:",assignedRegsError.message);
else{
 const known=new Set(teamMembers.map(m=>String(m.team_id)+"|"+String(m.player_id||"")));
 for(const p of assignedRegs||[]){
  const player=p.profile||{display_name:p.player_name,efootball_id:p.efootball_id,device:p.device,club_name:p.club_name,avatar_url:p.photo_path?db.storage.from("avatars").getPublicUrl(p.photo_path).data.publicUrl:null,is_active:true};
  const key=String(p.team_id)+"|"+String(p.profile_id||("guest-"+p.id));
  if(known.has(key))continue;
  teamMembers.push({id:"auction-registration-"+p.id,team_id:p.team_id,player_id:p.profile_id||null,created_at:p.created_at,team:p.team,player});
  known.add(key);
 }
}
myParticipation=[];

if(me){
  const {data: participation,error: participationError}=await db
    .from("tournament_participants")
    .select("id,tournament_id,team_id,status,created_at,tournament:tournaments(name,type,status),team:teams(name)")
    .eq("profile_id",me.id)
    .order("created_at",{ascending:false});

  if(participationError){
    console.error("My participation load error:",participationError);
  }else{
    myParticipation=participation||[];
  }
} 

if(me){
 const {data:cardRegs,error:cardRegsError}=await db.from("tournament_participants").select("id,tournament_id,status,created_at,player_name,efootball_id,device,club_name,photo_path,tournament:tournaments(name,type,season)").eq("profile_id",me.id).order("created_at",{ascending:false});
 if(cardRegsError){console.warn("Tournament card registrations:",cardRegsError.message);myTournamentRegs=[];}else myTournamentRegs=cardRegs||[];
}else myTournamentRegs=[];
if(b.error){
  console.error("Auction bids loading error:",b.error);
  auctionBids=[];
}
const statsResult=await db.from("player_match_stats").select("*").order("created_at",{ascending:false});
if(statsResult.error){console.warn("Player stats table not ready:",statsResult.error.message);playerMatchStats=[];}
else{playerMatchStats=statsResult.data||[];}

const managementResult=await db.from("management_members").select("*").order("display_order",{ascending:true}).order("created_at",{ascending:true});
managementTableReady=!managementResult.error;
if(managementResult.error){console.warn("Management table not ready:",managementResult.error.message);managementMembers=[];}
else{managementMembers=managementResult.data||[];}
const memoryResult=await db.from("aos_memories").select("*").order("created_at",{ascending:false});
aosMemories=memoryResult.data||[];


try{renderPlayerDashboard();}catch(profileError){console.error("Player dashboard render failed:",profileError);}
render();
}

async function loadSubAdminManagement(){
 if(!requireMainAdmin())return;
 const select=$("subAdminPlayerSelect"),list=$("subAdminList");
 if(select)select.innerHTML='<option value="">Loading registered players...</option>';
 if(list)list.innerHTML='<div class="empty">লোড হচ্ছে...</div>';
 const {data,error}=await db.from("profiles").select("id,display_name,efootball_id,role,is_active").eq("is_active",true).order("display_name");
 if(error){if(select)select.innerHTML='<option value="">Player list load failed</option>';if(list)list.innerHTML='<div class="empty">তালিকা লোড হয়নি: '+esc(error.message)+'</div>';return;}
 const rows=data||[];
 const eligible=rows.filter(p=>["player","moderator"].includes(String(p.role||"").toLowerCase()));
 if(select)select.innerHTML='<option value="">-- Player নির্বাচন করুন --</option>'+eligible.map(p=>'<option value="'+p.id+'">'+esc(p.display_name||"AOS Player")+' · '+esc(p.efootball_id||"No ID")+'</option>').join("");
 const subs=rows.filter(p=>String(p.role||"").toLowerCase()==="sub_admin");
 if(list)list.innerHTML=subs.map(p=>'<div class="item"><div class="avatar">🛡</div><div class="grow"><b>'+esc(p.display_name||"AOS Player")+'</b><small>'+esc(p.efootball_id||"")+' · Sub Admin</small></div><button class="btn danger" onclick="removeSubAdmin(\''+p.id+'\')">Remove Access</button></div>').join("")||'<div class="empty">এখনো কোনো Sub Admin যোগ করা হয়নি।</div>';
}
async function addSelectedSubAdmin(){
 if(!requireMainAdmin())return;
 const id=$("subAdminPlayerSelect")?.value;
 if(!id)return msg("আগে একজন Registered Player নির্বাচন করুন।","error");
 if(!confirm("এই Player-কে Sub Admin করতে চান?"))return;
 const {data,error}=await db.rpc("aos_manage_sub_admin",{p_user_id:id,p_enabled:true});
 if(error)return msg("Sub Admin যোগ হয়নি: "+error.message,"error");
 await loadAll();await loadSubAdminManagement();msg("Sub Admin সফলভাবে যোগ হয়েছে।","success");
}
async function removeSubAdmin(id){
 if(!requireMainAdmin()||!confirm("এই Sub Admin-এর Admin Access বন্ধ করবেন?"))return;
 const {data,error}=await db.rpc("aos_manage_sub_admin",{p_user_id:id,p_enabled:false});
 if(error)return msg("Sub Admin access remove হয়নি: "+error.message,"error");
 await loadAll();await loadSubAdminManagement();msg("Sub Admin access বন্ধ হয়েছে।","success");
}

function requireAdmin(){if(!me||!["admin","moderator","sub_admin"].includes(String(role).toLowerCase())){msg("এই কাজের জন্য Admin/Moderator permission প্রয়োজন।","error");return false}return true}
function requireMainAdmin(){const allowed=!!me&&String(me.id)==="e8e50f0f-f713-4552-bda9-63f40e671fef"&&String(role).toLowerCase()==="admin";if(!allowed)msg("শুধু Main Admin Sub Admin Management ব্যবহার করতে পারবেন।","error");return allowed}
let activeAdminTab="teams";
function setAdminTab(tab){
 if(!requireAdmin())return;
 const allowed=["teams","profile","tournament","createTeam","assignment","auction","results","stats"];
 if(!allowed.includes(tab))return;
 activeAdminTab=tab;
 document.querySelectorAll(".admin-tab-panel").forEach(el=>el.classList.toggle("hidden",el.id!=="adminPanel-"+tab));
 document.querySelectorAll(".admin-tab-btn").forEach(el=>el.classList.toggle("active",el.dataset.adminTab===tab));
 if(tab==="profile")loadProfileApprovalPanel();
 if(tab==="stats")setupPlayerStatsAdminUI();
}
function requireAuctionAdmin(){if(!me||!["admin","sub_admin"].includes(String(role).toLowerCase())){msg("এই Auction Control শুধু Main Admin ও Sub Admin ব্যবহার করতে পারবেন।","error");return false}return true}

function loadSiteLogo(){
 const img=$("siteLogo"),fallback=$("siteLogoFallback"),heroImg=$("heroSiteLogo"),heroFallback=$("heroLogoFallback");
 if(!db)return;
 const url=db.storage.from("site-assets").getPublicUrl("branding/aos-logo").data.publicUrl+"?v="+Date.now();
 if(img&&fallback){img.onload=()=>{img.classList.remove("hidden");fallback.classList.add("hidden");};img.onerror=()=>{img.classList.add("hidden");fallback.classList.remove("hidden");};img.src=url;}
 if(heroImg&&heroFallback){heroImg.onload=()=>{heroImg.classList.remove("hidden");heroFallback.classList.add("hidden");};heroImg.onerror=()=>{heroImg.classList.add("hidden");heroFallback.classList.remove("hidden");};heroImg.src=url;}
}
function previewSiteLogo(input){
 const file=input?.files?.[0],preview=$("siteLogoPreview");
 if(!preview)return;
 if(!file){preview.src="";preview.classList.add("hidden");return;}
 const allowed=["image/png","image/jpeg","image/webp","image/svg+xml"];
 if(!allowed.includes(file.type)){input.value="";return msg("PNG, JPG, WEBP বা SVG ছবি নির্বাচন করুন।","error");}
 if(file.size>5*1024*1024){input.value="";return msg("Logo-এর সাইজ 5MB-এর মধ্যে রাখুন।","error");}
 preview.src=URL.createObjectURL(file);preview.classList.remove("hidden");
}
async function uploadSiteLogo(){
 if(!requireMainAdmin())return;
 const input=$("siteLogoFile"),file=input?.files?.[0];
 if(!file)return msg("আগে Logo image নির্বাচন করুন।","error");
 const allowed=["image/png","image/jpeg","image/webp","image/svg+xml"];
 if(!allowed.includes(file.type))return msg("PNG, JPG, WEBP বা SVG ছবি নির্বাচন করুন।","error");
 if(file.size>5*1024*1024)return msg("Logo-এর সাইজ 5MB-এর মধ্যে রাখুন।","error");
 const button=$("siteLogoUploadButton");if(button){button.disabled=true;button.textContent="Uploading...";}
 const {error}=await db.storage.from("site-assets").upload("branding/aos-logo",file,{upsert:true,contentType:file.type,cacheControl:"3600"});
 if(button){button.disabled=false;button.textContent="Upload Website Logo";}
 if(error)return msg("Logo upload হয়নি: "+error.message,"error");
 input.value="";
 const preview=$("siteLogoPreview");if(preview){preview.src="";preview.classList.add("hidden");}
 loadSiteLogo();
 msg("AOS Website Logo সফলভাবে Upload হয়েছে।","success");
}
async function submitProfileEditRequest(payload){
 if(!me)throw new Error("Login প্রয়োজন।");
 const {error}=await db.rpc("aos_save_my_profile",{p_display_name:payload.display_name,p_efootball_id:payload.efootball_id,p_device:payload.device,p_club_name:payload.club_name,p_avatar_url:payload.avatar_url??currentProfile?.avatar_url??null});
 if(error)throw error;
}
function auctionPlayerName(p){return p?.player_name||p?.profile?.display_name||"Auction Player";}
function auctionPlayerEfootballId(p){return p?.efootball_id||p?.profile?.efootball_id||"—";}
function auctionPlayerDevice(p){return p?.device||p?.profile?.device||"—";}
function auctionPlayerClub(p){return p?.club_name||p?.profile?.club_name||"—";}
function auctionPlayerPhoto(p){const path=p?.registration_photo_path||p?.photo_path;return path?db.storage.from("avatars").getPublicUrl(path).data.publicUrl:(p?.profile?.avatar_url||"");}
function renderPlayerTournamentRegistration(){
 const select=$("trTournament"),cards=$("myTournamentRegistrationCards");if(!select)return;
 const name=$("trName"),eid=$("trEid"),device=$("trDevice"),club=$("trClub");
 if(me){if(name&&!name.value)name.value=currentProfile?.display_name||"";if(eid&&!eid.value)eid.value=currentProfile?.efootball_id||"";if(device&&!device.value)device.value=currentProfile?.device||"";if(club&&!club.value)club.value=currentProfile?.club_name||"";}
 const previous=select.value,available=tournaments.filter(t=>["registration open","live"].includes(String(t.status||"").trim().toLowerCase()));
 select.innerHTML='<option value="">-- Tournament নির্বাচন করুন --</option>'+available.map(t=>{const existing=me&&myTournamentRegs.find(r=>String(r.tournament_id)===String(t.id)&&r.status!=="rejected");return '<option value="'+esc(t.id)+'" '+(existing?'disabled':'')+'>'+esc(t.name)+' · '+esc(t.status)+(existing?' (Already Registered)':'')+'</option>';}).join("");
 if(available.some(t=>String(t.id)===String(previous)))select.value=previous;
 if(!available.length)select.innerHTML='<option value="">এখন কোনো Registration Open / Live Tournament নেই</option>';
 if(cards){
  if(me)cards.innerHTML=myTournamentRegs.map(r=>{const t=r.tournament||{},photo=r.photo_path?db.storage.from("avatars").getPublicUrl(r.photo_path).data.publicUrl:"";const status=String(r.status||"pending").toLowerCase(),label=status==="approved"?"Approved":status==="rejected"?"Rejected":"Pending Admin Approval";return '<article class="registration-entry-card">'+(photo?'<img class="entry-photo" src="'+esc(photo)+'" alt="Player photo">':'<div class="entry-photo"></div>')+'<div class="entry-body"><h3>'+esc(t.name||"Tournament")+'</h3><p>'+esc(t.season||"")+' · '+esc(t.type||"")+'</p><p>Player: '+esc(r.player_name||currentProfile?.display_name||"Player")+'</p><p>eFootball ID: '+esc(r.efootball_id||"—")+'</p><p>Status: <b>'+label+'</b></p><div class="entry-actions"><button class="btn green" onclick="downloadTournamentRegistrationCard(&quot;'+r.id+'&quot;)">Download Card</button></div></div></article>';}).join("")||'<div class="empty">এখনো কোনো Tournament Registration করেননি।</div>';
  else cards.innerHTML='<div class="empty">Account ছাড়াই Tournament Registration করতে পারবে। Registration শেষে Card Download করতে পারবে।</div>';
 }
}
document.addEventListener("change",e=>{
 if(e.target?.id!=="trPhoto")return;
 const box=$("trPhotoPreview"),file=e.target.files?.[0];if(!box)return;
 if(!file){box.innerHTML="<span>Player Photo Preview</span>";return;}
 if(!file.type.startsWith("image/")||file.size>8*1024*1024){e.target.value="";box.innerHTML="<span>Valid image দিন (সর্বোচ্চ 8MB)</span>";return;}
 const url=URL.createObjectURL(file);box.innerHTML='<img src="'+url+'" alt="Selected player photo">';
});
async function uploadStorageWithRetry(bucket,path,file,options={}){
 let lastError=null;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const result=await db.storage.from(bucket).upload(path,file,{...options,upsert:attempt>0?true:!!options.upsert});
   if(!result.error)return result;
   lastError=result.error;
   if(!/failed to fetch|network|load failed|timeout/i.test(String(result.error.message||""))||attempt===2)return result;
  }catch(error){
   lastError=error;
   if(!/failed to fetch|network|load failed|timeout/i.test(String(error?.message||error))||attempt===2)throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));
 }
 return {data:null,error:lastError};
}
async function submitTournamentRegistration(){
 const tournamentId=$("trTournament")?.value,name=$("trName")?.value.trim(),eid=$("trEid")?.value.trim(),device=$("trDevice")?.value.trim(),club=$("trClub")?.value.trim(),file=$("trPhoto")?.files?.[0];
 if(!tournamentId)return msg("চলমান Tournament নির্বাচন করুন।","error");
 if(!name||!eid||!device)return msg("Player Name, eFootball ID ও Device পূরণ করুন।","error");
 if(!file)return msg("Player Photo Upload করুন।","error");
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)return msg("JPG, PNG বা WEBP ছবি দিন (সর্বোচ্চ 8MB)।","error");
 const tournament=tournaments.find(t=>String(t.id)===String(tournamentId));
 if(!tournament||!["registration open","live"].includes(String(tournament.status||"").trim().toLowerCase()))return msg("এই Tournament-এ এখন Registration নেওয়া হচ্ছে না।","error");
 const auction=String(tournament.type||"").trim().toLowerCase()==="auction",status=auction?"pending":"approved";
 const btn=$("trSubmitBtn");btn.disabled=true;btn.textContent="Submitting...";
 const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
 const guestId=(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));
 const path=me?me.id+"/tournament-"+tournament.id+"-"+Date.now()+"."+ext:"guest-registrations/"+guestId+"."+ext;
 try{
  const oldResult=await db.from("tournament_participants").select("id,status").eq("tournament_id",tournament.id).eq("status","approved").ilike("efootball_id",eid).limit(1).maybeSingle();
  if(oldResult.error)throw oldResult.error;
  const old=oldResult.data;
  if(old)throw new Error("এই eFootball ID-এর Registration ইতোমধ্যে Approved Player List-এ আছে। একই Tournament-এ আবার Registration করা যাবে না।");
  const upload=await uploadStorageWithRetry("avatars",path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
  if(upload.error)throw new Error("Photo Upload হয়নি: "+upload.error.message);
  const payload={tournament_id:tournament.id,profile_id:me?me.id:null,team_id:null,status,player_name:name,efootball_id:eid,device,club_name:club||null,photo_path:path};
  const save=await db.from("tournament_participants").insert(payload).select("id").single();
  if(save.error)throw save.error;
  const registrationId=save.data?.id;
  $("trPhoto").value="";$("trPhotoPreview").innerHTML="<span>Player Photo Preview</span>";
  msg(auction?"Auction Tournament Registration Admin Approval-এর জন্য পাঠানো হয়েছে।":"Tournament Registration Confirm হয়েছে।","success");
  if(!me&&registrationId)await downloadTournamentRegistrationCard(registrationId);
  await loadAll();
 }catch(error){console.error("Tournament registration failed:",error);const duplicate=error?.code==="23505"||/duplicate key|unique constraint/i.test(String(error?.message||""));msg(duplicate?"এই eFootball ID দিয়ে এই Tournament-এ আগেই Registration Submit করা হয়েছে। দ্বিতীয়বার Registration করা যাবে না।":"Registration Submit হয়নি: "+(error?.message||String(error)),"error");}
 finally{btn.disabled=false;btn.textContent="Submit Tournament Registration";}
}
async function downloadTournamentRegistrationCard(id){
 const {data:r,error}=await db.from("tournament_participants").select("*,tournament:tournaments(name,type,season)").eq("id",id).maybeSingle();
 if(error||!r)return msg("Registration Card পাওয়া যায়নি।","error");
 const photoUrl=r.photo_path?db.storage.from("avatars").getPublicUrl(r.photo_path).data.publicUrl:null,logoUrl="https://bzjecjlevbcrjgwkbadi.supabase.co/storage/v1/object/public/site-assets/branding/aos-logo";
 const loadImage=url=>new Promise((resolve,reject)=>{if(!url)return reject(new Error("Image URL missing"));const im=new Image();im.crossOrigin="anonymous";im.onload=()=>resolve(im);im.onerror=()=>reject(new Error("Image load failed"));im.src=url;});
 const rr=(c,x,y,w,h,rad,fill,stroke="#b99438",lw=2)=>{c.beginPath();c.roundRect(x,y,w,h,rad);c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke();}};
 const text=(c,value,x,y,max,font,color,align="left")=>{let t=String(value??"—");c.font=font;c.fillStyle=color;c.textAlign=align;while(c.measureText(t).width>max&&t.length>4)t=t.slice(0,-2)+"…";c.fillText(t,x,y);c.textAlign="left";};
 try{
  await document.fonts.ready;
  const [photo,logo]=await Promise.all([loadImage(photoUrl),loadImage(logoUrl)]);
  const canvas=document.createElement("canvas");canvas.width=1600;canvas.height=1000;const c=canvas.getContext("2d");
  // Deep emerald stadium-style background with gold light accents.
  const bg=c.createLinearGradient(0,0,1600,1000);bg.addColorStop(0,"#031b10");bg.addColorStop(.38,"#07502d");bg.addColorStop(.72,"#022b19");bg.addColorStop(1,"#00170e");c.fillStyle=bg;c.fillRect(0,0,1600,1000);
  const glow=c.createRadialGradient(1260,470,20,1260,470,700);glow.addColorStop(0,"rgba(63,190,91,.24)");glow.addColorStop(1,"rgba(0,0,0,0)");c.fillStyle=glow;c.fillRect(0,0,1600,1000);
  // Fine decorative grid and diagonal gold framing.
  c.save();c.globalAlpha=.12;c.strokeStyle="#8edc80";c.lineWidth=1;for(let x=0;x<1600;x+=44){c.beginPath();c.moveTo(x,0);c.lineTo(x,1000);c.stroke();}for(let y=0;y<1000;y+=44){c.beginPath();c.moveTo(0,y);c.lineTo(1600,y);c.stroke();}c.restore();
  c.strokeStyle="#e6c35d";c.lineWidth=8;c.beginPath();c.moveTo(0,205);c.lineTo(1600,205);c.moveTo(0,865);c.lineTo(1600,865);c.stroke();
  c.strokeStyle="rgba(255,220,120,.65)";c.lineWidth=3;c.strokeRect(18,18,1564,964);
  // Subtle watermark.
  c.save();c.globalAlpha=.10;c.drawImage(logo,1010,300,480,480);c.restore();
  // Header identity.
  c.save();c.shadowColor="rgba(0,0,0,.5)";c.shadowBlur=20;c.beginPath();c.arc(125,110,88,0,Math.PI*2);c.fillStyle="#fdf9e9";c.fill();c.lineWidth=8;c.strokeStyle="#e6c35d";c.stroke();c.restore();
  const ls=Math.min(148/logo.width,148/logo.height),lw=logo.width*ls,lh=logo.height*ls;c.drawImage(logo,125-lw/2,110-lh/2,lw,lh);
  text(c,"ANCESTOR OF SYLHET",250,95,900,"italic 900 64px Arial","#fffdf3");
  text(c,"PLAY TOGETHER. GROW TOGETHER.",255,145,850,"bold 27px Arial","#f4d46d");
  rr(c,255,160,720,36,8,"#d7aa35",null,0);text(c,"TOURNAMENTS  •  PLAYERS  •  COMMUNITY",615,186,690,"bold 20px Arial","#082416","center");
  text(c,"Not Just a Club,",1510,72,420,"italic 30px Georgia","#fff","right");text(c,"It's a Family",1510,116,420,"italic bold 38px Georgia","#f5d36b","right");
  // Player portrait with double metallic frame.
  rr(c,58,245,490,570,30,"#062b1a","#f1cd62",8);rr(c,75,262,456,536,22,"#f8f6e9","#b78a25",4);
  c.save();c.beginPath();c.roundRect(88,275,430,510,16);c.clip();
  const ratio=Math.max(430/photo.width,510/photo.height),sw=430/ratio,sh=510/ratio,sx=(photo.width-sw)/2,sy=(photo.height-sh)/2;c.drawImage(photo,sx,sy,sw,sh,88,275,430,510);c.restore();
  rr(c,92,735,422,58,10,"#d9a92e","#ffe28a",3);text(c,"AOS REGISTERED PLAYER",303,774,390,"900 30px Arial","#062516","center");
  // Information title and dynamic fields.
  rr(c,590,245,920,66,12,"#d8a92f","#ffe18a",3);text(c,"PLAYER INFORMATION",635,291,820,"italic 900 36px Arial","#062416");
  const field=(y,label,value,icon)=>{rr(c,590,y,920,96,18,"rgba(0,35,20,.78)","#9cce58",2);c.fillStyle="#f2c94f";c.font="bold 31px Arial";c.fillText(icon,615,y+61);text(c,label.toUpperCase(),680,y+34,770,"bold 20px Arial","#f7d45f");text(c,value,680,y+73,770,"bold 31px Arial","#fff");};
  field(330,"Player Name",r.player_name||"AOS Player","●");
  field(440,"Tournament",r.tournament?.name||"Tournament","★");
  field(550,"Season",r.tournament?.season||"—","▦");
  field(660,"eFootball User ID",r.efootball_id||"—","●");
  rr(c,590,775,440,68,14,"rgba(0,35,20,.85)","#d7b64f",2);rr(c,1050,775,460,68,14,"rgba(0,35,20,.85)","#d7b64f",2);
  text(c,"DEVICE",615,803,380,"bold 16px Arial","#f4d36b");text(c,r.device||"—",615,832,390,"bold 24px Arial","#fff");
  text(c,"CLUB",1075,803,400,"bold 16px Arial","#f4d36b");text(c,r.club_name||"—",1075,832,405,"bold 24px Arial","#fff");
  // Trophy illustration.
  c.save();c.translate(1490,565);c.fillStyle="#e8bd45";c.strokeStyle="#ffe58a";c.lineWidth=9;c.beginPath();c.moveTo(-48,-68);c.lineTo(48,-68);c.lineTo(38,15);c.quadraticCurveTo(0,70,-38,15);c.closePath();c.fill();c.stroke();c.beginPath();c.arc(-55,-30,29,-1.2,1.2);c.arc(55,-30,29,1.94,4.34);c.stroke();c.fillRect(-12,48,24,65);c.fillRect(-52,110,104,18);c.restore();
  // Status ribbon reflects the actual registration state.
  const st=String(r.status||"pending").toLowerCase(),approved=st==="approved",rejected=st==="rejected",statusLabel=approved?"APPROVED":rejected?"REJECTED":"PENDING APPROVAL";
  rr(c,60,885,590,70,18,approved?"#075a2d":rejected?"#6a1717":"#765315",approved?"#70e28b":rejected?"#f08b8b":"#f2d27a",3);
  text(c,"REGISTRATION STATUS",92,930,290,"bold 20px Arial","#fff");text(c,statusLabel,365,932,250,"900 27px Arial",approved?"#8cff9c":rejected?"#ffc0c0":"#ffe08a");
  text(c,"ANCESTOR OF SYLHET",1070,929,720,"italic 900 32px Arial","#f6d56f","center");
  text(c,"TOGETHER WE ARE STRONGER",1515,973,500,"italic 22px Georgia","#fff","right");
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw new Error("Card image export failed");
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="AOS-"+String(r.tournament?.season||"Tournament").replace(/[^a-z0-9-]/gi,"-")+"-Player-Card.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }catch(e){console.error("Registration card export:",e);msg("Card তৈরি হয়নি। Player Photo ও AOS Logo লোড হচ্ছে কি না পরীক্ষা করুন।","error");}
}
async function renderTournamentRegistrationApprovals(){
 const box=$("tournamentRegistrationApprovalList");if(!box)return;
 const {data,error}=await db.from("tournament_participants").select("id,tournament_id,profile_id,status,created_at,player_name,efootball_id,device,club_name,photo_path,tournament:tournaments(name,type,season),profile:profiles(display_name)").eq("status","pending").order("created_at",{ascending:true});
 if(error){box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';return;}
 box.innerHTML=(data||[]).map(r=>{
  const photo=r.photo_path?db.storage.from("avatars").getPublicUrl(r.photo_path).data.publicUrl:"";
  return '<article class="item">'+(photo?'<img src="'+esc(photo)+'" alt="Player" style="width:72px;height:72px;object-fit:cover;border-radius:12px">':'')+'<div class="grow"><b>'+esc(r.player_name||r.profile?.display_name||"Player")+'</b><small>'+esc(r.tournament?.name||"Tournament")+' · '+esc(r.tournament?.season||"")+' · '+esc(r.tournament?.type||"")+'</small><small>eFootball ID: '+esc(r.efootball_id||"—")+' · Device: '+esc(r.device||"—")+' · Club: '+esc(r.club_name||"—")+'</small><small>Submitted: '+new Date(r.created_at).toLocaleString()+'</small></div><button class="btn green" onclick="approveTournamentRegistration(&quot;'+r.id+'&quot;)">Approve</button><button class="btn danger" onclick="rejectTournamentRegistration(&quot;'+r.id+'&quot;)">Reject</button></article>';
 }).join("")||'<div class="empty">কোনো Pending Tournament Registration নেই।</div>';
}
async function approveTournamentRegistration(id){
 if(!requireAdmin())return;
 const {data:r,error}=await db.from("tournament_participants").select("*,tournament:tournaments(name,type)").eq("id",id).eq("status","pending").maybeSingle();
 if(error||!r)return msg(error?.message||"Pending Registration পাওয়া যায়নি।","error");
 const upd=await db.from("tournament_participants").update({status:"approved"}).eq("id",id).eq("status","pending");
 if(upd.error)return msg("Approval হয়নি: "+upd.error.message,"error");
 if(String(r.tournament?.type||"").trim().toLowerCase()==="auction"){
  let existsQuery=db.from("auction_players").select("id").eq("tournament_id",r.tournament_id).limit(1);
  existsQuery=r.profile_id?existsQuery.eq("profile_id",r.profile_id):existsQuery.ilike("efootball_id",r.efootball_id||"");
  const exists=await existsQuery.maybeSingle();
  if(exists.error)return msg("Registration Approved, কিন্তু Auction Pool check হয়নি: "+exists.error.message,"error");
  if(!exists.data){
   const add=await db.from("auction_players").insert({profile_id:r.profile_id||null,tournament_id:r.tournament_id,player_name:r.player_name,efootball_id:r.efootball_id,device:r.device,club_name:r.club_name,photo_path:r.photo_path,base_price:0,status:"available",registration_source:"player_registration",registration_photo_path:r.photo_path});
   if(add.error){await db.from("tournament_participants").update({status:"pending"}).eq("id",id);return msg("Auction Pool-এ যোগ হয়নি; Approval Pending-এ ফেরত নেওয়া হয়েছে: "+add.error.message,"error");}
  }
 }
 msg("Registration Approved হয়েছে।"+(String(r.tournament?.type||"").toLowerCase()==="auction"?" Player Auction Pool-এ যুক্ত হয়েছে।":""),"success");
 await loadAll();await renderTournamentRegistrationApprovals();
}
async function rejectTournamentRegistration(id){
 if(!requireAdmin())return;
 const {error}=await db.from("tournament_participants").update({status:"rejected"}).eq("id",id).eq("status","pending");
 if(error)return msg("Reject হয়নি: "+error.message,"error");
 msg("Tournament Registration Reject করা হয়েছে। Player আবার আবেদন করতে পারবে।","success");
 await loadAll();await renderTournamentRegistrationApprovals();
}

async function createTournament(){if(!requireAdmin())return;let x={name:$("tName").value.trim(),type:$("tType").value,season:$("tSeason").value,entry_fee:Number($("tFee").value||0),max_participants:Number($("tMax").value||16),status:$("tStatus").value,created_by:me.id};if(!x.name)return msg("Tournament name দিন।","error");let r=await db.from("tournaments").insert(x);if(r.error)return msg(r.error.message,"error");msg("Tournament তৈরি হয়েছে।","success");await loadAll()}
async function createTeam() {
  if (!requireAdmin()) return;

  const tournamentId = $("teamTournament").value;
  const name = $("teamName").value.trim();
  const captainId = $("captainId").value.trim() || null;

  if (!tournamentId) {
    return msg("Tournament নির্বাচন করুন।", "error");
  }

  if (!name) {
    return msg("Team Name দিন।", "error");
  }

  // এই Tournament-এ একই নামে Team আছে কি না যাচাই
  const { data: assigned, error: checkError } = await db
    .from("tournament_teams")
    .select("team:teams!inner(name)")
    .eq("tournament_id", tournamentId);

  if (checkError) return msg(checkError.message, "error");

  const duplicate = (assigned || []).some(row =>
    String(row.team?.name || "").trim().toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    return msg("এই Tournament-এ এই Team Name আগে থেকেই আছে।", "error");
  }

  // নতুন Team তৈরি
  const { data: team, error } = await db
    .from("teams")
    .insert({
      name,
      captain_id: captainId
    })
    .select("id")
    .single();

  if (error) return msg(error.message, "error");

  // Tournament-এর সঙ্গে Team যুক্ত
  const { error: assignError } = await db
    .from("tournament_teams")
    .insert({
      tournament_id: tournamentId,
      team_id: team.id
    });

  if (assignError) {
    return msg(
      "Team তৈরি হয়েছে, কিন্তু Tournament-এ যুক্ত হয়নি: " + assignError.message,
      "error"
    );
  }

  $("teamName").value = "";
  $("captainId").value = "";

  msg("Team সফলভাবে তৈরি ও Tournament-এ যুক্ত হয়েছে।", "success");

  await loadAll();
}

function setupAuctionTournamentSelect() {
  const profileInput = $("auctionProfile");
  if (!profileInput) return;

  let select = $("auctionTournament");

  if (!select) {
    select = document.createElement("select");
    select.id = "auctionTournament";
    select.className = profileInput.className || "";

    const field = document.createElement("div");
    field.className = "field full";

    const label = document.createElement("label");
    label.textContent = "Auction Tournament";

    field.appendChild(label);
    field.appendChild(select);

    const profileField = profileInput.closest(".field") || profileInput;
    if (profileField.parentElement) {
      profileField.parentElement.insertBefore(field, profileField);
    }

    select.addEventListener("change", async function () {
      auctionTournamentId = this.value;
      if(auctionVoiceJoined)await leaveAuctionVoice();
      await loadAuctionTeams(this.value);
    });
  }

  const previous = auctionTournamentId;
  select.innerHTML =
    '<option value="">Select Auction Tournament</option>' +
    tournaments.map(t =>
      `<option value="${esc(t.id)}">${esc(t.name)}</option>`
    ).join("");

  if (tournaments.some(t => String(t.id) === String(previous))) {
    select.value = previous;
  } else {
    select.value = "";
    auctionTournamentId = "";
    auctionTeams = [];
  }
}

// AUCTION ARENA — IPL STYLE TEAM AUCTION
function setupAuctionArenaTournamentSelect() {
  const list=$("auctionList");
  if(!list)return;
  let liveDashboard=$("auctionLiveDashboard");
  const parent=liveDashboard?.parentElement||list.parentElement;
  if(!parent)return;
  let selectorCard=$("auctionSelectorCard");
  if(!selectorCard){
    selectorCard=document.createElement("div");
    selectorCard.id="auctionSelectorCard";
    selectorCard.className="card";
    selectorCard.style.marginBottom="14px";
    selectorCard.innerHTML='<div class="head" style="margin:0 0 10px"><h3>AOS Auction Arena</h3><span class="pill gold">LIVE AUCTION</span></div><p class="muted">Auction Tournament নির্বাচন করুন।</p><select id="auctionArenaTournament"><option value="">Select Auction Tournament</option></select>';
    parent.insertBefore(selectorCard,liveDashboard||list);
    $("auctionArenaTournament").addEventListener("change",async function(){
      auctionTournamentId=this.value;
      auctionArenaTab=this.value?"manualAuction":"control";
      if(auctionVoiceJoined)await leaveAuctionVoice();
      await loadAuctionTeams(this.value);
    });
  }
  let tabs=$("auctionManagementTabs");
  if(!tabs){
    tabs=document.createElement("div");
    tabs.id="auctionManagementTabs";
    tabs.className="apf-tabs auction-arena-main-tabs";
    tabs.style.margin="10px 0 14px";
    tabs.innerHTML='<button class="auction-dashboard-tab" data-tab="live" onclick="setAuctionArenaTab(this.dataset.tab)">📡 LIVE AUCTION DASHBOARD</button><button data-tab="manualAuction" onclick="setAuctionArenaTab(this.dataset.tab)">🧾 Custom Auction Sheet</button><button data-tab="approvedPlayers" onclick="setAuctionArenaTab(this.dataset.tab)">✅ Approved Players</button><button data-tab="control" onclick="setAuctionArenaTab(this.dataset.tab)">⚙️ Auction Control Center</button><button data-tab="teams" onclick="setAuctionArenaTab(this.dataset.tab)">👥 Captain / Manager & Team Budget Setup</button><button data-tab="squads" onclick="setAuctionArenaTab(this.dataset.tab)">🏆 Teams, Budgets & Squads</button><button data-tab="ranking" onclick="setAuctionArenaTab(this.dataset.tab)">📊 Player Auction Ranking</button><button data-tab="playerSquads" onclick="setAuctionArenaTab(this.dataset.tab)">👥 Team Squads</button><button data-tab="draw" onclick="setAuctionArenaTab(this.dataset.tab)">🎯 Fixture Draw</button><button data-tab="liveMatches" onclick="setAuctionArenaTab(this.dataset.tab)">🔴 Live Matches</button><button data-tab="results" onclick="setAuctionArenaTab(this.dataset.tab)">📋 Results & Review</button>';
  }
  const makePanel=(id)=>{let el=$(id);if(!el){el=document.createElement("div");el.id=id;el.className="card";el.style.marginBottom="14px";}return el;};
  const panel=makePanel("auctionControlPanel");
  const manualPanel=makePanel("auctionManualSheetPanel");
  const setupPanel=makePanel("auctionTeamSetupPanel");
  const publicPanel=makePanel("auctionTeamsPublic");
  const rankingPanel=makePanel("auctionRankingPanel");
  const matchPanel=makePanel("auctionMatchCenter");
  const chatPanel=makePanel("auctionChatPanel");const approvedPanel=makePanel("auctionApprovedPlayersPanel");const lotPanel=makePanel("auctionLiveLotPanel");
  if(!liveDashboard){
    liveDashboard=document.createElement("div");
    liveDashboard.id="auctionLiveDashboard";
    liveDashboard.className="card";
    liveDashboard.style.marginBottom="14px";
    liveDashboard.innerHTML='<div class="head"><h2>📡 Live Auction Dashboard</h2><span class="pill gold">LIVE ARENA</span></div>';
    parent.insertBefore(liveDashboard,list);
  }
  [selectorCard,tabs,manualPanel,approvedPanel,panel,setupPanel,publicPanel,rankingPanel,matchPanel,chatPanel].forEach(el=>{
    if(el.parentElement!==parent||el.nextElementSibling!==liveDashboard)parent.insertBefore(el,liveDashboard);
  });
  if(list.parentElement!==liveDashboard)liveDashboard.appendChild(list);
  if(lotPanel.parentElement!==liveDashboard)liveDashboard.appendChild(lotPanel);
  const select=$("auctionArenaTournament");
  const auctionOnly=tournaments.filter(t=>String(t.type||"").toLowerCase().includes("auction"));
  select.innerHTML='<option value="">Select Auction Tournament</option>'+auctionOnly.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+' · '+esc(t.season||"")+'</option>').join("");
  if(auctionOnly.some(t=>String(t.id)===String(auctionTournamentId)))select.value=auctionTournamentId;
  else{
    select.value="";
    if(auctionTournamentId){auctionTournamentId="";auctionTeams=[];auctionTournamentSettings=null;auctionTeamSettings=[];auctionRoom=null;}
  }
  tabs.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.tab===auctionArenaTab));
}
function speakAuctionAnnouncement(message,fast=false){
  if(!("speechSynthesis" in window)||!message)return;
  try{
    const synth=window.speechSynthesis;
    synth.cancel();
    const utterance=new SpeechSynthesisUtterance(String(message));
    const voices=synth.getVoices();
    const femaleVoicePattern=/zira|jenny|aria|ava|sara|samantha|victoria|karen|moira|tessa|susan|hazel|female|woman|google.*(us|uk).*english/i;
    const preferred=voices.find(v=>femaleVoicePattern.test(v.name))||voices.find(v=>/^en[-_](US|GB|AU)/i.test(v.lang)&&!/male|david|mark|guy|ryan|daniel/i.test(v.name));
    if(preferred){utterance.voice=preferred;utterance.lang=preferred.lang||"en-US";}
    else utterance.lang="en-US";
    utterance.rate=fast?1.28:0.92;
    utterance.pitch=1.12;
    synth.speak(utterance);
  }catch(e){console.warn("Auction voice announcement:",e);}
}
let auctionLastCallSpokenSecond=null;
let auctionLastAnnouncedPlayer="";
let auctionBidAnnouncementChannel=null;
let auctionBidAnnouncementTournamentId="";
const auctionAnnouncedBidIds=new Set();
function ensureAuctionBidAnnouncements(tournamentId){
 if(!tournamentId||!db)return;
 if(auctionBidAnnouncementChannel&&auctionBidAnnouncementTournamentId===String(tournamentId))return;
 if(auctionBidAnnouncementChannel){db.removeChannel(auctionBidAnnouncementChannel);auctionBidAnnouncementChannel=null;}
 auctionBidAnnouncementTournamentId=String(tournamentId);
 auctionBidAnnouncementChannel=db.channel("aos-auction-bid-voice-"+String(tournamentId))
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"auction_bids"},payload=>{
   const bid=payload.new||{};
   const player=auctionPlayers.find(p=>String(p.id)===String(bid.auction_player_id));
   if(!player||String(player.tournament_id)!==String(tournamentId))return;
   const bidId=String(bid.id||[bid.auction_player_id,bid.team_id,bid.amount,bid.created_at].join(":"));
   if(auctionAnnouncedBidIds.has(bidId))return;
   auctionAnnouncedBidIds.add(bidId);
   if(auctionAnnouncedBidIds.size>150)auctionAnnouncedBidIds.clear();
   const team=auctionTeams.find(t=>String(t.id)===String(bid.team_id))||teams.find(t=>String(t.id)===String(bid.team_id));
   const teamName=team?.name||"A team";
   const playerName=player.profile?.display_name||"the player";
   const amount=Number(bid.amount||0).toLocaleString("en-US");
   speakAuctionAnnouncement(teamName+" bids "+amount+" for "+playerName+".",true);
  })
  .subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Auction bid voice realtime status:",status);});
}

let auctionBidReactionRefreshBusy=false;
function ensureAuctionBidReactionRealtime(tournamentId){
 if(!tournamentId||!db)return;
 if(auctionBidReactionChannel&&auctionBidReactionTournamentId===String(tournamentId))return;
 if(auctionBidReactionChannel){db.removeChannel(auctionBidReactionChannel);auctionBidReactionChannel=null;}
 auctionBidReactionTournamentId=String(tournamentId);
 auctionBidReactionChannel=db.channel("aos-auction-bid-reactions-"+String(tournamentId))
  .on("postgres_changes",{event:"*",schema:"public",table:"auction_bid_reactions"},async()=>{
   if(auctionBidReactionRefreshBusy)return;
   auctionBidReactionRefreshBusy=true;
   try{
    const {data,error}=await db.from("auction_bid_reactions").select("id,bid_id,tournament_id,user_id,reaction,created_at").eq("tournament_id",tournamentId);
    if(!error){auctionBidReactions=data||[];renderAuctionBidReactionBar();}
   }finally{auctionBidReactionRefreshBusy=false;}
  }).subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Auction reaction realtime:",status);});
}
function renderAuctionBidReactionBar(){
 const box=$("auctionBidReactionBar");if(!box)return;
 const currentId=auctionRoom?.current_player_id;
 const bids=auctionBids.filter(b=>String(b.auction_player_id)===String(currentId)).sort((a,b)=>Number(b.amount)-Number(a.amount));
 const top=bids[0];
 if(!top){box.innerHTML='<div class="aos-bid-reactions"><small>প্রথম Bid এলে এখানে React করতে পারবেন।</small></div>';return;}
 const options=["🔥","👏","❤️","😮","😂"];
 box.innerHTML='<div class="aos-bid-reactions"><b>এই Bid-এ React করুন</b><div class="aos-bid-reaction-list">'+options.map(emoji=>{
  const rows=auctionBidReactions.filter(r=>String(r.bid_id)===String(top.id)&&r.reaction===emoji);
  const mine=rows.some(r=>String(r.user_id)===String(me?.id||""));
  return '<button type="button" class="aos-bid-reaction '+(mine?'selected':'')+'" '+(!me?'title="React করতে Login করুন"':'')+' onclick="toggleAuctionBidReaction(\''+top.id+'\',\''+emoji+'\')">'+emoji+' <span>'+rows.length+'</span></button>';
 }).join("")+'</div></div>';
}
async function toggleAuctionBidReaction(bidId,emoji){
 if(!me)return openAuth();
 if(!auctionTournamentId||!bidId)return;
 const existing=auctionBidReactions.find(r=>String(r.bid_id)===String(bidId)&&String(r.user_id)===String(me.id)&&r.reaction===emoji);
 const result=existing
  ?await db.from("auction_bid_reactions").delete().eq("id",existing.id).eq("user_id",me.id)
  :await db.from("auction_bid_reactions").insert({bid_id:bidId,tournament_id:auctionTournamentId,user_id:me.id,reaction:emoji});
 if(result.error)return msg("Reaction দেওয়া যায়নি: "+result.error.message,"error");
 const {data,error}=await db.from("auction_bid_reactions").select("id,bid_id,tournament_id,user_id,reaction,created_at").eq("tournament_id",auctionTournamentId);
 if(error)return msg("Reaction update হয়নি: "+error.message,"error");
 auctionBidReactions=data||[];
 renderAuctionBidReactionBar();
}
async function loadAuctionArenaData(tournamentId) {
  if (!tournamentId) return;
  ensureAuctionBidAnnouncements(tournamentId);
  const [settings,teamSettings,room,chat] = await Promise.all([
    db.from("auction_tournament_settings").select("*").eq("tournament_id",tournamentId).maybeSingle(),
    db.from("auction_team_settings").select("*,team:teams(id,name,logo_url,captain_id)").eq("tournament_id",tournamentId),
    db.from("auction_room_state").select("*").eq("tournament_id",tournamentId).maybeSingle(),
    db.from("auction_chat_messages").select("*,sender:profiles(display_name,avatar_url)").eq("tournament_id",tournamentId).order("created_at",{ascending:false}).limit(40)
  ]);
  auctionTournamentSettings = settings.data || null;
  auctionTeamSettings = teamSettings.data || [];
  auctionRoom = room.data || null;
  if(auctionRoom?.room_status==="live"){
    const stage=Number(auctionRoom.call_stage||0);
    const playerKey=[tournamentId,auctionRoom.current_player_id].join(":");
    if(playerKey!==auctionLastAnnouncedPlayer){
      auctionLastAnnouncedPlayer=playerKey;
      const lot=auctionPlayers.find(p=>String(p.id)===String(auctionRoom.current_player_id));
      const profile=lot?.profile||{};
      speakAuctionAnnouncement("Now on the auction: "+(profile.display_name||"Player")+". Club: "+(profile.club_name||"Club not provided")+". Efootball ID: "+(profile.efootball_id||"not provided")+". Device: "+(profile.device||"not provided")+". Bidding starts now.");
      auctionLastAnnouncedState="";
    }
    const stateKey=[tournamentId,auctionRoom.current_player_id,stage].join(":");
    if(stage>=1&&stage<=3&&stateKey!==auctionLastAnnouncedState){
      auctionLastAnnouncedState=stateKey;
      speakAuctionAnnouncement(stage===1?"Going once.":stage===2?"Going twice.":"Third call.");
    }else if(stage===4&&stateKey!==auctionLastAnnouncedState){
      auctionLastAnnouncedState=stateKey;
      speakAuctionAnnouncement("Last call. Ten seconds remaining.");
      auctionLastCallSpokenSecond=10;
    }
  }else{auctionLastAnnouncedPlayer="";auctionLastAnnouncedState="";}
  auctionChatMessages = (chat.data || []).reverse();
  const reactions=await db.from("auction_bid_reactions").select("id,bid_id,tournament_id,user_id,reaction,created_at").eq("tournament_id",tournamentId);
  if(reactions.error)console.warn("Auction bid reactions:",reactions.error.message);
  else auctionBidReactions=reactions.data||[];
  ensureAuctionBidReactionRealtime(tournamentId);
  if (settings.error) console.warn("Auction settings:",settings.error.message);
  if (teamSettings.error) console.warn("Auction team settings:",teamSettings.error.message);
  if (room.error) console.warn("Auction room:",room.error.message);
  if (chat.error) console.warn("Auction chat:",chat.error.message);
}

function isAuctionTeamOfficial(profileId,tournamentId){
 if(!profileId||!tournamentId)return false;
 return (auctionTeamSettings||[]).some(x=>String(x.tournament_id)===String(tournamentId)&&(String(x.captain_id||"")===String(profileId)||String(x.manager_id||"")===String(profileId)));
}
function auctionEligiblePlayers(tournamentId){
 const approved=auctionApprovedRegistrations||[];
 return auctionPlayers.filter(p=>{
  if(String(p.tournament_id)!==String(tournamentId))return false;
  const pid=String(p.profile_id||p.profile?.id||"");
  const eid=String(p.efootball_id||p.profile?.efootball_id||"").trim().toLowerCase();
  const isApproved=approved.some(r=>{
   if(String(r.tournament_id)!==String(tournamentId))return false;
   if(pid&&r.profile_id&&String(r.profile_id)===pid)return true;
   const rid=String(r.efootball_id||r.profile?.efootball_id||"").trim().toLowerCase();
   return !!eid&&!!rid&&eid===rid;
  });
  return isApproved&&!isAuctionTeamOfficial(p.profile_id||p.profile?.id,tournamentId);
 });
}

async function loadAuctionTeams(tournamentId, shouldRender=true) {
  auctionTeams = [];
  if (!tournamentId) {
    auctionTournamentSettings=null;auctionTeamSettings=[];auctionRoom=null;auctionChatMessages=[];
    if (shouldRender) render();
    return;
  }
  const { data, error } = await db.from("tournament_teams")
    .select("team_id, team:teams(id,name,budget,logo_url,captain_id)")
    .eq("tournament_id", tournamentId);
  if (error) {
    console.error("Auction Team Load Error:", error);
    msg("Auction Team Load Error: " + error.message, "error");
  } else {
    auctionTeams = (data || []).map(row => row.team).filter(team => team && team.id);
  }
  // Independent panels load in parallel so the approved list is not delayed.
  const loads=[loadAuctionArenaData(tournamentId),loadAuctionPlayerFixtures(tournamentId),loadAuctionApprovedPlayers(tournamentId),loadManualAuctionAllocations(tournamentId)];
  await Promise.all(loads);
  if (shouldRender) render();
}

async function saveAuctionTournamentSettings() {
  if (!requireAuctionAdmin()) return;
  if (!auctionTournamentId) return msg("Auction Tournament নির্বাচন করুন।","error");
  const payload={
    tournament_id:auctionTournamentId,
    base_price:Number($("auctionBasePrice")?.value||100),
    initial_budget:Number($("auctionInitialBudget")?.value||10000),
    min_increment:Number($("auctionMinIncrement")?.value||100),
    max_squad_size:Number($("auctionMaxSquad")?.value||10),
    updated_at:new Date().toISOString()
  };
  if(payload.base_price<0||payload.initial_budget<0||payload.min_increment<=0||payload.max_squad_size<1||payload.max_squad_size>10) return msg("সঠিক Auction Settings দিন।","error");
  const {error}=await db.from("auction_tournament_settings").upsert(payload,{onConflict:"tournament_id"});
  if(error)return msg("Auction Settings Save হয়নি: "+error.message,"error");
  await loadAuctionTeams(auctionTournamentId);
  msg("Auction Tournament Settings Save হয়েছে।","success");
}

async function configureAuctionTeam(teamId) {
  if (!requireAuctionAdmin()) return;
  const budget=Number($("auctionBudget-"+teamId)?.value||0);
  const captainId=$("auctionCaptain-"+teamId)?.value||null;
  const managerId=$("auctionManager-"+teamId)?.value||null;
  const {error}=await db.rpc("aos_configure_auction_team_names",{
    p_tournament_id:auctionTournamentId,p_team_id:teamId,p_budget:budget,p_captain_name:captainId,p_manager_name:managerId
  });
  if(error)return msg("Team Auction Access Save হয়নি: "+error.message,"error");
  await loadAuctionTeams(auctionTournamentId);
  msg("Team Budget ও Captain/Manager Access Save হয়েছে।","success");
}

async function startAuctionLot() {
  if (!requireAuctionAdmin()) return;
  const playerId=$("auctionLotSelect")?.value;
  if(!playerId)return msg("Auction Player নির্বাচন করুন।","error");
  const {error}=await db.rpc("aos_set_auction_current_player",{p_tournament_id:auctionTournamentId,p_auction_player_id:playerId});
  if(error)return msg("Auction Lot Start হয়নি: "+error.message,"error");
  await loadAuctionTeams(auctionTournamentId);
  msg("নতুন Auction Lot Live হয়েছে।","success");
}

async function setAuctionRoomStatus(status) {
  if (!requireAdmin()) return;
  const {error}=await db.rpc("aos_set_auction_room_status",{p_tournament_id:auctionTournamentId,p_status:status});
  if(error)return msg(error.message,"error");
  await loadAuctionTeams(auctionTournamentId);
}

async function markAuctionUnsold(playerId) {
  if (!requireAdmin()) return;
  if (!confirm("এই Player-কে Unsold হিসেবে চিহ্নিত করবেন?")) return;
  const {error}=await db.rpc("aos_mark_auction_unsold",{p_auction_player_id:playerId});
  if(error)return msg("Unsold করা যায়নি: "+error.message,"error");
  await loadAll();
  if(auctionTournamentId)await loadAuctionTeams(auctionTournamentId);
  msg("Player Unsold হিসেবে Save হয়েছে।","success");
}

async function advanceAuctionCall() {
  if(auctionCallAdvancing||!me||!auctionTournamentId||!auctionRoom||auctionRoom.room_status!=="live"||!auctionRoom.call_deadline)return;
  if(Date.now()<new Date(auctionRoom.call_deadline).getTime())return;
  auctionCallAdvancing=true;
  try {
    const {data,error}=await db.rpc("aos_advance_auction_call",{p_tournament_id:auctionTournamentId});
    if(error)console.warn("Auction auto call:",error.message);
    else if(Number(data)===5||Number(data)===6){
      const sold=Number(data)===5;
      const finishedPlayer=auctionPlayers.find(p=>String(p.id)===String(auctionRoom?.current_player_id));
      const finishedName=finishedPlayer?.profile?.display_name||"Player";
      await loadAll();
      if(auctionTournamentId)await loadAuctionTeams(auctionTournamentId,false);
      const updatedPlayer=auctionPlayers.find(p=>String(p.id)===String(finishedPlayer?.id));
      const soldTeam=updatedPlayer?.team?.name||auctionTeams.find(t=>String(t.id)===String(updatedPlayer?.team_id))?.name||"winning team";
      speakAuctionAnnouncement(sold?"Sold! "+finishedName+" is sold to "+soldTeam+".":"Unsold! "+finishedName+" remains unsold.");
      auctionLastAnnouncedState="";
      render();
      msg(sold?"⏱️ Last Call শেষ! "+finishedName+" SOLD হয়েছে — "+soldTeam+".":"⏱️ Last Call শেষ! "+finishedName+" UNSOLD হয়েছে।",sold?"success":"notice");
    }else if(Number(data)>=0){await loadAuctionArenaData(auctionTournamentId);render();}
  } finally { auctionCallAdvancing=false; }
}

function startAuctionCallTicker() {
  if(auctionCallTimer)clearInterval(auctionCallTimer);
  if(!me||!auctionRoom||auctionRoom.room_status!=="live"||!auctionRoom.call_deadline){auctionCallTimer=null;return;}
  const tick=()=>{
    if(auctionRoom?.room_status==="live"&&Number(auctionRoom.call_stage)===4&&auctionRoom.call_deadline){
      const left=Math.max(0,Math.ceil((new Date(auctionRoom.call_deadline).getTime()-Date.now())/1000));
      const timer=$("auctionLastCallCountdown");
      if(timer)timer.textContent=String(left);
      if(left>0&&left<=10&&left!==auctionLastCallSpokenSecond){
        auctionLastCallSpokenSecond=left;
        speakAuctionAnnouncement(String(left));
      }
    }else{auctionLastCallSpokenSecond=null;}
    advanceAuctionCall();
  };
  tick();
  auctionCallTimer=setInterval(tick,250);
}

async function sendAuctionChatMessage() {
  if(!me)return openAuth();
  const input=$("auctionChatInput"),message=(input?.value||"").trim();
  if(!message||!auctionTournamentId)return;
  const {error}=await db.from("auction_chat_messages").insert({tournament_id:auctionTournamentId,sender_id:me.id,message});
  if(error)return msg("Chat পাঠানো যায়নি: "+error.message,"error");
  input.value="";
  await loadAuctionArenaData(auctionTournamentId);
  renderAuctionChat();
}


/* Auction-only WebRTC voice room using private Supabase Realtime signaling. */
let auctionVoiceChannel=null,auctionVoiceTournamentId="",auctionVoiceLocalStream=null;
let auctionVoiceJoined=false,auctionVoiceMicMuted=true,auctionVoiceSpeakerMuted=false,auctionVoiceForcedMuted=false;
let auctionVoicePeers={},auctionVoicePresence=[],auctionVoiceRemoteMuteState={},auctionVoiceRemoteMicState={};
function voiceAudioRoot(){
  let root=$("auctionVoiceAudioRoot");
  if(!root){root=document.createElement("div");root.id="auctionVoiceAudioRoot";root.style.display="none";document.body.appendChild(root);}
  return root;
}
async function sendAuctionVoiceSignal(targetId,data){
  if(!auctionVoiceChannel||!auctionVoiceJoined)return;
  await auctionVoiceChannel.send({type:"broadcast",event:"signal",payload:{from:me.id,to:targetId,data}});
}
function closeAuctionVoicePeer(peerId){
  const entry=auctionVoicePeers[peerId];if(!entry)return;
  try{entry.pc.ontrack=null;entry.pc.onicecandidate=null;entry.pc.close();}catch(e){}
  const audio=$("auctionVoiceAudio-"+peerId);if(audio)audio.remove();
  delete auctionVoicePeers[peerId];
}
function createAuctionVoicePeer(peerId){
  if(auctionVoicePeers[peerId])return auctionVoicePeers[peerId];
  const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
  const entry={pc,queuedIce:[]};auctionVoicePeers[peerId]=entry;
  auctionVoiceLocalStream?.getTracks().forEach(track=>pc.addTrack(track,auctionVoiceLocalStream));
  pc.onicecandidate=e=>{if(e.candidate)sendAuctionVoiceSignal(peerId,{type:"ice",candidate:e.candidate.toJSON()});};
  pc.ontrack=e=>{
    let audio=$("auctionVoiceAudio-"+peerId);
    if(!audio){audio=document.createElement("audio");audio.id="auctionVoiceAudio-"+peerId;audio.autoplay=true;audio.playsInline=true;voiceAudioRoot().appendChild(audio);}
    audio.srcObject=e.streams[0];audio.muted=auctionVoiceSpeakerMuted;
    audio.play().catch(()=>msg("অন্যদের Voice শুনতে browser-এর audio permission/একবার screen-এ click প্রয়োজন।","notice"));
  };
  pc.onconnectionstatechange=()=>{renderAuctionVoiceStatus();if(["failed","closed"].includes(pc.connectionState))closeAuctionVoicePeer(peerId);};
  return entry;
}
async function flushAuctionVoiceIce(entry){
  for(const candidate of entry.queuedIce.splice(0)){try{await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(e){console.warn("Voice ICE:",e);}}
}
async function handleAuctionVoiceSignal(message){
  if(!message||(message.to!==me?.id&&message.to!=="*")||!message.from||message.from===me.id)return;
  const peerId=message.from,data=message.data||{};
  if(data.type==="mic-state"){auctionVoiceRemoteMicState[peerId]=!!data.muted;renderAuctionVoiceStatus();return;}
  if(data.type==="remote-mute"||data.type==="remote-unmute"){
    auctionVoiceForcedMuted=data.type==="remote-mute";
    auctionVoiceRemoteMuteState[me.id]=auctionVoiceForcedMuted;
    if(auctionVoiceForcedMuted){auctionVoiceMicMuted=true;auctionVoiceLocalStream?.getAudioTracks().forEach(t=>t.enabled=false);}
    if(auctionVoiceChannel)auctionVoiceChannel.send({type:"broadcast",event:"signal",payload:{from:me.id,to:"*",data:{type:"mic-state",muted:auctionVoiceMicMuted}}});
    renderAuctionVoiceStatus();
    msg(auctionVoiceForcedMuted?"Admin আপনার Mic Mute করেছেন।":"Admin Mic restriction তুলে নিয়েছেন। Mic চালু করতে Unmute চাপুন।","notice");
    return;
  }
  let entry=createAuctionVoicePeer(peerId),pc=entry.pc;
  try{
    if(data.type==="offer"){
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await flushAuctionVoiceIce(entry);
      const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
      await sendAuctionVoiceSignal(peerId,{type:"answer",sdp:pc.localDescription});
    }else if(data.type==="answer"){
      if(!pc.currentRemoteDescription){await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));await flushAuctionVoiceIce(entry);}
    }else if(data.type==="ice"){
      if(pc.remoteDescription)await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      else entry.queuedIce.push(data.candidate);
    }
  }catch(e){console.warn("Auction voice signal:",e);closeAuctionVoicePeer(peerId);}
}
async function connectAuctionVoicePeer(peerId){
  if(!auctionVoiceJoined||!peerId||peerId===me.id||auctionVoicePeers[peerId])return;
  const entry=createAuctionVoicePeer(peerId),pc=entry.pc;
  try{const offer=await pc.createOffer();await pc.setLocalDescription(offer);await sendAuctionVoiceSignal(peerId,{type:"offer",sdp:pc.localDescription});}
  catch(e){console.warn("Voice offer:",e);closeAuctionVoicePeer(peerId);}
}
function syncAuctionVoicePresence(){
  if(!auctionVoiceChannel||!auctionVoiceJoined)return;
  const state=auctionVoiceChannel.presenceState(),list=[];
  Object.values(state).flat().forEach(meta=>{if(meta.user_id&&meta.user_id!==me.id&&!list.some(x=>x.user_id===meta.user_id))list.push(meta);});
  auctionVoicePresence=list;
  list.forEach(meta=>{if(String(me.id)<String(meta.user_id))connectAuctionVoicePeer(meta.user_id);});
  Object.keys(auctionVoicePeers).forEach(id=>{if(!list.some(x=>x.user_id===id))closeAuctionVoicePeer(id);});
  renderAuctionVoiceStatus();
}
function isAuctionVoiceAllowed(){
  const staff=["admin","sub_admin"].includes(String(role).toLowerCase());
  const captain=auctionTeamSettings.some(x=>String(x.tournament_id)===String(auctionTournamentId)&&String(x.captain_id||"")===String(me?.id||""));
  return !!me&&(staff||captain);
}
async function joinAuctionVoice(){
  if(!me)return openAuth();
  if(!auctionTournamentId)return msg("আগে Auction Tournament নির্বাচন করুন।","error");
  if(!isAuctionVoiceAllowed())return msg("Voice Room-এ শুধু Admin এবং নির্ধারিত Team Captain প্রবেশ করতে পারবেন।","error");
  const tournament=tournaments.find(t=>String(t.id)===String(auctionTournamentId));
  if(!tournament||!String(tournament.type||"").toLowerCase().includes("auction"))return msg("Voice Room শুধু Auction Tournament-এর জন্য।","error");
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return msg("এই Browser-এ Voice Chat support করছে না। Chrome/Edge ও HTTPS ব্যবহার করুন।","error");
  if(auctionVoiceJoined&&auctionVoiceTournamentId===auctionTournamentId)return;
  if(auctionRoom?.room_status==="completed")return msg("এই Auction Tournament সম্পন্ন হয়েছে; Voice Room বন্ধ।","error");
  if(auctionVoiceJoined)await leaveAuctionVoice();
  try{
    auctionVoiceLocalStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    auctionVoiceLocalStream.getAudioTracks().forEach(t=>t.enabled=false);
    auctionVoiceMicMuted=true;auctionVoiceForcedMuted=false;auctionVoiceSpeakerMuted=false;auctionVoiceRemoteMuteState={};auctionVoiceRemoteMicState={};
    auctionVoiceTournamentId=auctionTournamentId;
    const channel=db.channel("auction-voice:"+auctionTournamentId,{config:{private:true,presence:{key:me.id},broadcast:{self:false}}});
    auctionVoiceChannel=channel;
    channel.on("broadcast",{event:"signal"},({payload})=>handleAuctionVoiceSignal(payload));
    channel.on("presence",{event:"sync"},()=>syncAuctionVoicePresence());
    channel.on("presence",{event:"join"},()=>syncAuctionVoicePresence());
    channel.on("presence",{event:"leave"},()=>syncAuctionVoicePresence());
    channel.subscribe(async status=>{
      if(status==="SUBSCRIBED"){
        auctionVoiceJoined=true;
        const myProfile=players.find(p=>String(p.id)===String(me.id));
        await channel.track({user_id:me.id,display_name:myProfile?.display_name||me.user_metadata?.display_name||me.email?.split("@")[0]||"AOS Member",role});
        await channel.send({type:"broadcast",event:"signal",payload:{from:me.id,to:"*",data:{type:"mic-state",muted:true}}});
        syncAuctionVoicePresence();renderAuctionVoiceStatus();
      }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){
        msg("Voice Room সংযোগ হয়নি। Supabase Realtime permission পরীক্ষা করুন।","error");
      }
    });
    renderAuctionVoiceStatus();
  }catch(e){
    console.error("Voice join error:",e);
    auctionVoiceLocalStream?.getTracks().forEach(t=>t.stop());auctionVoiceLocalStream=null;auctionVoiceChannel=null;auctionVoiceJoined=false;
    msg(e.name==="NotAllowedError"?"Microphone permission Allow করুন।":"Voice Room চালু হয়নি: "+e.message,"error");
  }
}
function toggleAuctionVoiceMic(){
  if(!auctionVoiceJoined)return;
  if(auctionVoiceForcedMuted)return msg("Admin-এর Mute restriction এখনো চালু আছে।","error");
  auctionVoiceMicMuted=!auctionVoiceMicMuted;
  auctionVoiceLocalStream?.getAudioTracks().forEach(t=>t.enabled=!auctionVoiceMicMuted);
  auctionVoiceChannel?.send({type:"broadcast",event:"signal",payload:{from:me.id,to:"*",data:{type:"mic-state",muted:auctionVoiceMicMuted}}});
  renderAuctionVoiceStatus();
}
function toggleAuctionVoiceSpeaker(){
  auctionVoiceSpeakerMuted=!auctionVoiceSpeakerMuted;
  document.querySelectorAll("#auctionVoiceAudioRoot audio").forEach(a=>{a.muted=auctionVoiceSpeakerMuted;if(!auctionVoiceSpeakerMuted)a.play().catch(()=>{});});
  renderAuctionVoiceStatus();
}
async function adminMuteAuctionVoiceUser(userId,shouldMute){
  if(!["admin","moderator","sub_admin"].includes(String(role).toLowerCase()))return msg("শুধু Admin/Moderator অন্যের Mic Mute করতে পারবেন।","error");
  if(!auctionVoicePresence.some(p=>p.user_id===userId))return;
  auctionVoiceRemoteMuteState[userId]=shouldMute;
  await sendAuctionVoiceSignal(userId,{type:shouldMute?"remote-mute":"remote-unmute"});
  renderAuctionVoiceStatus();
}
function renderAuctionVoiceStatus(){
  const state=$("auctionVoiceState"),controls=$("auctionVoiceControls"),list=$("auctionVoiceParticipants");
  if(state)state.textContent=auctionVoiceJoined?"Connected":"Not Joined";
  if(controls){
    controls.innerHTML=auctionVoiceJoined
      ?'<button class="btn '+(auctionVoiceMicMuted?"light":"green")+'" '+(auctionVoiceForcedMuted?"disabled":"")+' onclick="toggleAuctionVoiceMic()">'+(auctionVoiceForcedMuted?"Admin Muted":auctionVoiceMicMuted?"Unmute Mic":"Mute Mic")+'</button><button class="btn light" onclick="toggleAuctionVoiceSpeaker()">'+(auctionVoiceSpeakerMuted?"Unmute Speaker":"Mute Speaker")+'</button><button class="btn danger" onclick="leaveAuctionVoice()">Leave Voice</button>'
      :(isAuctionVoiceAllowed()?'<button class="btn green" onclick="joinAuctionVoice()">Join Voice Room</button>':'<small class="muted">🔒 Voice Room শুধু Admin ও Team Captain-এর জন্য।</small>');
  }
  if(list){
    const myProfile=players.find(p=>String(p.id)===String(me?.id));
    const people=[...(auctionVoiceJoined?[{user_id:me.id,display_name:myProfile?.display_name||"You",self:true}]:[]),...auctionVoicePresence];
    list.innerHTML=people.map(p=>{
      const muted=p.self?auctionVoiceMicMuted:!!auctionVoiceRemoteMicState[p.user_id];
      const forced=!p.self&&!!auctionVoiceRemoteMuteState[p.user_id];
      const connected=p.self||!!auctionVoicePeers[p.user_id];
      const adminButton=!p.self&&["admin","moderator","sub_admin"].includes(String(role).toLowerCase())
        ?'<button class="btn light" onclick="adminMuteAuctionVoiceUser(\''+p.user_id+'\','+(!forced)+')">'+(forced?"Lift Mute":"Mute Mic")+'</button>':"";
      return '<div class="item" style="padding:8px 10px"><div class="grow"><b>'+esc(p.display_name||"Auction Member")+(p.self?" (You)":"")+'</b><small>'+(connected?"Voice Connected":"Connecting…")+(muted?" · Mic Muted":" · Mic On")+(forced?" · Admin Restricted":"")+'</small></div>'+adminButton+'</div>';
    }).join("")||'<small class="muted">কেউ Voice Room-এ নেই।</small>';
  }
}
async function leaveAuctionVoice(){
  Object.keys(auctionVoicePeers).forEach(closeAuctionVoicePeer);
  auctionVoiceLocalStream?.getTracks().forEach(t=>t.stop());auctionVoiceLocalStream=null;
  if(auctionVoiceChannel){try{await auctionVoiceChannel.untrack();await db.removeChannel(auctionVoiceChannel);}catch(e){}}
  auctionVoiceChannel=null;auctionVoiceJoined=false;auctionVoiceTournamentId="";auctionVoicePresence=[];auctionVoiceRemoteMuteState={};auctionVoiceRemoteMicState={};auctionVoiceMicMuted=true;auctionVoiceForcedMuted=false;
  renderAuctionVoiceStatus();
}

function renderAuctionChat() {
  const panel=$("auctionChatPanel");
  if(!panel)return;
  if(!auctionTournamentId){panel.innerHTML='<h3>Auction Room Chat</h3><div class="empty">Auction Tournament নির্বাচন করুন।</div>';return;}
  const chatRows=auctionChatMessages.map(m=>'<div class="item" style="padding:9px 12px"><div class="grow"><b>'+esc(m.sender?.display_name||"Player")+'</b><small>'+esc(m.message)+'</small></div><small>'+new Date(m.created_at).toLocaleTimeString()+'</small></div>').join("");
  panel.innerHTML='<div class="head" style="margin:0 0 10px"><h3>Auction Room Communication</h3><span class="pill">Text + Voice</span></div><section style="padding:12px;border:1px solid var(--line);border-radius:14px;margin-bottom:14px"><div class="head"><h3>🎙️ Live Voice Room</h3><span id="auctionVoiceState" class="pill gold">Not Joined</span></div><p class="muted">শুধু এই Auction Tournament-এর লগইন করা সদস্যদের জন্য। প্রথমে Join Voice চাপুন, তারপর Mic চালু করুন। Headphone ব্যবহার করলে Echo কম হবে।</p><div id="auctionVoiceControls" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn green" onclick="joinAuctionVoice()">Join Voice Room</button></div><div id="auctionVoiceParticipants" class="list" style="margin-top:10px"><small class="muted">Voice Room-এ এখনো Join করা হয়নি।</small></div></section><div class="head"><h3>Live Text Chat</h3></div><div id="auctionChatMessages" style="max-height:230px;overflow:auto;display:grid;gap:8px;margin-bottom:12px">'+(chatRows||'<div class="empty">এখনো কোনো Chat নেই।</div>')+'</div><div style="display:flex;gap:8px"><input id="auctionChatInput" maxlength="500" placeholder="Auction Room-এ message লিখুন..." style="flex:1;min-width:0"><button class="btn" onclick="sendAuctionChatMessage()">Send</button></div><p class="muted">Voice ও Text Chat শুধু নির্বাচিত Auction Tournament-এর জন্য।</p>';
  const box=$("auctionChatMessages");if(box)box.scrollTop=box.scrollHeight;
  renderAuctionVoiceStatus();
}

function setAuctionArenaTab(tab){
 auctionArenaTab=tab;renderAuctionControlPanel();
 if(tab==="approvedPlayers"&&auctionTournamentId)loadAuctionApprovedPlayers(auctionTournamentId);
}
async function loadAuctionApprovedPlayers(tournamentId){
 const box=$("auctionApprovedPlayersPanel");if(!box)return;
 if(!tournamentId){box.innerHTML='<div class="empty">প্রথমে Auction Tournament নির্বাচন করুন।</div>';return;}
 box.innerHTML='<div class="empty">Approved Player List লোড হচ্ছে...</div>';
 try{
  // Fetch registrations first without an embedded profile join, so a PostgREST
  // relationship/schema-cache issue cannot hide the entire approved list.
  const {data,error}=await db.from("tournament_participants")
   .select("id,tournament_id,profile_id,player_name,efootball_id,device,club_name,photo_path,created_at")
   .eq("tournament_id",tournamentId).eq("status","approved").order("created_at",{ascending:true});
  if(error)throw error;
  const rows=data||[];
  const profileIds=[...new Set(rows.map(x=>x.profile_id).filter(Boolean))];
  let profileMap={};
  if(profileIds.length){
   const {data:profiles,error:profileError}=await db.from("profiles")
    .select("id,display_name,efootball_id,device,club_name,avatar_url,is_active").in("id",profileIds);
   if(profileError)console.warn("Approved player profile details unavailable:",profileError.message);
   else profileMap=Object.fromEntries((profiles||[]).map(p=>[String(p.id),p]));
  }
  auctionApprovedRegistrations=rows.map(p=>({...p,profile:p.profile_id?profileMap[String(p.profile_id)]||null:null}));
  renderAuctionApprovedPlayers();
  renderManualAuctionSheet();
 }catch(error){
  console.error("Approved Players Load Error:",error);
  box.innerHTML='<div class="notice error">Approved Player List লোড হয়নি: '+esc(error.message||String(error))+' <button class="btn light" onclick="loadAuctionApprovedPlayers(auctionTournamentId)">আবার চেষ্টা করুন</button></div>';
 }
}
async function editGuestTournamentParticipant(id){
 if(!requireAuctionAdmin())return;
 const p=auctionApprovedRegistrations.find(x=>String(x.id)===String(id));
 if(!p)return msg("Player Registration পাওয়া যায়নি।","error");
 const name=prompt("Player Name",p.player_name||"");if(name===null)return;
 const eid=prompt("eFootball ID",p.efootball_id||"");if(eid===null)return;
 const device=prompt("Device",p.device||"");if(device===null)return;
 const club=prompt("Club Name",p.club_name||"");if(club===null)return;
 if(!name.trim()||!eid.trim()||!device.trim())return msg("Name, eFootball ID ও Device আবশ্যক।","error");
 const {error}=await db.from("tournament_participants").update({player_name:name.trim(),efootball_id:eid.trim(),device:device.trim(),club_name:club.trim()||null}).eq("id",id).eq("status","approved");
 if(error)return msg("Player তথ্য Update হয়নি: "+error.message,"error");
 await loadAuctionApprovedPlayers(auctionTournamentId);
 msg("Player-এর তথ্য Update হয়েছে।","success");
}
async function changeGuestTournamentPhoto(id){
 if(!requireAuctionAdmin())return;
 const p=auctionApprovedRegistrations.find(x=>String(x.id)===String(id));
 if(!p)return msg("Player Registration পাওয়া যায়নি।","error");
 const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp";
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)return msg("JPG, PNG বা WEBP ছবি দিন (সর্বোচ্চ 8MB)।","error");
  const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
  const path=me.id+"/guest-registration-edit-"+id+"-"+Date.now()+"."+ext;
  const upload=await uploadStorageWithRetry("avatars",path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
  if(upload.error)return msg("Photo Upload হয়নি: "+upload.error.message,"error");
  const {error}=await db.from("tournament_participants").update({photo_path:path}).eq("id",id).eq("status","approved");
  if(error)return msg("Player-এর Photo Update হয়নি: "+error.message,"error");
  await loadAuctionApprovedPlayers(auctionTournamentId);
  msg("Player-এর Photo Update হয়েছে।","success");
 };
 input.click();
}

async function removeApprovedTournamentPlayer(id){
 if(!requireAuctionAdmin())return;
 const p=auctionApprovedRegistrations.find(x=>String(x.id)===String(id));
 if(!p)return msg("Player Registration পাওয়া যায়নি।","error");
 if(!confirm((p.player_name||"এই Player")+"-এর Registration Cancel করবেন? Cancel হলে Approved Player List থেকে চলে যাবে এবং একই eFootball ID দিয়ে আবার Registration করা যাবে।"))return;
 const {error}=await db.from("tournament_participants").update({status:"cancelled",photo_path:null}).eq("id",id).eq("status","approved");
 if(error)return msg("Registration Remove হয়নি: "+error.message,"error");
 if(p.photo_path){const removed=await db.storage.from("avatars").remove([p.photo_path]);if(removed.error)console.warn("Registration photo cleanup failed:",removed.error.message);}
 msg("Registration Cancel হয়েছে। Player Approved List থেকে সরানো হয়েছে; এখন একই eFootball ID দিয়ে আবার Registration করা যাবে।","success");
 await loadAuctionApprovedPlayers(auctionTournamentId);
 await loadAll();
}
function renderAuctionApprovedPlayers(){
 const box=$("auctionApprovedPlayersPanel");if(!box)return;
 const selected=tournaments.find(t=>String(t.id)===String(auctionTournamentId));
 const canEdit=["admin","sub_admin"].includes(String(role).toLowerCase());
 const sortedPlayers=[...auctionApprovedRegistrations].sort((a,b)=>{
  const nameA=String(a.player_name||a.profile?.display_name||"AOS Player").trim();
  const nameB=String(b.player_name||b.profile?.display_name||"AOS Player").trim();
  return nameA.localeCompare(nameB,"en",{sensitivity:"base",numeric:true}) || String(a.efootball_id||"").localeCompare(String(b.efootball_id||""),"en",{sensitivity:"base"});
 });
 const rows=sortedPlayers.map((p,i)=>{
  const photo=p.photo_path?db.storage.from("avatars").getPublicUrl(p.photo_path).data?.publicUrl:(p.profile?.avatar_url||"");
  const detail=(label,value)=>'<div class="approved-player-detail"><span>'+label+'</span><b>'+esc(value||"—")+'</b></div>';
  const edit=!canEdit?"":'<div class="approved-player-actions"><button class="btn light" onclick="editGuestTournamentParticipant(&quot;'+p.id+'&quot;)">✏️ Edit Information</button><button class="btn light" onclick="changeGuestTournamentPhoto(&quot;'+p.id+'&quot;)">📷 Change Photo</button></div>';
  const remove=canEdit?'<button class="btn danger" style="margin-top:8px;width:100%" onclick="removeApprovedTournamentPlayer(&quot;'+p.id+'&quot;)">🗑 Remove Registration</button>':"";
  const searchText=[p.player_name,p.profile?.display_name,p.efootball_id,p.profile?.efootball_id,p.device,p.profile?.device,p.club_name,p.profile?.club_name].filter(Boolean).join(" ").toLocaleLowerCase();
  return '<article class="approved-player-card" data-search="'+esc(searchText)+'"><div class="approved-player-serial">#'+(i+1)+'</div>'+(photo?'<img class="approved-player-photo" src="'+esc(photo)+'" alt="'+esc(p.player_name||p.profile?.display_name||"Player")+'" loading="lazy">':'<div class="approved-player-photo approved-player-no-photo">👤</div>')+'<div class="approved-player-info"><h4>'+esc(p.player_name||p.profile?.display_name||"AOS Player")+'</h4>'+detail("eFootball ID",p.efootball_id||p.profile?.efootball_id)+detail("Device",p.device||p.profile?.device)+detail("Club",p.club_name||p.profile?.club_name)+detail("Registration Date",p.created_at?new Date(p.created_at).toLocaleDateString():"—")+'<span class="pill" style="color:#176b3a;margin-top:8px;display:inline-flex">APPROVED</span>'+edit+remove+'</div></article>';
 }).join("");
 box.innerHTML='<style>.approved-player-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:16px;align-items:stretch}.approved-player-card{position:relative;min-width:0;overflow:hidden;border-radius:16px;padding:12px;background:linear-gradient(160deg,#e7efe2,#dce8d8);border:1px solid #c4d4bd;box-shadow:0 5px 16px #263b2412;display:flex;flex-direction:column;align-items:stretch}.approved-player-serial{position:absolute;z-index:1;top:10px;left:10px;width:38px;height:38px;border-radius:11px;background:#176b3a;color:#fff;font-size:20px;font-weight:900;display:grid;place-items:center;border:2px solid #d7b65d}.approved-player-photo{width:100%;height:230px;object-fit:cover;object-position:center top;border-radius:12px;background:#d2dfce}.approved-player-no-photo{display:grid;place-items:center;font-size:64px}.approved-player-info{padding:12px 3px 2px;display:flex;flex-direction:column;gap:7px;color:#263426}.approved-player-info h4{font-size:19px;line-height:1.25;margin:0 0 3px;color:#174c2b;overflow-wrap:anywhere}.approved-player-detail{display:flex;flex-direction:column;gap:2px;padding:7px 9px;border-radius:8px;background:#f4f7f0}.approved-player-detail span{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#65705e}.approved-player-detail b{font-size:13px;color:#263426;overflow-wrap:anywhere}.approved-player-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.approved-player-actions .btn{flex:1 1 100px;font-size:12px;padding:8px}@media(max-width:480px){.approved-player-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.approved-player-card{padding:8px;border-radius:12px}.approved-player-photo{height:165px}.approved-player-serial{width:30px;height:30px;font-size:16px}.approved-player-info{padding:8px 1px 1px;gap:5px}.approved-player-info h4{font-size:15px}.approved-player-detail{padding:6px}.approved-player-detail b{font-size:11px}}</style><div class="head" style="margin:0 0 12px"><div><h3>✅ Approved Tournament Players</h3><p class="muted">'+esc(selected?.name||"Auction Tournament")+'</p></div><div><span class="pill gold">'+auctionApprovedRegistrations.length+' Players</span> <button class="btn light" onclick="loadAuctionApprovedPlayers(auctionTournamentId)">↻ Refresh</button></div></div><p class="muted">Approved খেলোয়াড়দের বড় ছবি ও বিস্তারিত তথ্য সিরিয়াল অনুযায়ী পাশাপাশি দেখানো হচ্ছে।</p><div style="margin:12px 0"><input id="approvedPlayerSearch" type="search" class="input" placeholder="🔎 Player Name / eFootball ID / Device / Club দিয়ে খুঁজুন..." oninput="filterApprovedPlayers(this.value)" style="width:100%;max-width:520px;padding:12px 14px;border:1px solid #c8d6c2;border-radius:10px;background:#fff;color:#263426"><p id="approvedPlayerSearchStatus" class="muted" style="margin:6px 2px 0;font-size:12px">সব '+auctionApprovedRegistrations.length+' জন Approved Player দেখানো হচ্ছে।</p></div><div id="approvedPlayerNoMatch" class="empty" style="display:none">এই নামে কোনো Approved Player পাওয়া যায়নি।</div><div class="approved-player-grid">'+(rows||'<div class="empty">এখনো কোনো Player Approved হয়নি। Player Registration থেকে আবেদন জমা দিয়ে Admin Approval নিন।</div>')+'</div>';
}
function filterApprovedPlayers(value){
 const box=$("auctionApprovedPlayersPanel");if(!box)return;
 const query=String(value||"").trim().toLocaleLowerCase();
 const cards=[...box.querySelectorAll(".approved-player-card")];
 let shown=0;
 cards.forEach(card=>{
  const match=!query||String(card.dataset.search||"").includes(query);
  card.style.display=match?"":"none";
  if(match)shown++;
 });
 const status=$("approvedPlayerSearchStatus"),empty=$("approvedPlayerNoMatch");
 if(status)status.textContent=query?shown+" জন Player পাওয়া গেছে ("+cards.length+" জনের মধ্যে)।":"সব "+cards.length+" জন Approved Player দেখানো হচ্ছে।";
 if(empty)empty.style.display=cards.length&&shown===0?"block":"none";
}
function renderAuctionControlPanel(){
 const nav=$("auctionManagementTabs"),manualPanel=$("auctionManualSheetPanel"),panel=$("auctionControlPanel"),setupPanel=$("auctionTeamSetupPanel"),teamsPanel=$("auctionTeamsPublic"),rankingPanel=$("auctionRankingPanel"),liveDashboard=$("auctionLiveDashboard"),approvedPanel=$("auctionApprovedPlayersPanel"),matchPanel=$("auctionMatchCenter"),chatPanel=$("auctionChatPanel"),lotPanel=$("auctionLiveLotPanel");
 if(!nav||!manualPanel||!panel||!setupPanel||!teamsPanel||!rankingPanel||!liveDashboard||!approvedPanel||!matchPanel||!chatPanel||!lotPanel)return;
 nav.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.tab===auctionArenaTab));
 if(!auctionTournamentId){
  panel.innerHTML='<div class="empty">Auction Tournament নির্বাচন করলে Auction Control Center দেখা যাবে।</div>';
  setupPanel.innerHTML='<div class="empty">Tournament নির্বাচন করুন।</div>';
  teamsPanel.innerHTML='<div class="empty">Tournament নির্বাচন করুন।</div>';
  rankingPanel.innerHTML='<div class="empty">Tournament নির্বাচন করুন।</div>';
  approvedPanel.innerHTML='<div class="empty">Approved Player List দেখতে Auction Tournament নির্বাচন করুন।</div>';
  $("auctionMatchCenter").innerHTML='<div class="empty">Tournament নির্বাচন করুন।</div>';
  manualPanel.classList.toggle("hidden",auctionArenaTab!=="manualAuction");
  panel.classList.toggle("hidden",auctionArenaTab!=="control");
  setupPanel.classList.toggle("hidden",auctionArenaTab!=="teams");
  teamsPanel.classList.toggle("hidden",auctionArenaTab!=="squads");
  rankingPanel.classList.toggle("hidden",auctionArenaTab!=="ranking");
  approvedPanel.classList.toggle("hidden",auctionArenaTab!=="approvedPlayers");
  $("auctionMatchCenter").classList.toggle("hidden",!["playerSquads","draw","liveMatches","results"].includes(auctionArenaTab));
  $("auctionChatPanel").classList.add("hidden");
  liveDashboard.classList.toggle("hidden",auctionArenaTab!=="live");
  lotPanel.classList.add("hidden");
  renderAuctionChat();return;
 }
 const isAuctionAdmin=["admin","sub_admin"].includes(String(role).toLowerCase());
 const settings=auctionTournamentSettings||{base_price:100,initial_budget:10000,min_increment:100,max_squad_size:10};
 const playerOptions=auctionEligiblePlayers(auctionTournamentId).filter(p=>["available","unsold"].includes(String(p.status||"").toLowerCase())).sort((a,b)=>(a.serial_no||0)-(b.serial_no||0)).map(p=>'<option value="'+p.id+'">'+(p.serial_no?("#"+p.serial_no+" · "):"")+(p.status==="unsold"?"[UNSOLD] · ":"")+esc(auctionPlayerName(p))+'</option>').join("");
 // Display-only names from all approved registrations, including guest registrations.
 const captainManagerCandidates=[...new Map(
  (auctionApprovedRegistrations||[])
   .filter(r=>String(r.tournament_id)===String(auctionTournamentId)&&r.status==="approved")
   .map(r=>{const name=String(r.profile?.display_name||r.player_name||"").trim();return [name.toLocaleLowerCase(),{name}];})
   .filter(([key,p])=>key&&p.name)
 ).values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),"en",{sensitivity:"base"}));
 const nameOptions=selected=>'<option value="">Not Assigned</option>'+captainManagerCandidates.map(p=>'<option value="'+esc(p.name)+'"'+(String(selected||"")===p.name?' selected':'')+'>'+esc(p.name)+'</option>').join("");
 const teamConfig=auctionTeams.map(t=>{
  const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id))||{};
  return '<div class="item" style="display:block"><div style="display:flex;align-items:center;gap:10px">'+(t.logo_url?'<img src="'+esc(t.logo_url)+'" style="width:42px;height:42px;object-fit:contain;border-radius:10px">':'<div class="avatar">🏆</div>')+'<div class="grow"><b>'+esc(t.name)+'</b><small>Remaining Budget: '+Number(cfg.budget_remaining??t.budget??0).toLocaleString()+' pts</small></div></div>'+(isAuctionAdmin?'<div class="form" style="margin-top:12px"><div class="field"><label>Team Budget (Virtual Points)</label><input id="auctionBudget-'+t.id+'" type="number" min="0" value="'+Number(cfg.budget_total??settings.initial_budget)+'"></div><div class="field"><label>Captain</label><select id="auctionCaptain-'+t.id+'">'+profileOptions+'</select></div><div class="field"><label>Manager</label><select id="auctionManager-'+t.id+'">'+profileOptions+'</select></div><div class="field"><button class="btn green" onclick="configureAuctionTeam(\''+t.id+'\')">Save Team Access</button></div></div>':'')+'</div>';
 }).join("");
 const controlContent='<div class="head" style="margin:0 0 12px"><h3>Auction Control Center</h3><span class="pill gold">'+(auctionRoom?.room_status||"SETUP").toUpperCase()+'</span></div>'+(isAuctionAdmin?'<div class="card" style="background:#f8fbff;box-shadow:none;margin-bottom:12px"><h3>Tournament Auction Settings · Main Admin</h3><div class="form"><div class="field"><label>Base Price</label><input id="auctionBasePrice" type="number" min="0" value="'+Number(settings.base_price)+'"></div><div class="field"><label>Each Team Budget (Virtual Points)</label><input id="auctionInitialBudget" type="number" min="0" value="'+Number(settings.initial_budget)+'"></div><div class="field"><label>Minimum Bid Increase</label><input id="auctionMinIncrement" type="number" min="1" value="'+Number(settings.min_increment)+'"></div><div class="field"><label>Maximum Squad Size</label><input id="auctionMaxSquad" type="number" min="1" value="'+Number(settings.max_squad_size)+'"></div><div class="field full"><button class="btn green" onclick="saveAuctionTournamentSettings()">Save Auction Settings</button></div></div></div>':'');
 const budgetCards=auctionTeams.map(t=>{
  const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id))||{};
  const squad=auctionEligiblePlayers(auctionTournamentId).filter(p=>String(p.team_id)===String(t.id)&&p.status==="sold");
  const manualSquad=auctionManualAllocations.filter(p=>String(p.team_id)===String(t.id));
  const squadHtml=squad.map(p=>'<div class="item" style="padding:8px;margin-top:6px">'+(auctionPlayerPhoto(p)?'<img src="'+esc(auctionPlayerPhoto(p))+'" style="width:40px;height:40px;object-fit:cover;border-radius:50%">':'<div class="avatar">👤</div>')+'<div class="grow"><b>'+esc(auctionPlayerName(p))+'</b><small>Live Auction · Sold: '+Number(p.sold_price||0).toLocaleString()+'</small></div></div>').join("");
  const manualHtml=manualSquad.map(p=>{const r=auctionApprovedRegistrations.find(x=>String(x.id)===String(p.participant_id));const photo=r?.photo_path?db.storage.from("avatars").getPublicUrl(r.photo_path).data.publicUrl:(r?.profile?.avatar_url||"");return '<div class="item" style="padding:8px;margin-top:6px">'+(photo?'<img src="'+esc(photo)+'" style="width:40px;height:40px;object-fit:cover;border-radius:50%">':'<div class="avatar">👤</div>')+'<div class="grow"><b>'+esc(p.player_name||r?.player_name||"AOS Player")+'</b><small>Custom Auction · Sold: '+Number(p.sold_price||0).toLocaleString()+'</small></div></div>';}).join("");
  const totalSquad=squad.length+manualSquad.length;
  return '<details class="item" style="display:block"><summary style="cursor:pointer;display:flex;align-items:center;gap:10px">'+(t.logo_url?'<img src="'+esc(t.logo_url)+'" style="width:38px;height:38px;object-fit:contain;border-radius:8px">':'<div class="avatar">🏆</div>')+'<span class="grow"><b>'+esc(t.name)+'</b><small>Budget Left: '+Number(cfg.budget_remaining??t.budget??0).toLocaleString()+' · Players: '+totalSquad+'</small></span></summary><div style="margin-top:12px">'+(squadHtml+manualHtml||'<small class="muted">এখনো কোনো Player কেনা হয়নি।</small>')+'</div></details>';
 }).join("");
 const budgetRank=[...auctionTeamSettings].sort((a,b)=>Number(b.budget_remaining||0)-Number(a.budget_remaining||0)).map((x,i)=>'<div class="item"><b>#'+(i+1)+'</b><div class="grow"><b>'+esc(x.team?.name||"Team")+'</b><small>Budget remaining</small></div><b>'+Number(x.budget_remaining||0).toLocaleString()+' pts</b></div>').join("");
 const soldRanking=auctionEligiblePlayers(auctionTournamentId).filter(p=>p.status==="sold").sort((a,b)=>Number(b.sold_price||0)-Number(a.sold_price||0)).map((p,i)=>{const team=auctionTeams.find(t=>String(t.id)===String(p.team_id));return '<div class="item"><b>#'+(i+1)+'</b>'+(auctionPlayerPhoto(p)?'<img src="'+esc(auctionPlayerPhoto(p))+'" style="width:42px;height:42px;object-fit:cover;border-radius:50%">':'<div class="avatar">👤</div>')+'<div class="grow"><b>'+esc(p.profile?.display_name||"Player")+'</b><small>'+esc(team?.name||"Team")+' · Auction Serial #'+(p.serial_no||"—")+'</small></div><b>'+Number(p.sold_price||0).toLocaleString()+' pts</b></div>';}).join("");
 panel.innerHTML=controlContent;
 const liveLotContent='<div class="head"><h3>External Custom Auction</h3><span class="pill gold">ADMIN MANAGED</span></div><p class="muted">এই Tournament-এর Nilam WhatsApp বা অন্য জায়গায় Customভাবে পরিচালিত হবে। Player Team ও Sold Price যোগ করতে Custom Auction Sheet ব্যবহার করুন।</p>';
 lotPanel.innerHTML=liveLotContent;lotPanel.classList.toggle("hidden",!isAuctionAdmin);
 setupPanel.innerHTML='<div class="head" style="margin:0 0 12px"><h3>Captain / Manager & Team Budget Setup</h3><span class="pill">Admin / Sub Admin</span></div>'+(isAuctionAdmin?'<div class="list">'+(teamConfig||'<div class="empty">আগে Tournament-এ Team যুক্ত করুন।</div>')+'</div>':'<div class="empty">এই সেটিংস শুধু Main Admin ও Sub Admin পরিবর্তন করতে পারবেন।</div>');
 auctionTeams.forEach(t=>{const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id));const c=$("auctionCaptain-"+t.id),m=$("auctionManager-"+t.id);if(c)c.value=cfg?.captain_id||t.captain_id||"";if(m)m.value=cfg?.manager_id||"";});
 teamsPanel.innerHTML='<div class="head" style="margin:0 0 12px"><h3>Teams, Budgets & Squads</h3><span class="pill">'+auctionTeams.length+' Teams</span></div>'+(budgetCards||'<div class="empty">এই Tournament-এ Team নেই।</div>')+'<div class="head"><h3>Team Budget Ranking</h3></div>'+(budgetRank||'<div class="empty">Team Budget এখনো Configure করা হয়নি।</div>');
 rankingPanel.innerHTML='<div class="head" style="margin:0 0 12px"><h3>Player Auction Ranking</h3><span class="pill gold">Highest Sold Price</span></div>'+(soldRanking||'<div class="empty">এখনো কোনো Player Sold হয়নি।</div>');
 manualPanel.classList.toggle("hidden",auctionArenaTab!=="manualAuction");
 panel.classList.toggle("hidden",auctionArenaTab!=="control");
 setupPanel.classList.toggle("hidden",auctionArenaTab!=="teams");
 teamsPanel.classList.toggle("hidden",auctionArenaTab!=="squads");
 rankingPanel.classList.toggle("hidden",auctionArenaTab!=="ranking");
 approvedPanel.classList.toggle("hidden",auctionArenaTab!=="approvedPlayers");
 $("auctionMatchCenter").classList.toggle("hidden",!["playerSquads","draw","liveMatches","results"].includes(auctionArenaTab));
 $("auctionChatPanel").classList.toggle("hidden",auctionArenaTab!=="control");
 liveDashboard.classList.toggle("hidden",auctionArenaTab!=="live");
 renderManualAuctionSheet();renderAuctionMatchCenter();renderAuctionChat();startAuctionCallTicker();
}

async function loadManualAuctionAllocations(tournamentId){
 auctionManualAllocations=[];if(!tournamentId)return;
 const {data,error}=await db.from("aos_manual_auction_allocations").select("id,tournament_id,team_id,player_name,sold_price,participant_id,created_at").eq("tournament_id",tournamentId).order("created_at",{ascending:true});
 if(error){console.warn("Manual auction sheet load:",error.message);msg("Custom Auction Sheet লোড হয়নি: "+error.message,"error");return;}
 auctionManualAllocations=data||[];renderManualAuctionSheet();
}
async function addManualAuctionAllocation(){
 if(!requireAuctionAdmin())return;
 const teamId=$("manualAuctionTeam")?.value,participantId=$("manualAuctionParticipant")?.value,price=Number($("manualAuctionSoldPrice")?.value);
 if(!teamId||!participantId||!Number.isFinite(price)||price<0)return msg("Approved Player, Team এবং সঠিক Sold Price নির্বাচন করুন।","error");
 const button=$("manualAuctionAddBtn");if(button){button.disabled=true;button.textContent="Saving...";}
 const {error}=await db.rpc("aos_add_manual_auction_registration_allocation",{p_tournament_id:auctionTournamentId,p_team_id:teamId,p_participant_id:participantId,p_sold_price:price});
 if(button){button.disabled=false;button.textContent="Add Player to Team";}
 if(error)return msg("Player যোগ হয়নি: "+error.message,"error");
 $("manualAuctionParticipant").value="";$("manualAuctionSoldPrice").value="";
 await Promise.all([loadManualAuctionAllocations(auctionTournamentId),loadAuctionArenaData(auctionTournamentId),loadAll()]);
 msg("নির্বাচিত Approved Player Team-এ যোগ হয়েছে এবং Budget ও Squad আপডেট হয়েছে।","success");
}
async function saveManualAuctionAllocation(id){
 if(!requireAuctionAdmin())return;
 const teamId=$("manualEditTeam-"+id)?.value;
 const price=Number($("manualEditPrice-"+id)?.value);
 if(!teamId||!Number.isFinite(price)||price<0)return msg("সঠিক Team ও Sold Price নির্বাচন করুন।","error");
 const {error}=await db.rpc("aos_update_manual_auction_allocation",{p_allocation_id:id,p_team_id:teamId,p_sold_price:price});
 if(error)return msg("Correction Save হয়নি: "+error.message,"error");
 await Promise.all([loadManualAuctionAllocations(auctionTournamentId),loadAuctionArenaData(auctionTournamentId),loadAll()]);
 msg("Custom Auction Sheet-এর Team ও Price Correction হয়েছে। Budget এবং Squad আপডেট হয়েছে।","success");
}
async function removeManualAuctionAllocation(id){
 if(!requireAuctionAdmin())return;
 if(!confirm("এই Player-কে Sheet থেকে বাদ দিয়ে Team Budget ফেরত দেবেন?"))return;
 const {error}=await db.rpc("aos_remove_manual_auction_allocation",{p_allocation_id:id});
 if(error)return msg("Player বাদ দেওয়া যায়নি: "+error.message,"error");
 await Promise.all([loadManualAuctionAllocations(auctionTournamentId),loadAuctionArenaData(auctionTournamentId),loadAll()]);
 msg("Player বাদ হয়েছে, Budget ফেরত দেওয়া হয়েছে এবং Squad আপডেট হয়েছে।","success");
}
function renderManualAuctionSheet(){
 const box=$("auctionManualSheetPanel");if(!box)return;
 const admin=["admin","sub_admin"].includes(String(role).toLowerCase());
 const rowsByTeam=auctionTeams.map(team=>{const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(team.id))||{};const rows=auctionManualAllocations.filter(x=>String(x.team_id)===String(team.id));const total=rows.reduce((sum,x)=>sum+Number(x.sold_price||0),0);const remaining=Number(cfg.budget_remaining??0);return {team,rows,total,remaining,initial:Number(cfg.budget_total??(remaining+total))};});
 const assignedIds=new Set(auctionManualAllocations.map(x=>String(x.participant_id||"")).filter(Boolean));
 const eligible=auctionApprovedRegistrations.filter(p=>String(p.tournament_id)===String(auctionTournamentId)&&!assignedIds.has(String(p.id)));
 const playerOptions=eligible.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.player_name||p.profile?.display_name||p.efootball_id||"AOS Player")+' · '+esc(p.efootball_id||"No eFootball ID")+'</option>').join("");
 const form=admin?'<div class="card" style="background:#f5f8ef;margin-bottom:14px"><h3>Custom Nilam Entry</h3><div class="form"><div class="field"><label>Approved Registered Player</label><select id="manualAuctionParticipant"><option value="">Player নির্বাচন করুন</option>'+playerOptions+'</select></div><div class="field"><label>Sold Price</label><input id="manualAuctionSoldPrice" type="number" min="0" step="1" placeholder="যে দামে নিয়েছেন"></div><div class="field"><label>Team</label><select id="manualAuctionTeam"><option value="">Team নির্বাচন করুন</option>'+auctionTeams.map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join("")+'</select></div><div class="field"><button id="manualAuctionAddBtn" class="btn green" onclick="addManualAuctionAllocation()" '+(!eligible.length?'disabled':'')+'>Add Player to Team</button></div></div><small class="muted">'+(eligible.length?'শুধু এই Tournament-এর Approved Registration থেকে Player নির্বাচন করুন।':'এই Tournament-এ এখনো কোনো Unassigned Approved Player নেই।')+' Budget স্বয়ংক্রিয়ভাবে হিসাব হবে।</small></div>':'';
 const cards=rowsByTeam.map(x=>'<section class="card" style="margin:10px 0;break-inside:avoid"><div class="head"><h3>'+esc(x.team.name)+'</h3><span class="pill gold">'+x.rows.length+' Players</span></div><div class="item"><span class="grow">Initial Budget</span><b>'+x.initial.toLocaleString()+'</b></div><div class="item"><span class="grow">Total Spent</span><b>'+x.total.toLocaleString()+'</b></div><div class="item"><span class="grow">Remaining Budget</span><b style="color:'+(x.remaining<0?'#b91c1c':'#167044')+'">'+x.remaining.toLocaleString()+'</b></div>'+(x.rows.length?x.rows.map((p,i)=>'<div class="item"><b>#'+(i+1)+'</b><span class="grow">'+esc(p.player_name)+'</span><b>'+Number(p.sold_price).toLocaleString()+'</b>'+(admin?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><select id="manualEditTeam-'+p.id+'" style="max-width:190px">'+auctionTeams.map(t=>'<option value="'+t.id+'" '+(String(t.id)===String(p.team_id)?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select><input id="manualEditPrice-'+p.id+'" type="number" min="0" step="1" value="'+Number(p.sold_price||0)+'" style="max-width:130px"><button class="btn green" onclick="saveManualAuctionAllocation(&quot;'+p.id+'&quot;)">Save Correction</button><button class="btn light" onclick="removeManualAuctionAllocation(&quot;'+p.id+'&quot;)">Remove</button></div>':'')+'</div>').join(""):'<p class="muted">এখনো Player যোগ করা হয়নি।</p>')+'</section>').join("");
 box.innerHTML='<div class="head"><div><h2>🧾 Custom Auction Sheet</h2><p class="muted">WhatsApp বা যেকোনো জায়গায় হওয়া Nilam-এর Official Team & Budget Record</p></div><button class="btn green" onclick="downloadManualAuctionSheet()">⬇ Download One Page</button></div>'+form+'<div id="manualAuctionPrintArea"><div style="text-align:center"><h2>ANCESTOR OF SYLHET</h2><h3>CUSTOM AUCTION • TEAM & BUDGET SHEET</h3><p>'+esc(tournaments.find(t=>String(t.id)===String(auctionTournamentId))?.name||"Auction Tournament")+'</p></div>'+(cards||'<div class="empty">এই Tournament-এ Team যোগ করা হয়নি।</div>')+'</div>';
}
function downloadManualAuctionSheet(){
 const rows=auctionTeams.map(team=>{const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(team.id))||{};const list=auctionManualAllocations.filter(x=>String(x.team_id)===String(team.id));const spent=list.reduce((n,p)=>n+Number(p.sold_price||0),0);const left=Number(cfg.budget_remaining??0);return {team:team.name,initial:Number(cfg.budget_total??left+spent),spent,left,list};});
 const title=tournaments.find(t=>String(t.id)===String(auctionTournamentId))?.name||"Auction Tournament";
 const content='<html><head><title>AOS Custom Auction Sheet</title><style>@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#173b29;margin:0}h1,h2,p{text-align:center;margin:3px}h1{font-size:20px;color:#155333}h2{font-size:13px;color:#98752a}p{font-size:10px;margin-bottom:8px}.teams{display:grid;grid-template-columns:repeat(2,1fr);gap:7px}.team{border:1px solid #b8c8bc;border-radius:6px;padding:7px;break-inside:avoid}.team h3{font-size:12px;margin:0 0 5px;color:#155333}.stats{display:flex;justify-content:space-between;font-size:9px;background:#f1f5ef;padding:4px;margin:2px 0}.player{display:flex;justify-content:space-between;font-size:9px;border-bottom:1px solid #e4e9e4;padding:3px}.foot{text-align:center;font-size:8px;margin-top:6px;color:#667}</style></head><body><h1>ANCESTOR OF SYLHET</h1><h2>CUSTOM AUCTION • OFFICIAL TEAM & BUDGET SHEET</h2><p>'+esc(title)+'</p><div class="teams">'+rows.map(x=>'<div class="team"><h3>'+esc(x.team)+'</h3><div class="stats"><span>Initial: '+x.initial.toLocaleString()+'</span><span>Spent: '+x.spent.toLocaleString()+'</span><b>Left: '+x.left.toLocaleString()+'</b></div>'+(x.list.map((p,i)=>'<div class="player"><span>'+(i+1)+'. '+esc(p.player_name)+'</span><b>'+Number(p.sold_price).toLocaleString()+'</b></div>').join("")||'<div class="player">No players assigned</div>')+'</div>').join("")+'</div><div class="foot">PLAY TOGETHER. GROW TOGETHER. • AOS</div><script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>';
 const win=window.open("","_blank");if(!win)return msg("Popup Block হয়েছে। Browser-এ popup allow করে আবার চেষ্টা করুন।","error");win.document.open();win.document.write(content);win.document.close();
}
async function loadAuctionPlayerFixtures(tournamentId){
  auctionPlayerFixtures=[];auctionPlayerSubmissions=[];
  if(!tournamentId)return;
  const f=await db.from("auction_player_fixtures").select("*").eq("tournament_id",tournamentId).order("round_no").order("created_at");
  if(f.error){console.warn("Auction player fixtures:",f.error.message);return;}
  auctionPlayerFixtures=f.data||[];
  if(auctionPlayerFixtures.length){
    const sub=await db.from("auction_player_result_submissions").select("*").in("fixture_id",auctionPlayerFixtures.map(x=>x.id)).order("created_at",{ascending:false});
    if(!sub.error)auctionPlayerSubmissions=sub.data||[];
  }
}
async function createAuctionPlayerFixture(){
 if(!["admin","sub_admin"].includes(String(role).toLowerCase()))return msg("শুধু Admin/Sub Admin Fixture Generate করতে পারবেন।","error");
 const homeTeam=$("apfHomeTeam")?.value,awayTeam=$("apfAwayTeam")?.value;
 if(!homeTeam||!awayTeam||homeTeam===awayTeam)return msg("দুইটি আলাদা Team নির্বাচন করুন।","error");
 const btn=$("apfGeneratePairFixtures");if(btn){btn.disabled=true;btn.textContent="Generating...";}
 const {data,error}=await db.rpc("aos_generate_auction_player_fixtures_for_teams",{p_tournament_id:auctionTournamentId,p_home_team_id:homeTeam,p_away_team_id:awayTeam});
 if(btn){btn.disabled=false;btn.textContent="⚡ Generate Fixtures";}
 if(error)return msg(error.message,"error");
 await loadAuctionPlayerFixtures(auctionTournamentId);
 auctionMatchTab="draw";renderAuctionMatchCenter();
 msg(Number(data)>0?Number(data)+"টি Player vs Player Fixture তৈরি হয়েছে।":"এই Team Pair-এর সব Fixture আগে থেকেই আছে অথবা Sold Player নেই।","success");
}
function setAuctionPlayerFixtureLive(fixtureId){
 if(!["admin","sub_admin"].includes(String(role).toLowerCase()))return msg("শুধু Admin/Sub Admin Match Live করতে পারবেন।","error");
 db.from("auction_player_fixtures").update({status:"live",updated_at:new Date().toISOString()}).eq("id",fixtureId).eq("status","scheduled")
 .then(async({error})=>{if(error)return msg(error.message,"error");await loadAuctionPlayerFixtures(auctionTournamentId);renderAuctionMatchCenter();msg("Match এখন LIVE।","success");});
}
function submitAuctionPlayerMatchResult(fixtureId){
  if(!me)return openAuth();
  const hs=Number($("apf-h-"+fixtureId)?.value),as=Number($("apf-a-"+fixtureId)?.value),note=$("apf-note-"+fixtureId)?.value||"";
  if(!Number.isInteger(hs)||!Number.isInteger(as)||hs<0||as<0)return msg("সঠিক Score দিন।","error");
  db.rpc("aos_submit_auction_player_result",{p_fixture_id:fixtureId,p_home_score:hs,p_away_score:as,p_note:note})
  .then(async({error})=>{if(error)return msg(error.message,"error");await loadAuctionPlayerFixtures(auctionTournamentId);renderAuctionMatchCenter();msg("Result Admin Review-এর জন্য জমা হয়েছে।","success");});
}
function reviewAuctionPlayerMatchResult(fixtureId,approve){
  if(!["admin","sub_admin"].includes(String(role).toLowerCase()))return msg("শুধু Admin/Sub Admin Result Confirm করতে পারবেন।","error");
  const hs=Number($("apf-review-h-"+fixtureId)?.value),as=Number($("apf-review-a-"+fixtureId)?.value);
  if(approve&&(!Number.isInteger(hs)||!Number.isInteger(as)||hs<0||as<0))return msg("সঠিক Final Score দিন।","error");
  if(!confirm(approve?"এই Score Confirm করে Result Card তৈরি করবেন?":"এই Result Submission Reject করবেন?"))return;
  db.rpc("aos_review_auction_player_result",{p_fixture_id:fixtureId,p_home_score:approve?hs:0,p_away_score:approve?as:0,p_approve:approve})
  .then(async({error})=>{if(error)return msg(error.message,"error");await loadAuctionPlayerFixtures(auctionTournamentId);renderAuctionMatchCenter();msg(approve?"Result Confirm হয়েছে।":"Result Reject হয়েছে।","success");});
}
function auctionMatchCardCanvas(fixtureId){
  const f=auctionPlayerFixtures.find(x=>x.id===fixtureId);if(!f||f.status!=="completed")return Promise.reject(new Error("Confirmed Result পাওয়া যায়নি"));
  const hp=players.find(x=>x.id===f.home_player_id)||{},ap=players.find(x=>x.id===f.away_player_id)||{};
  const ht=auctionTeams.find(x=>x.id===f.home_team_id)||{},at=auctionTeams.find(x=>x.id===f.away_team_id)||{};
  const c=document.createElement("canvas");c.width=1200;c.height=630;const ctx=c.getContext("2d");
  const g=ctx.createLinearGradient(0,0,1200,630);g.addColorStop(0,"#102d22");g.addColorStop(.55,"#1b5138");g.addColorStop(1,"#112b24");ctx.fillStyle=g;ctx.fillRect(0,0,1200,630);
  ctx.strokeStyle="#d8b85a";ctx.lineWidth=5;ctx.strokeRect(24,24,1152,582);
  ctx.fillStyle="#e8cd79";ctx.font="bold 25px Arial";ctx.textAlign="center";ctx.fillText("ANCESTOR OF SYLHET  •  AUCTION PLAYER LEAGUE",600,82);
  ctx.fillStyle="#fff";ctx.font="bold 38px Arial";ctx.fillText("OFFICIAL MATCH RESULT",600,145);
  ctx.fillStyle="#cde5d4";ctx.font="20px Arial";ctx.fillText("ROUND "+f.round_no+"  |  VERIFIED BY AOS ADMIN",600,184);
  ctx.fillStyle="#fff";ctx.font="bold 31px Arial";ctx.textAlign="center";ctx.fillText(ht.name||"HOME TEAM",300,265);ctx.fillText(at.name||"AWAY TEAM",900,265);
  ctx.fillStyle="#f6d66e";ctx.font="bold 82px Arial";ctx.fillText(String(f.home_score),440,390);ctx.fillText(":",600,390);ctx.fillText(String(f.away_score),760,390);
  ctx.fillStyle="#fff";ctx.font="bold 23px Arial";ctx.fillText(hp.display_name||"Player",300,450);ctx.fillText(ap.display_name||"Player",900,450);
  ctx.fillStyle="#d6e5da";ctx.font="18px Arial";ctx.fillText("POINTS  "+f.home_points,300,495);ctx.fillText("POINTS  "+f.away_points,900,495);
  ctx.fillStyle="#f3d77e";ctx.font="bold 20px Arial";ctx.fillText("AOS OFFICIAL RESULT  •  ancestorsofsylhet",600,560);
  return new Promise(resolve=>c.toBlob(b=>b?resolve(b):resolve(Promise.reject(new Error("Card তৈরি করা যায়নি"))),"image/png"));
}
async function downloadAuctionPlayerResultCard(id){
  try{const blob=await auctionMatchCardCanvas(id);const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="AOS-Auction-Result-"+id.slice(0,8)+".png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  catch(e){msg(e.message,"error");}
}
async function shareAuctionPlayerResultCard(id){
  try{const blob=await auctionMatchCardCanvas(id),file=new File([blob],"AOS-Auction-Result.png",{type:"image/png"});if(navigator.canShare?.({files:[file]})&&navigator.share)await navigator.share({files:[file],title:"AOS Auction Match Result"});else{await downloadAuctionPlayerResultCard(id);msg("এই Browser-এ Direct Share নেই, Card Download হয়েছে।","notice");}}
  catch(e){if(e.name!=="AbortError")msg(e.message,"error");}
}
function copyAllAuctionFixtureText(){
 const rows=auctionPlayerFixtures.map((f,i)=>{const hp=players.find(x=>x.id===f.home_player_id)||{},ap=players.find(x=>x.id===f.away_player_id)||{},ht=auctionTeams.find(x=>x.id===f.home_team_id)||{},at=auctionTeams.find(x=>x.id===f.away_team_id)||{};return (i+1)+". "+(ht.name||"HOME TEAM")+" — "+(hp.display_name||"Player")+" vs "+(ap.display_name||"Player")+" — "+(at.name||"AWAY TEAM");});
 const value="ANCESTOR OF SYLHET • AUCTION PLAYER LEAGUE\nGENERATED PLAYER FIXTURES\n\n"+rows.join("\n")+"\n\nAOS OFFICIAL";
 if(!rows.length)return msg("কোনো Fixture নেই।","error");
 const fallback=()=>{const t=document.createElement("textarea");t.value=value;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove();msg("সব Fixture Text Copy হয়েছে।","success");};
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(value).then(()=>msg("সব Fixture Text Copy হয়েছে। Match Group-এ Paste করুন।","success")).catch(fallback);else fallback();
}
function downloadAllAuctionFixturesJpg(){
 const rows=auctionPlayerFixtures;if(!rows.length)return msg("কোনো Fixture নেই।","error");
 const c=document.createElement("canvas"),rowH=94;c.width=1400;c.height=Math.min(12000,260+rows.length*rowH);
 const x=c.getContext("2d");const g=x.createLinearGradient(0,0,1400,c.height);g.addColorStop(0,"#102d22");g.addColorStop(1,"#174b35");x.fillStyle=g;x.fillRect(0,0,c.width,c.height);
 x.strokeStyle="#d8b85a";x.lineWidth=5;x.strokeRect(22,22,1356,c.height-44);x.textAlign="center";
 x.fillStyle="#f1d77b";x.font="bold 30px Arial";x.fillText("ANCESTOR OF SYLHET • AUCTION PLAYER LEAGUE",700,78);
 x.fillStyle="#fff";x.font="bold 42px Arial";x.fillText("PLAYER VS PLAYER FIXTURES",700,140);
 x.fillStyle="#d7eadc";x.font="20px Arial";x.fillText("TOTAL FIXTURES: "+rows.length,700,182);
 rows.forEach((f,i)=>{const y=235+i*rowH;if(y>c.height-45)return;const hp=players.find(p=>p.id===f.home_player_id)||{},ap=players.find(p=>p.id===f.away_player_id)||{},ht=auctionTeams.find(t=>t.id===f.home_team_id)||{},at=auctionTeams.find(t=>t.id===f.away_team_id)||{};x.fillStyle="#ffffff12";x.fillRect(48,y-28,1304,70);x.textAlign="left";x.fillStyle="#f1d77b";x.font="bold 20px Arial";x.fillText("#"+(i+1),70,y+13);x.fillStyle="#fff";x.font="bold 22px Arial";x.fillText((ht.name||"Team")+" · "+(hp.display_name||"Player"),150,y+13);x.textAlign="center";x.fillStyle="#f1d77b";x.font="bold 20px Arial";x.fillText("VS",700,y+13);x.textAlign="right";x.fillStyle="#fff";x.font="bold 22px Arial";x.fillText((ap.display_name||"Player")+" · "+(at.name||"Team"),1330,y+13);});
 const a=document.createElement("a");a.href=c.toDataURL("image/jpeg",.94);a.download="AOS-All-Player-Fixtures.jpg";a.click();
}
function copyAuctionFixtureText(id){
 const f=auctionPlayerFixtures.find(x=>x.id===id);if(!f)return msg("Fixture পাওয়া যায়নি।","error");
 const hp=players.find(x=>x.id===f.home_player_id)||{},ap=players.find(x=>x.id===f.away_player_id)||{},ht=auctionTeams.find(x=>x.id===f.home_team_id)||{},at=auctionTeams.find(x=>x.id===f.away_team_id)||{};
 const value="AOS AUCTION PLAYER LEAGUE\\nROUND "+f.round_no+"\\n\\n"+(ht.name||"HOME TEAM")+"\\n"+(hp.display_name||"Player")+"\\n\\nVS\\n\\n"+(at.name||"AWAY TEAM")+"\\n"+(ap.display_name||"Player")+"\\nANCESTOR OF SYLHET";
 if(navigator.clipboard?.writeText){navigator.clipboard.writeText(value).then(()=>msg("Fixture Text Copy হয়েছে। Match Group-এ Paste করুন।","success")).catch(()=>msg("Copy করা যায়নি।","error"));}
 else{const t=document.createElement("textarea");t.value=value;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove();msg("Fixture Text Copy হয়েছে।","success");}
}
function downloadAuctionFixtureJpg(id){
 const f=auctionPlayerFixtures.find(x=>x.id===id);if(!f)return msg("Fixture পাওয়া যায়নি।","error");
 const hp=players.find(x=>x.id===f.home_player_id)||{},ap=players.find(x=>x.id===f.away_player_id)||{},ht=auctionTeams.find(x=>x.id===f.home_team_id)||{},at=auctionTeams.find(x=>x.id===f.away_team_id)||{};
 const c=document.createElement("canvas");c.width=1200;c.height=630;const x=c.getContext("2d");x.fillStyle="#123b2b";x.fillRect(0,0,1200,630);x.strokeStyle="#d8b85a";x.lineWidth=5;x.strokeRect(24,24,1152,582);x.textAlign="center";
 x.fillStyle="#f1d77b";x.font="bold 28px Arial";x.fillText("ANCESTOR OF SYLHET • AUCTION PLAYER LEAGUE",600,90);x.fillStyle="#fff";x.font="bold 52px Arial";x.fillText("PLAYER VS PLAYER",600,175);x.font="bold 26px Arial";x.fillText("ROUND "+f.round_no,600,225);x.font="bold 38px Arial";x.fillText(ht.name||"HOME TEAM",300,320);x.fillText(at.name||"AWAY TEAM",900,320);x.fillStyle="#f5d66f";x.font="bold 30px Arial";x.fillText("VS",600,365);x.fillStyle="#fff";x.font="bold 29px Arial";x.fillText(hp.display_name||"Player",300,415);x.fillText(ap.display_name||"Player",900,415);x.fillStyle="#f1d77b";x.font="bold 20px Arial";x.fillText("AOS OFFICIAL FIXTURE",600,565);
 const a=document.createElement("a");a.href=c.toDataURL("image/jpeg",.94);a.download="AOS-Fixture-"+id.slice(0,8)+".jpg";a.click();
}

function setAuctionMatchTab(tab){auctionArenaTab=tab;renderAuctionControlPanel();}
function renderAuctionMatchCenter(){
 const root=$("auctionMatchCenter");if(!root)return;
 if(!auctionTournamentId){root.innerHTML='<div class="empty">Auction Tournament নির্বাচন করুন।</div>';return;}
 const isAdmin=["admin","sub_admin"].includes(String(role).toLowerCase());
 const sold=auctionEligiblePlayers(auctionTournamentId).filter(p=>p.status==="sold");
 const squads=auctionTeams.map(t=>{const list=sold.filter(p=>String(p.team_id)===String(t.id)).slice(0,10);return '<details class="apf-squad"><summary>'+(t.logo_url?'<img src="'+esc(t.logo_url)+'">':'🏆')+' <b>'+esc(t.name)+'</b><span>'+list.length+'/10 Players</span></summary><div class="apf-squad-grid">'+(list.map(p=>'<div class="apf-player">'+(auctionPlayerPhoto(p)?'<img src="'+esc(auctionPlayerPhoto(p))+'">':'<span>👤</span>')+'<b>'+esc(p.profile?.display_name||"Player")+'</b><small>'+esc(p.profile?.efootball_id||"")+'</small></div>').join("")||'<small class="muted">Squad এখনো খালি।</small>')+'</div></details>';}).join("");
 const teamOpts='<option value="">Select Team</option>'+auctionTeams.map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join("");
 const matchView=auctionArenaTab==="liveMatches"?"live":auctionArenaTab==="results"?"results":"draw";
 const visibleFixtures=auctionPlayerFixtures.filter(f=>matchView==="live"?f.status==="live":matchView==="results"?["pending_review","completed"].includes(f.status):true);
 const fixtures=visibleFixtures.map(f=>{
  const hp=players.find(p=>p.id===f.home_player_id)||{},ap=players.find(p=>p.id===f.away_player_id)||{},ht=auctionTeams.find(t=>t.id===f.home_team_id)||{},at=auctionTeams.find(t=>t.id===f.away_team_id)||{};
  const subs=auctionPlayerSubmissions.filter(s=>s.fixture_id===f.id);
  const subHtml=subs.map(s=>'<div class="apf-submission"><b>'+esc(auctionTeams.find(t=>t.id===s.team_id)?.name||"Match")+'</b> submitted <strong>'+s.home_score+' - '+s.away_score+'</strong> <span>'+esc(s.status.toUpperCase())+'</span><small>'+esc(s.note||"")+'</small></div>').join("");
  const canSubmit=!!session&&!!me&&String(role).toLowerCase()==="player";
  const liveAction=isAdmin&&f.status==="scheduled"?'<button class="btn green" onclick="setAuctionPlayerFixtureLive(\''+f.id+'\')">Start Live Match</button>':"";
  const entry=["live","pending_review"].includes(f.status)&&canSubmit?'<div class="apf-submit"><div><label>Home Score</label><input id="apf-h-'+f.id+'" type="number" min="0" value="'+(subs[0]?.home_score??"")+'"></div><div><label>Away Score</label><input id="apf-a-'+f.id+'" type="number" min="0" value="'+(subs[0]?.away_score??"")+'"></div><div class="full"><input id="apf-note-'+f.id+'" placeholder="Optional match note" maxlength="300"></div><button class="btn green" onclick="submitAuctionPlayerMatchResult(\''+f.id+'\')">Submit Result</button></div>':"";
  const review=f.status!=="completed"&&isAdmin&&subs.length?'<div class="apf-review"><b>ADMIN REVIEW · Correct Score if needed</b><div><input id="apf-review-h-'+f.id+'" type="number" min="0" value="'+subs[0].home_score+'"><span>:</span><input id="apf-review-a-'+f.id+'" type="number" min="0" value="'+subs[0].away_score+'"></div><button class="btn green" onclick="reviewAuctionPlayerMatchResult(\''+f.id+'\',true)">Approve & Confirm</button><button class="btn light" onclick="reviewAuctionPlayerMatchResult(\''+f.id+'\',false)">Reject</button></div>':"";
  const card=f.status==="completed"?'<div class="apf-card-actions"><button class="btn green" onclick="downloadAuctionPlayerResultCard(\''+f.id+'\')">Download Result Card</button><button class="btn light" onclick="shareAuctionPlayerResultCard(\''+f.id+'\')">Share Card</button></div>':"";
  return '<article class="apf-fixture"><div class="apf-fixture-top"><span>ROUND '+f.round_no+'</span><b class="apf-status '+f.status+'">'+f.status.replace("_"," ").toUpperCase()+'</b></div><div class="apf-versus"><div><b>'+esc(ht.name||"Team")+'</b><small>'+esc(hp.display_name||"Player")+'</small></div><strong>'+(f.home_score??"—")+' : '+(f.away_score??"—")+'</strong><div><b>'+esc(at.name||"Team")+'</b><small>'+esc(ap.display_name||"Player")+'</small></div></div>'+subHtml+liveAction+entry+review+card+'<div class="apf-card-actions"><button class="btn light" onclick="copyAuctionFixtureText(\''+f.id+'\')">Copy Fixture Text</button><button class="btn light" onclick="downloadAuctionFixtureJpg(\''+f.id+'\')">Download Fixture JPG</button></div></article>';
 }).join("");
 const draw=isAdmin?'<div class="apf-draw"><div class="apf-heading"><h3>Admin Fixture Draw</h3><span>PLAYER VS PLAYER</span></div><p class="muted">Home Team ও Away Team নির্বাচন করুন। একটি Team-এর কোনো Player-কে একই Team-এর Player-এর বিপক্ষে দেওয়া হবে না। Generate করলে নির্বাচিত দুই Team-এর Sold Player-দের সব সম্ভাব্য ম্যাচ একসাথে তৈরি হবে।</p><div class="apf-draw-grid"><div><label>Home Team</label><select id="apfHomeTeam" onchange="updateAuctionFixturePlayerOptions(&quot;home&quot;)">'+teamOpts+'</select></div><div><label>Away Team</label><select id="apfAwayTeam" onchange="updateAuctionFixturePlayerOptions(&quot;away&quot;)">'+teamOpts+'</select></div><button id="apfGeneratePairFixtures" class="btn green" disabled onclick="createAuctionPlayerFixture()">⚡ Generate Fixtures</button></div></div>':'';
 const bulk=auctionPlayerFixtures.length?'<div class="apf-card-actions"><button class="btn light" onclick="copyAllAuctionFixtureText()">Copy All Fixtures Text</button><button class="btn light" onclick="downloadAllAuctionFixturesJpg()">Download All Fixtures JPG</button></div>':"";
 const matchTitle=auctionArenaTab==="playerSquads"?"👥 Team Squads":auctionArenaTab==="draw"?"🎯 Fixture Draw":auctionArenaTab==="liveMatches"?"🔴 Live Matches":"📋 Results & Review";
 const body=auctionArenaTab==="playerSquads"?'<div class="apf-squads">'+(squads||'<div class="empty">Team পাওয়া যায়নি।</div>')+'</div>':auctionArenaTab==="draw"?(isAdmin?draw+'<div class="apf-heading"><h3>Generated Fixtures</h3><span class="pill">'+auctionPlayerFixtures.length+' Fixtures</span></div>'+bulk+'<div class="apf-fixtures">'+(fixtures||'<div class="empty">Home Team ও Away Team নির্বাচন করে Generate Fixtures চাপুন।</div>')+'</div>':'<div class="empty">Admin Access প্রয়োজন।</div>'):auctionArenaTab==="liveMatches"?'<div class="apf-heading"><h3>Live Player Matches</h3></div><div class="apf-fixtures">'+(fixtures||'<div class="empty">এখন কোনো Player Match Live নেই।</div>')+'</div>':'<div class="apf-heading"><h3>Result Submission & Admin Review</h3><span class="pill">'+auctionPlayerFixtures.filter(f=>f.status==="completed").length+' Confirmed</span></div><div class="apf-fixtures">'+(fixtures||'<div class="empty">এখনো কোনো Result নেই।</div>')+'</div>';
 root.innerHTML='<div class="apf-heading"><div><h2>'+matchTitle+'</h2><p>Squads · Player Fixture · Live Match · Verified Result</p></div><span class="pill gold">'+auctionPlayerFixtures.length+' Fixtures</span></div>'+body;
 if(isAdmin&&auctionTeams.length&&auctionArenaTab==="draw")updateAuctionFixturePlayerOptions();
}
function updateAuctionFixturePlayerOptions(changed){
 const h=$("apfHomeTeam"),a=$("apfAwayTeam");if(!h||!a)return;
 if(changed==="home"&&h.value&&h.value===a.value)a.value="";
 if(changed==="away"&&a.value&&a.value===h.value)h.value="";
 const home=h.value,away=a.value;
 [...a.options].forEach(o=>{if(o.value)o.disabled=!!home&&o.value===home;});
 [...h.options].forEach(o=>{if(o.value)o.disabled=!!away&&o.value===away;});
 const btn=$("apfGeneratePairFixtures");
 if(btn)btn.disabled=!(home&&away&&home!==away);
}
function setupAuctionRealtime() {
  if(!db||auctionRealtimeChannel)return;
  auctionRealtimeChannel=db.channel("aos-auction-realtime")
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_bids"},async()=>{await loadAll();if(auctionTournamentId)await loadAuctionTeams(auctionTournamentId);})
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_players"},async()=>{await loadAll();if(auctionTournamentId)await loadAuctionTeams(auctionTournamentId);})
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_team_settings"},async()=>{if(auctionTournamentId){await loadAuctionTeams(auctionTournamentId);}})
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_room_state"},async()=>{if(auctionTournamentId){await loadAuctionTeams(auctionTournamentId);}})
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_player_fixtures"},async()=>{if(auctionTournamentId){await loadAuctionPlayerFixtures(auctionTournamentId);renderAuctionMatchCenter();}})
    .on("postgres_changes",{event:"*",schema:"public",table:"auction_player_result_submissions"},async()=>{if(auctionTournamentId){await loadAuctionPlayerFixtures(auctionTournamentId);renderAuctionMatchCenter();}})
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"auction_chat_messages"},async()=>{if(auctionTournamentId){await loadAuctionArenaData(auctionTournamentId);renderAuctionChat();}})
    .subscribe();
}

function setupAuctionProfileSelect() {
  let select = $("auctionProfile");
  if (!select) return;

  // পুরোনো Input-কে Dropdown-এ পরিবর্তন
  if (select.tagName !== "SELECT") {
    const dropdown = document.createElement("select");
    dropdown.id = "auctionProfile";
    dropdown.className = select.className;
    dropdown.style.cssText = select.style.cssText;
    select.replaceWith(dropdown);
    select = dropdown;
  }

  const previousValue = select.value;
  select.innerHTML =
    '<option value="">Select Auction Player</option>' +
    players
      .filter(p => p.id && p.display_name)
      .map(p => `
        <option value="${esc(p.id)}">${esc(p.display_name)}</option>
      `)
      .join("");

  if (players.some(p => String(p.id) === previousValue)) {
    select.value = previousValue;
  }

  const label = select.closest(".field")?.querySelector("label");
  if (label) label.textContent = "Select Player";
}



async function buyPlayer(auctionPlayerId, teamId) {
  if (!requireAdmin()) return;

  if (!teamId) {
    return msg("আগে একটি Team নির্বাচন করুন।", "error");
  }

  if (!auctionTeams.some(team => String(team.id) === String(teamId))) {
    return msg("নির্বাচিত Team এই Tournament-এর নয়। Tournament ও Team আবার নির্বাচন করুন।", "error");
  }

  const player = auctionPlayers.find(
    a => String(a.id) === String(auctionPlayerId)
  );

  if (!player || player.status !== "available") {
    return msg("এই Player আর Available নেই।", "error");
  }

  const highestBid = auctionBids
    .filter(b => String(b.auction_player_id) === String(auctionPlayerId))
    .sort((a, b) => Number(b.amount) - Number(a.amount))[0];

  const minStep=Number(auctionTournamentSettings?.min_increment||100);
  const suggestedPrice = highestBid
    ? Number(highestBid.amount)+minStep
    : Number(player.base_price);

  const priceInput = prompt(
    "Sold Price লিখুন:",
    String(suggestedPrice)
  );

  if (priceInput === null) return;

  const price = Number(priceInput);

  if (!Number.isFinite(price) || price <= 0) {
    return msg("সঠিক Sold Price দিন।", "error");
  }

  if (!confirm("এই Player-কে নির্বাচিত Team-এ Sold করবেন?")) {
    return;
  }

  const { error } = await db.rpc("aos_buy_player", {
    p_auction_player_id: auctionPlayerId,
    p_team_id: teamId,
    p_price: price
  });

  if (error) {
    console.error("Auction Purchase Error:", error);
    return msg(error.message, "error");
  }

  // Add the purchased player to the selected team's squad.
  // Auction purchases are stored separately from the team_members table,
  // which is what the Squad views read from.
  if (!player.profile_id) {
    msg("Player Sold হয়েছে, কিন্তু Auction Player-এর profile_id পাওয়া যায়নি। Squad-এ যোগ করা যায়নি।", "error");
    await loadAll();
    return;
  }

  const { data: existingMember, error: memberCheckError } = await db
    .from("team_members")
    .select("id")
    .eq("team_id", teamId)
    .eq("player_id", player.profile_id)
    .maybeSingle();

  if (memberCheckError) {
    console.error("Squad membership check error:", memberCheckError);
    msg("Player Sold হয়েছে, কিন্তু Squad membership যাচাই করা যায়নি: " + memberCheckError.message, "error");
    await loadAll();
    return;
  }

  if (!existingMember) {
    const { error: squadError } = await db
      .from("team_members")
      .insert({
        team_id: teamId,
        player_id: player.profile_id
      });

    if (squadError) {
      console.error("Add sold player to squad error:", squadError);
      msg("Player Sold হয়েছে, কিন্তু Squad-এ যোগ করা যায়নি: " + squadError.message, "error");
      await loadAll();
      return;
    }
  }

  msg("Player সফলভাবে Sold হয়েছে এবং Team Squad-এ যুক্ত হয়েছে!", "success");

  await loadAll();
}
async function placeBid(auctionPlayerId, teamId) {
  if (!session) {
    return msg("আগে Login করুন।", "error");
  }

  if (!teamId) {
    return msg("আগে একটি Team নির্বাচন করুন।", "error");
  }

  const player = auctionPlayers.find(
    a => String(a.id) === String(auctionPlayerId)
  );

  if (!player || player.status !== "available") {
    return msg("এই Player আর Available নেই।", "error");
  }

  const bids = auctionBids.filter(
    b => String(b.auction_player_id) === String(auctionPlayerId)
  );

  const highestBid = bids.reduce(
    (max, b) => Math.max(max, Number(b.amount)),
    Number(player.base_price)
  );

  const minIncrement=Number(auctionTournamentSettings?.min_increment||100);
  const amountInput = prompt(
    `Current Highest Bid: ${highestBid}\nMinimum Increase: ${minIncrement}\nআপনার Bid Amount লিখুন:`,
    String(highestBid + minIncrement)
  );

  if (amountInput === null) return;

  const amount = Number(amountInput);

  if (!Number.isFinite(amount) || amount <= highestBid) {
    return msg("Highest Bid-এর চেয়ে বেশি Bid দিতে হবে।", "error");
  }

  const { error } = await db.rpc("aos_place_bid", {
    p_auction_player_id: auctionPlayerId,
    p_team_id: teamId,
    p_amount: amount
  });

  if (error) {
    console.error("Auction Bid Error:", error);
    return msg(error.message, "error");
  }

  msg("Bid সফলভাবে জমা হয়েছে!", "success");
  await loadAll();
}

async function generateFixtures() {
  if (!requireAdmin()) return;

  const tid = $("fixtureTournament").value;

  if (!tid) return msg("Tournament নির্বাচন করুন।", "error");

  const { data: assigned, error } = await db
    .from("tournament_teams")
    .select("team_id,team:teams(id,name)")
    .eq("tournament_id", tid);

  if (error) return msg(error.message, "error");

  const selectedTeams = (assigned || [])
    .map(x => x.team)
    .filter(Boolean);

  if (selectedTeams.length < 2) {
    return msg("এই Tournament-এ কমপক্ষে ২টি Team যুক্ত করুন।", "error");
  }

  const { data: oldMatches, error: oldError } = await db
    .from("matches")
    .select("id")
    .eq("tournament_id", tid)
    .eq("stage", "league");

  if (oldError) return msg(oldError.message, "error");

  if (oldMatches?.length) {
    return msg("এই Tournament-এর League Fixture আগে থেকেই তৈরি আছে।", "error");
  }

  const arr = [...selectedTeams];

  if (arr.length % 2 !== 0) arr.push(null);

  const rows = [];
  const totalRounds = arr.length - 1;
  const matchesPerRound = arr.length / 2;

  for (let round = 0; round < totalRounds; round++) {
    for (let i = 0; i < matchesPerRound; i++) {
      const home = arr[i];
      const away = arr[arr.length - 1 - i];

      if (!home || !away) continue;

      rows.push({
        tournament_id: tid,
        home_team_id: home.id,
        away_team_id: away.id,
        round_no: round + 1,
        stage: "league",
        status: "scheduled"
      });
    }

    arr.splice(1, 0, arr.pop());
  }

  const { error: insertError } = await db
    .from("matches")
    .insert(rows);

  if (insertError) return msg(insertError.message, "error");

  msg(`${selectedTeams.length}টি Team-এর ${rows.length}টি Fixture তৈরি হয়েছে।`, "success");

  await loadAll();
}

async function saveResult() {
  if (!requireAdmin()) return;

  const matchId = $("resultMatch").value;
  const homeScore = Number($("homeScore").value);
  const awayScore = Number($("awayScore").value);

  if (!matchId) return msg("একটি Match নির্বাচন করুন।", "error");

  if (
    !Number.isInteger(homeScore) ||
    !Number.isInteger(awayScore) ||
    homeScore < 0 ||
    awayScore < 0
  ) {
    return msg("সঠিক Score দিন।", "error");
  }

  const selectedMatch = matches.find(m => String(m.id) === String(matchId));

  if (!selectedMatch) return msg("Match পাওয়া যায়নি।", "error");

  const isKnockout = selectedMatch.stage === "knockout";

  if (isKnockout && homeScore === awayScore) {
    return msg("Knockout ম্যাচে Draw হতে পারবে না।", "error");
  }

  const winnerId = isKnockout
    ? (homeScore > awayScore
        ? selectedMatch.home_team_id
        : selectedMatch.away_team_id)
    : null;

  if (isKnockout) {
    const { data: laterMatches, error: laterError } = await db
      .from("matches")
      .select("id")
      .eq("tournament_id", selectedMatch.tournament_id)
      .eq("stage", "knockout")
      .gt("round_no", selectedMatch.round_no);

    if (laterError) return msg(laterError.message, "error");

    const { data: existingChampion, error: championError } = await db
      .from("champions")
      .select("id")
      .eq("tournament_id", selectedMatch.tournament_id)
      .maybeSingle();

    if (championError) return msg(championError.message, "error");

    if ((laterMatches && laterMatches.length) || existingChampion) {
      return msg("পরবর্তী রাউন্ড তৈরি হয়েছে। এই Result পরিবর্তন করা যাবে না।", "error");
    }

    // Knockout Result সরাসরি Save
    const { error } = await db
      .from("matches")
      .update({
        home_score: homeScore,
        away_score: awayScore,
        winner_team_id: winnerId,
        status: "completed",
        played_at: new Date().toISOString()
      })
      .eq("id", selectedMatch.id);

    if (error) {
      console.error(error);
      return msg("Winner Save Error: " + error.message, "error");
    }

  } else {
    // League Result আগের RPC দিয়েই Save
    const { error } = await db.rpc("aos_submit_match_result", {
      p_match_id: selectedMatch.id,
      p_home_score: homeScore,
      p_away_score: awayScore
    });

    if (error) {
      console.error(error);
      return msg(error.message, "error");
    }
  }

  msg("Match Result ও Winner সফলভাবে Save হয়েছে।", "success");

  await loadAll();

  if (isKnockout) {
    await advanceKnockout(
      selectedMatch.tournament_id,
      selectedMatch.round_no
    );

    await loadAll();
  }
}

async function makeBracket() {
  if (!requireAdmin()) return;

  const tid = $("bracketTournament").value;

  if (!tid) return msg("Tournament নির্বাচন করুন।", "error");

  const { data: assigned, error } = await db
    .from("tournament_teams")
    .select("team_id,team:teams(id,name)")
    .eq("tournament_id", tid);

  if (error) return msg(error.message, "error");

  const selectedTeams = (assigned || [])
    .map(x => x.team)
    .filter(Boolean);

  if (selectedTeams.length < 2) {
    return msg("কমপক্ষে ২টি Team যুক্ত করুন।", "error");
  }

  const { data: oldMatches, error: matchError } = await db
    .from("matches")
    .select("id")
    .eq("tournament_id", tid)
    .eq("stage", "knockout");

  if (matchError) return msg(matchError.message, "error");

  const { data: oldByes, error: byeCheckError } = await db
    .from("knockout_byes")
    .select("id")
    .eq("tournament_id", tid);

  if (byeCheckError) return msg(byeCheckError.message, "error");

  if (oldMatches?.length || oldByes?.length) {
    return msg("এই Tournament-এর Knockout Bracket আগে থেকেই আছে।", "error");
  }

  const count = selectedTeams.length;

  let bracketSize = 1;
  while (bracketSize < count) bracketSize *= 2;

  const byeCount = bracketSize - count;
  const byeTeams = selectedTeams.slice(0, byeCount);
  const playingTeams = selectedTeams.slice(byeCount);

  const rows = [];

  for (let i = 0; i < playingTeams.length; i += 2) {
    rows.push({
      tournament_id: tid,
      home_team_id: playingTeams[i].id,
      away_team_id: playingTeams[i + 1].id,
      round_no: 100,
      stage: "knockout",
      status: "scheduled"
    });
  }

  if (rows.length) {
    const { error } = await db.from("matches").insert(rows);
    if (error) return msg(error.message, "error");
  }

  if (byeTeams.length) {
    const { error } = await db
      .from("knockout_byes")
      .insert(
        byeTeams.map(team => ({
          tournament_id: tid,
          round_no: 100,
          team_id: team.id
        }))
      );

    if (error) return msg("BYE Error: " + error.message, "error");
  }

  msg(
    `${count}টি Team দিয়ে Knockout তৈরি হয়েছে। BYE: ${byeCount}টি।`,
    "success"
  );

  await loadAll();
}

async function advanceKnockout(tournamentId, roundNo) {
  const { data: currentRound, error } = await db
    .from("matches")
    .select("*")
    .eq("tournament_id", tournamentId)
    .eq("stage", "knockout")
    .eq("round_no", roundNo);

  if (error) return msg(error.message, "error");

  const { data: byeRows, error: byeError } = await db
    .from("knockout_byes")
    .select("*")
    .eq("tournament_id", tournamentId)
    .eq("round_no", roundNo);

  if (byeError) return msg(byeError.message, "error");

  const byes = byeRows || [];
  const playedMatches = currentRound || [];

  if (!playedMatches.length && !byes.length) return;

  // সব Match শেষ হয়েছে কি না
  const allCompleted = playedMatches.every(m =>
    m.status === "completed" && m.winner_team_id
  );

  if (!allCompleted) return;

  // Match Winner + BYE পাওয়া Team
  const entrants = [
    ...playedMatches.map(m => m.winner_team_id),
    ...byes.map(b => b.team_id)
  ];

  const uniqueEntrants = [...new Set(entrants.map(String))];

  if (uniqueEntrants.length !== entrants.length) {
    return msg("একই Team একাধিকবার পাওয়া গেছে।", "error");
  }

  // Final শেষ হলে Champion তৈরি
  if (playedMatches.length === 1 && byes.length === 0) {
    const finalMatch = playedMatches[0];
    const winnerId = finalMatch.winner_team_id;

    const runnerId =
      String(winnerId) === String(finalMatch.home_team_id)
        ? finalMatch.away_team_id
        : finalMatch.home_team_id;

    const { data: teamRows, error: teamError } = await db
      .from("teams")
      .select("id,name")
      .in("id", [winnerId, runnerId]);

    if (teamError) return msg(teamError.message, "error");

    const winner = teamRows.find(t => String(t.id) === String(winnerId));
    const runner = teamRows.find(t => String(t.id) === String(runnerId));

    const tournament = tournaments.find(
      t => String(t.id) === String(tournamentId)
    );

    if (!winner || !runner) {
      return msg("Champion বা Runner-up পাওয়া যায়নি।", "error");
    }

    const { data: existing, error: checkError } = await db
      .from("champions")
      .select("id")
      .eq("tournament_id", tournamentId)
      .maybeSingle();

    if (checkError) return msg(checkError.message, "error");

    if (!existing) {
      const { error: insertError } = await db
        .from("champions")
        .insert({
          tournament_id: tournamentId,
          tournament_name: tournament?.name || "Tournament",
          winner_name: winner.name,
          runner_up: runner.name
        });

      if (insertError) {
        return msg("Champion Save Error: " + insertError.message, "error");
      }
    }

    msg("Champion ও Runner-up তৈরি হয়েছে!", "success");
    return;
  }

  if (uniqueEntrants.length < 2) {
    return msg("পরবর্তী রাউন্ড তৈরির জন্য Team যথেষ্ট নেই।", "error");
  }

  // পরবর্তী রাউন্ড আগে তৈরি হয়েছে কি না
  const nextRoundNo = Number(roundNo) + 1;

  const { data: nextMatches, error: nextError } = await db
    .from("matches")
    .select("id")
    .eq("tournament_id", tournamentId)
    .eq("stage", "knockout")
    .eq("round_no", nextRoundNo);

  if (nextError) return msg(nextError.message, "error");

  const { data: nextByes, error: nextByeError } = await db
    .from("knockout_byes")
    .select("id")
    .eq("tournament_id", tournamentId)
    .eq("round_no", nextRoundNo);

  if (nextByeError) return msg(nextByeError.message, "error");

  if ((nextMatches?.length || 0) + (nextByes?.length || 0)) return;

  const nextRows = [];
  const nextByeRows = [];

  // Team Pairing
  for (let i = 0; i < uniqueEntrants.length; i += 2) {
    if (i + 1 < uniqueEntrants.length) {
      nextRows.push({
        tournament_id: tournamentId,
        home_team_id: uniqueEntrants[i],
        away_team_id: uniqueEntrants[i + 1],
        round_no: nextRoundNo,
        stage: "knockout",
        status: "scheduled"
      });
    } else {
      // বিজোড় Team হলে একটি BYE
      nextByeRows.push({
        tournament_id: tournamentId,
        round_no: nextRoundNo,
        team_id: uniqueEntrants[i]
      });
    }
  }

  if (nextRows.length) {
    const { error: insertError } = await db
      .from("matches")
      .insert(nextRows);

    if (insertError) return msg("Next Round Error: " + insertError.message, "error");
  }

  if (nextByeRows.length) {
    const { error: byeInsertError } = await db
      .from("knockout_byes")
      .insert(nextByeRows);

    if (byeInsertError) {
      return msg("Next Round BYE Error: " + byeInsertError.message, "error");
    }
  }

  msg("Winner ও BYE Team পরবর্তী রাউন্ডে চলে গেছে!", "success");
}


// Dropdown Helper Function
function fillSelect(id, items, label, getValue, getLabel) {
  const el = $(id);
  if (!el) return;

  const previous = el.value;

  el.innerHTML =
    `<option value="">${label}</option>` +
    items.map(item =>
      `<option value="${esc(getValue(item))}">
        ${esc(getLabel(item))}
      </option>`
    ).join("");

  if (items.some(item => String(getValue(item)) === previous)) {
    el.value = previous;
  }
}

// Tournament Dropdown
function populateTournamentSelects() {
  fillSelect(
    "teamTournament",
    tournaments,
    "Select Tournament",
    t => t.id,
    t => t.name
  );

  fillSelect(
    "fixtureTournament",
    tournaments,
    "Select Tournament",
    t => t.id,
    t => t.name
  );

  fillSelect(
    "bracketTournament",
    tournaments,
    "Select Tournament",
    t => t.id,
    t => t.name
  );

  const tournamentSelect = $("teamTournament");

  if (tournamentSelect) {
    tournamentSelect.onchange = loadExistingTeamsForTournament;
  }

  loadExistingTeamsForTournament();
}


async function loadExistingTeamsForTournament() {
  const tournamentId = $("teamTournament")?.value;

  if (!tournamentId) {
    fillSelect(
      "existingTeamSelect",
      [],
      "আগে Tournament নির্বাচন করুন",
      t => t.id,
      t => t.name
    );
    return;
  }

  const { data, error } = await db
    .from("tournament_teams")
    .select("team_id");

  if (error) {
    return msg("Existing Team Load Error: " + error.message, "error");
  }

  // অন্য Tournament-সহ কোথাও যুক্ত থাকা Team বাদ
  const assignedIds = new Set(
    (data || []).map(row => String(row.team_id))
  );

  const availableTeams = teams.filter(
    team => !assignedIds.has(String(team.id))
  );

  fillSelect(
    "existingTeamSelect",
    availableTeams,
    availableTeams.length
      ? "Select Existing Team"
      : "কোনো Unassigned Team নেই",
    t => t.id,
    t => t.name
  );
}// ===============================

// ===============================
// TEAM DETAILS & LOGO MANAGEMENT
// ===============================

let managedTeamId = "";
let managedTeamTournamentId = "";

function ensureTeamManagementUI(){
  const area=$("adminArea");
  if(!area || $("teamManagementCard")) return;

  area.insertAdjacentHTML("afterbegin", `
    <div class="card" id="teamManagementCard" style="margin-bottom:14px">
      <h3>Team Details & Squad Management</h3>
      <p class="muted">Team Logo, Description এবং Captain Update করুন।</p>

      <div class="form">
        <div class="field full">
          <label>Auction Tournament</label>
          <select id="manageTeamTournament"><option value="">Select Auction Tournament</option></select>
        </div>
        <div class="field full">
          <label>Select Team</label>
          <select id="manageTeamSelect">
            <option value="">Select Team</option>
          </select>
        </div>

        <div class="field">
          <label>Team Logo</label>
          <input id="manageTeamLogo" type="file" accept="image/*">
          <small class="muted">Image সর্বোচ্চ 5 MB</small>
        </div>

        <div class="field">
          <label>Current Logo</label>
          <div id="manageTeamLogoPreview" class="avatar">⚽</div>
        </div>

        <div class="field full">
          <label>Team Description</label>
          <textarea id="manageTeamDescription" rows="3" placeholder="Team সম্পর্কে লিখুন"></textarea>
        </div>

        <div class="field full">
          <label>Team Captain</label>
          <select id="manageTeamCaptain">
            <option value="">Select Captain</option>
          </select>
        </div>

        <div class="field full">
          <button class="btn green" onclick="saveTeamDetails()">Save Team Details</button>
        </div>
      </div>
    </div>
  `);
}

function setupTeamManagement(){
  ensureTeamManagementUI();

  const teamSelect=$("manageTeamSelect");
  const tournamentSelect=$("manageTeamTournament");
  if(!teamSelect||!tournamentSelect) return;

  const auctionTournaments=tournaments.filter(t=>String(t.type||"").toLowerCase().includes("auction"));
  fillSelect("manageTeamTournament",auctionTournaments,"Select Auction Tournament",t=>t.id,t=>t.name+" · "+(t.season||""));
  if(auctionTournaments.some(t=>String(t.id)===String(managedTeamTournamentId))){
    tournamentSelect.value=managedTeamTournamentId;
  }else if(auctionTournaments.some(t=>String(t.id)===String(auctionTournamentId))){
    managedTeamTournamentId=auctionTournamentId;
    tournamentSelect.value=managedTeamTournamentId;
  }else{
    managedTeamTournamentId="";
    tournamentSelect.value="";
  }

  tournamentSelect.onchange=async function(){
    managedTeamTournamentId=this.value;
    managedTeamId="";
    await loadManagedAuctionTeams();
  };
  teamSelect.onchange=function(){
    managedTeamId=this.value;
    showManagedTeamDetails();
  };
  loadManagedAuctionTeams();
}

async function loadManagedAuctionTeams(){
  const teamSelect=$("manageTeamSelect");
  if(!teamSelect)return;
  if(!managedTeamTournamentId){
    fillSelect("manageTeamSelect",[],"আগে Auction Tournament নির্বাচন করুন",t=>t.id,t=>t.name);
    managedTeamId="";
    showManagedTeamDetails();
    return;
  }
  const {data,error}=await db.from("tournament_teams")
    .select("team:teams(id,name,captain_id,description,logo_url)")
    .eq("tournament_id",managedTeamTournamentId);
  if(error){
    fillSelect("manageTeamSelect",[],"Team Load হয়নি",t=>t.id,t=>t.name);
    return msg("Auction Team Load Error: "+error.message,"error");
  }
  const auctionOnlyTeams=(data||[]).map(row=>row.team).filter(team=>team&&team.id);
  // Captain options are limited to approved account registrations in this Auction Tournament.
  const {data:approvedRows,error:approvedError}=await db.from("tournament_participants")
    .select("profile_id,player_name")
    .eq("tournament_id",managedTeamTournamentId).eq("status","approved").not("profile_id","is",null);
  let captainCandidates=[];
  if(approvedError){
    console.warn("Approved team captain list:",approvedError.message);
    captainCandidates=players.filter(p=>p.id&&p.display_name);
  }else{
    const ids=[...new Set((approvedRows||[]).map(r=>r.profile_id).filter(Boolean))];
    const profileMap=new Map();
    if(ids.length){
      const {data:approvedProfiles,error:profilesError}=await db.from("profiles")
        .select("id,display_name").in("id",ids);
      if(profilesError)console.warn("Approved captain profile names:",profilesError.message);
      else (approvedProfiles||[]).forEach(p=>profileMap.set(String(p.id),p));
    }
    captainCandidates=ids.map(id=>{
      const p=profileMap.get(String(id));
      const registration=(approvedRows||[]).find(r=>String(r.profile_id)===String(id));
      return {id,name:p?.display_name||registration?.player_name||"Player"};
    }).sort((a,b)=>String(a.name).localeCompare(String(b.name),"en",{sensitivity:"base"}));
  }
  fillSelect("manageTeamCaptain",captainCandidates,"No Captain",p=>p.id,p=>p.name);
  fillSelect("manageTeamSelect",auctionOnlyTeams,auctionOnlyTeams.length?"Select Auction Team":"এই Auction Tournament-এ Team যোগ করা হয়নি",t=>t.id,t=>t.name);
  if(auctionOnlyTeams.some(t=>String(t.id)===String(managedTeamId))){
    teamSelect.value=managedTeamId;
  }else{
    managedTeamId=auctionOnlyTeams[0]?.id||"";
    teamSelect.value=managedTeamId;
  }
  showManagedTeamDetails();
}

function showManagedTeamDetails(){
  const team=teams.find(t=>String(t.id)===String(managedTeamId));
  const description=$("manageTeamDescription");
  const captain=$("manageTeamCaptain");
  const preview=$("manageTeamLogoPreview");

  if(!team){
    if(description) description.value="";
    if(captain) captain.value="";
    if(preview) preview.innerHTML="⚽";
    return;
  }

  if(description) description.value=team.description||"";
  if(captain) captain.value=team.captain_id||"";

  if(preview){
    preview.innerHTML=team.logo_url
      ? `<img src="${esc(team.logo_url)}" alt="Team Logo" style="width:64px;height:64px;object-fit:contain;border-radius:10px">`
      : "⚽";
  }
}

async function saveTeamDetails(){
  if(!requireAdmin()) return;

  const teamId=$("manageTeamSelect")?.value;
  if(!teamId) return msg("আগে Team নির্বাচন করুন।","error");

  const description=$("manageTeamDescription")?.value.trim()||"";
  const captainId=$("manageTeamCaptain")?.value||null;
  const file=$("manageTeamLogo")?.files?.[0];

  const payload={
    description,
    captain_id:captainId
  };

  if(file){
    if(!file.type.startsWith("image/")){
      return msg("শুধু Image File Upload করা যাবে।","error");
    }
    if(file.size>5*1024*1024){
      return msg("Team Logo সর্বোচ্চ 5 MB হতে পারবে।","error");
    }

    try{
      msg("Team Logo Upload হচ্ছে...","notice");

      const extension=(file.name.split(".").pop()||"png").toLowerCase();
      const safeExtension=/^[a-z0-9]+$/.test(extension)?extension:"png";
      const filePath=teamId+"/"+Date.now()+"."+safeExtension;

      const {error:uploadError}=await db.storage
        .from("team-logos")
        .upload(filePath,file,{
          cacheControl:"3600",
          upsert:false,
          contentType:file.type
        });

      if(uploadError) throw uploadError;

      const {data:urlData}=db.storage
        .from("team-logos")
        .getPublicUrl(filePath);

      const logoUrl=urlData?.publicUrl;
      if(!logoUrl) throw new Error("Team Logo URL তৈরি হয়নি।");

      payload.logo_url=logoUrl;
    }catch(error){
      console.error("TEAM LOGO UPLOAD ERROR:",error);
      return msg("Team Logo Upload Error: "+error.message,"error");
    }
  }

  const {error}=await db
    .from("teams")
    .update(payload)
    .eq("id",teamId);

  if(error){
    console.error("TEAM DETAILS SAVE ERROR:",error);
    return msg("Team Details Save Error: "+error.message,"error");
  }

  managedTeamId=teamId;
  msg("Team Details সফলভাবে Update হয়েছে।","success");

  if($("manageTeamLogo")) $("manageTeamLogo").value="";
  await loadAll();
  showManagedTeamDetails();
}


// ===============================
// PLAYER TEAM ASSIGNMENT
// ===============================


function setupMemberAssignmentSelects(){
  const tournamentSelect=$("memberTournament");
  if(!tournamentSelect) return;

  fillSelect(
    "memberTournament",
    tournaments,
    "Select Tournament",
    t=>t.id,
    t=>t.name
  );

  if(memberTournamentId &&
     tournaments.some(t=>String(t.id)===String(memberTournamentId))){
    tournamentSelect.value=memberTournamentId;
  }

  tournamentSelect.onchange=async function(){
    memberTournamentId=this.value;
    memberTeamId="";
    await loadMemberTeams();
  };

  const teamSelect=$("memberTeam");
  if(teamSelect){
    teamSelect.onchange=function(){
      memberTeamId=this.value;
      renderTeamMemberList();
    };
  }

  const playerSelect=$("memberPlayer");
  if(playerSelect){
    fillSelect(
      "memberPlayer",
      players.filter(p=>p.id && p.display_name),
      "Select Player",
      p=>p.id,
      p=>p.display_name
    );
  }
}


// Selected Tournament-এর Team Load
async function loadMemberTeams(){
  if(!memberTournamentId){
    memberTeamId="";

    fillSelect(
      "memberTeam",
      [],
      "আগে Tournament নির্বাচন করুন",
      t=>t.id,
      t=>t.name
    );

    renderTeamMemberList();
    return;
  }

  const {data,error}=await db
    .from("tournament_teams")
    .select("team_id,team:teams(id,name)")
    .eq("tournament_id",memberTournamentId);

  if(error){
    return msg("Team Load Error: "+error.message,"error");
  }

  const availableTeams=(data||[])
    .map(row=>row.team)
    .filter(Boolean);

  fillSelect(
    "memberTeam",
    availableTeams,
    "Select Team",
    t=>t.id,
    t=>t.name
  );

  if(availableTeams.some(t=>String(t.id)===String(memberTeamId))){
    $("memberTeam").value=memberTeamId;
  }else{
    memberTeamId="";
  }

  renderTeamMemberList();
}


// Player-কে Team-এ Add
async function assignPlayerToTeam(){
  if(!requireAdmin()) return;

  const tournamentId=$("memberTournament").value;
  const teamId=$("memberTeam").value;
  const playerId=$("memberPlayer").value;

  if(!tournamentId) {
    return msg("Tournament নির্বাচন করুন।","error");
  }

  if(!teamId) {
    return msg("Team নির্বাচন করুন।","error");
  }

  if(!playerId) {
    return msg("Player নির্বাচন করুন।","error");
  }

  // Team এই Tournament-এর অন্তর্ভুক্ত কি না যাচাই
  const {data:assignment,error:checkError}=await db
    .from("tournament_teams")
    .select("team_id")
    .eq("tournament_id",tournamentId)
    .eq("team_id",teamId)
    .maybeSingle();

  if(checkError) return msg(checkError.message,"error");

  if(!assignment){
    return msg("এই Team নির্বাচিত Tournament-এর অন্তর্ভুক্ত নয়।","error");
  }

  // একই Player আগে থেকেই এই Team-এ আছে কি না
  const {data:existing,error:existingError}=await db
    .from("team_members")
    .select("id")
    .eq("team_id",teamId)
    .eq("player_id",playerId)
    .maybeSingle();

  if(existingError) return msg(existingError.message,"error");

  if(existing){
    return msg("এই Player আগে থেকেই এই Team-এ আছে।","error");
  }

  const {error}=await db
    .from("team_members")
    .insert({
      team_id:teamId,
      player_id:playerId
    });

  if(error) return msg("Player Add Error: "+error.message,"error");

  memberTournamentId=tournamentId;
  memberTeamId=teamId;

  msg("Player সফলভাবে Team-এ যুক্ত হয়েছে!","success");

  await loadAll();
  await loadMemberTeams();
}


function renderTeamDirectory(){
  const box=$("publicTeamDirectory");
  if(!box)return;
  const activeTeams=teams.map(team=>({
    team,
    members:teamMembers.filter(m=>String(m.team_id)===String(team.id))
  })).filter(x=>x.members.length);
  if(!activeTeams.length){
    box.innerHTML='<div class="empty">এখনো কোনো Team-এর Squad প্রকাশ করা হয়নি।</div>';
    return;
  }
  box.innerHTML=activeTeams.map(({team,members})=>`
    <article class="team-directory-card">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
        ${team.logo_url
          ? `<img src="${esc(team.logo_url)}" alt="${esc(team.name)} logo" style="width:58px;height:58px;object-fit:contain;border-radius:14px;background:#f7f8f3;padding:4px">`
          : `<div class="avatar" style="width:58px;height:58px;display:grid;place-items:center">⚽</div>`}
        <div class="grow" style="min-width:0">
          <h3 style="margin:0">${esc(team.name||"Team")}</h3>
          <small class="muted">${members.length} Squad Player${members.length===1?"":"s"}</small>
        </div>
      </div>
      ${team.description?`<p class="muted" style="margin:0 0 12px">${esc(team.description)}</p>`:""}
      ${members.map(m=>`
        <div class="team-directory-player">
          ${m.player?.avatar_url
            ? `<img src="${esc(m.player.avatar_url)}" alt="${esc(m.player?.display_name||"Player")} photo">`
            : `<div class="team-player-fallback">${esc((m.player?.display_name||"?")[0].toUpperCase())}</div>`}
          <div style="min-width:0;flex:1">
            <b>${esc(m.player?.display_name||"Unknown Player")}</b>
            <small>eFootball ID: ${esc(m.player?.efootball_id||"Not Added")}</small>
            <small>Device: ${esc(m.player?.device||"Not Added")}</small>
            <small>Club: ${esc(m.player?.club_name||"Not Added")}</small>
          </div>
        </div>
      `).join("")}
    </article>
  `).join("");
}

// Selected Team-এর Member List
function renderTeamMemberList(){
  const box=$("teamMemberList");
  if(!box) return;

  if(!memberTeamId){
    box.innerHTML='<div class="empty">Select a Team to see its members.</div>';
    return;
  }

  const members=teamMembers.filter(
    m=>String(m.team_id)===String(memberTeamId)
  );

  box.innerHTML=members.map(m=>`
    <div class="item team-member-detail" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      ${m.player?.avatar_url
        ? `<img src="${esc(m.player.avatar_url)}" alt="${esc(m.player?.display_name||"Player")}" style="width:58px;height:58px;object-fit:cover;border-radius:14px;border:1px solid var(--line)">`
        : `<div class="avatar" style="width:58px;height:58px;display:grid;place-items:center">👤</div>`}
      <div class="grow" style="min-width:180px">
        <b>${esc(m.player?.display_name||"Unknown Player")}</b>
        <small style="display:block;margin-top:4px">eFootball ID: ${esc(m.player?.efootball_id||"Not Added")}</small>
        <small style="display:block">Device: ${esc(m.player?.device||"Not Added")}</small>
        <small style="display:block">Club: ${esc(m.player?.club_name||"Not Added")}</small>
      </div>
      ${["admin","moderator","sub_admin"].includes(role)?`
        <button class="btn danger" onclick="removeTeamMember('${m.id}')">Remove</button>
      `:""}
    </div>
  `).join("")||'<div class="empty">এই Team-এ এখনো কোনো Player নেই।</div>';
}


// Team থেকে Player Remove
async function removeTeamMember(memberId){
  if(!requireAdmin()) return;

  if(!confirm("এই Player-কে Team থেকে Remove করবেন?")) return;

  const {error}=await db
    .from("team_members")
    .delete()
    .eq("id",memberId);

  if(error) return msg("Remove Error: "+error.message,"error");

  msg("Player Team থেকে Remove হয়েছে।","success");

  await loadAll();
  renderTeamMemberList();
}

// PLAYER DASHBOARD FUNCTIONS
// ===============================

async function saveMyProfile(){
 if(!me)return openAuth();
 const payload={id:me.id,display_name:$("editPlayerName").value.trim(),efootball_id:$("editPlayerEid").value.trim(),device:$("editPlayerDevice").value.trim(),club_name:$("editPlayerClub").value.trim()||"Ancestor of Sylhet"};
 if(!payload.display_name||!payload.efootball_id||!payload.device)return msg("Player Name, eFootball ID ও Device দিতে হবে।","error");
 try{await submitProfileEditRequest(payload);msg("তোমার Profile Information সরাসরি Update হয়েছে। Admin Approval লাগবে না।","success");await loadAll();go("profile");}
 catch(error){msg("Profile Update হয়নি: "+error.message,"error");}
}

function previewSelectedProfilePhoto(){
 const input=$("profilePhotoFile"),file=input?.files?.[0],box=$("profilePhotoPreview");
 if(!box)return false;
 if(!file){box.innerHTML="";return false;}
 if(!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)){box.innerHTML="";msg("শুধু JPG, PNG, WEBP বা GIF Image নির্বাচন করুন।","error");return false;}
 if(file.size>5*1024*1024){box.innerHTML="";msg("Photo সর্বোচ্চ 5 MB হতে পারবে।","error");return false;}
 if(input.dataset.previewUrl){try{URL.revokeObjectURL(input.dataset.previewUrl)}catch(_){}}
 const previewUrl=URL.createObjectURL(file);
 input.dataset.previewUrl=previewUrl;
 box.innerHTML='<img src="'+previewUrl+'" alt="Selected profile photo preview" style="width:116px;height:116px;object-fit:cover;border-radius:16px;border:2px solid #b7d93a"><div id="profilePhotoStatus" class="muted" style="margin-top:6px">Photo Upload হচ্ছে...</div>';
 return true;
}
async function uploadProfilePhoto(){
 const input=$("profilePhotoFile"),file=input?.files?.[0];
 if(!me)return openAuth();
 if(!file)return msg("আগে Photo নির্বাচন করুন।","error");
 if(!/^image\/(jpeg|png|webp|gif)$/i.test(file.type))return msg("শুধু JPG, PNG, WEBP বা GIF Image Upload করা যাবে।","error");
 if(file.size>5*1024*1024)return msg("Photo সর্বোচ্চ 5 MB হতে পারবে।","error");
 if(input.dataset.uploading==="yes")return;
 input.dataset.uploading="yes";
 const status=()=>$("profilePhotoStatus");
 try{
  if(status())status().textContent="Photo Upload হচ্ছে... অপেক্ষা করুন।";
  const extension=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type]||"jpg";
  const filePath=me.id+"/profile-"+Date.now()+"-"+Math.random().toString(36).slice(2,8)+"."+extension;
  const {data:uploaded,error:uploadError}=await db.storage.from("avatars").upload(filePath,file,{cacheControl:"3600",upsert:false,contentType:file.type});
  if(uploadError)throw uploadError;
  if(!uploaded?.path)throw new Error("Storage upload path পাওয়া যায়নি।");
  const avatarUrl=db.storage.from("avatars").getPublicUrl(uploaded.path).data?.publicUrl;
  if(!avatarUrl)throw new Error("Photo URL তৈরি হয়নি।");
  const p=players.find(x=>String(x.id)===String(me.id))||currentProfile||{};
  const {data:updatedProfile,error:profileError}=await db.rpc("aos_save_my_profile",{p_display_name:p.display_name||null,p_efootball_id:p.efootball_id||null,p_device:p.device||null,p_club_name:p.club_name||"Ancestor of Sylhet",p_avatar_url:avatarUrl});
  if(profileError)throw profileError;
  currentProfile={...p,...(Array.isArray(updatedProfile)?updatedProfile[0]:updatedProfile||{}),id:me.id,avatar_url:avatarUrl};
  const playerIndex=players.findIndex(x=>String(x.id)===String(me.id));
  if(playerIndex>=0)players[playerIndex]={...players[playerIndex],avatar_url:avatarUrl};
  else players.push(currentProfile);
  renderHeaderAccount();
  renderPlayerDashboard();
  if(status())status().textContent="✓ Photo সফলভাবে Upload হয়েছে!";
  msg("Profile Photo সফলভাবে Upload হয়েছে।","success");
  loadAll().catch(error=>console.warn("Dashboard refresh after avatar upload:",error));
 }catch(error){
  console.error("Profile photo upload failed:",error);
  if(status())status().textContent="Upload হয়নি: "+(error?.message||String(error));
  msg("Photo Upload হয়নি: "+(error?.message||String(error)),"error");
 }finally{if(input)delete input.dataset.uploading;}
}
async function handleProfilePhotoSelection(){
 const input=$("profilePhotoFile"),file=input?.files?.[0];
 if(!file)return;
 if(!previewSelectedProfilePhoto())return;
 await uploadProfilePhoto();
}

function renderPlayerDashboard(){
  const box=$("myProfile");
  if(!box) return;

  if(!me){
    box.innerHTML=`
      <div class="empty">
        <h3>Player Dashboard</h3>
        <p>Dashboard দেখতে Login করুন।</p>
        <button class="btn" onclick="openAuth()">Login / Create Account</button>
      </div>`;
    return;
  }

  const profile=players.find(p=>String(p.id)===String(me.id))||currentProfile||{};
  const myTeamMembers=teamMembers.filter(
  m=>String(m.player_id)===String(me.id)
);

const teamIds=[...new Set([
  ...myParticipation.map(p=>p.team_id),
  ...myTeamMembers.map(m=>m.team_id)
].filter(Boolean).map(String))];

  const myMatches=matches.filter(m=>
    teamIds.includes(String(m.home_team_id)) ||
    teamIds.includes(String(m.away_team_id))
  ).sort((a,b)=>
    new Date(b.played_at||b.created_at)-new Date(a.played_at||a.created_at)
  );

  const completed=myMatches.filter(m=>m.status==="completed");

  let wins=0,draws=0,losses=0,goalsFor=0,goalsAgainst=0;

  completed.forEach(m=>{
    const isHome=teamIds.includes(String(m.home_team_id));
    const scoreFor=Number(isHome?m.home_score:m.away_score);
    const scoreAgainst=Number(isHome?m.away_score:m.home_score);

    goalsFor+=scoreFor;
    goalsAgainst+=scoreAgainst;

    if(scoreFor>scoreAgainst) wins++;
    else if(scoreFor===scoreAgainst) draws++;
    else losses++;
  });

  const avatar = profile.avatar_url
  ? `
    <img
      src="${esc(profile.avatar_url)}?t=${Date.now()}"
      alt="Profile Photo"
      class="profile-photo"
      onerror="this.style.display='none';this.nextElementSibling.style.display='grid';"
    >
    <div
      class="profile-photo profile-placeholder"
      style="display:none"
    >
      ${esc((profile.display_name||me.email||"P")[0].toUpperCase())}
    </div>
  `
  : `
    <div class="profile-photo profile-placeholder">
      ${esc((profile.display_name||me.email||"P")[0].toUpperCase())}
    </div>
  `;
  const teamCards=myTeamMembers.map(m=>{
    const team=teams.find(t=>String(t.id)===String(m.team_id))||m.team||{};
    const squad=teamMembers.filter(x=>String(x.team_id)===String(m.team_id));
    const captain=players.find(p=>String(p.id)===String(team.captain_id));

    return `
      <div class="item" style="display:block;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:10px">
          ${team.logo_url
            ? `<img src="${esc(team.logo_url)}" alt="Team Logo" style="width:54px;height:54px;object-fit:contain;border-radius:10px">`
            : `<div class="avatar">⚽</div>`}
          <div class="grow">
            <b>${esc(team.name||"Team")}</b>
            <small>${esc(team.description||"Team Member")}</small>
          </div>
        </div>
        <div style="margin-top:10px">
          <small><b>Captain:</b> ${esc(captain?.display_name||"Not Assigned")}</small>
          <small style="display:block;margin-top:4px"><b>Squad (${squad.length})</b></small>
          ${squad.map(member=>`
            <div style="display:flex;align-items:center;gap:9px;margin-top:10px;padding:9px;border:1px solid var(--line);border-radius:12px">
              ${member.player?.avatar_url
                ? `<img src="${esc(member.player.avatar_url)}" alt="${esc(member.player?.display_name||"Player")}" style="width:42px;height:42px;object-fit:cover;border-radius:11px">`
                : `<span class="avatar" style="width:42px;height:42px">👤</span>`}
              <div style="min-width:0">
                <b style="display:block">${esc(member.player?.display_name||"Unknown Player")}</b>
                <small style="display:block">eFootball ID: ${esc(member.player?.efootball_id||"Not Added")}</small>
                <small style="display:block">Device: ${esc(member.player?.device||"Not Added")} · Club: ${esc(member.player?.club_name||"Not Added")}</small>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }).join("")||'<div class="empty">এখনো কোনো Team-এ যুক্ত হওনি।</div>';

  const tournamentCards=myParticipation.map(p=>`
    <div class="item">
      <div class="avatar">🏆</div>
      <div class="grow">
        <b>${esc(p.tournament?.name||"Tournament")}</b>
        <small>${esc(p.tournament?.type||"")} · ${esc(p.tournament?.status||"")} · ${esc(p.status||"")}</small>
      </div>
    </div>
  `).join("")||'<div class="empty">এখনো কোনো Tournament-এ অংশগ্রহণ করছ না।</div>';

  const history=myMatches.map(m=>{
    const isHome=teamIds.includes(String(m.home_team_id));
    const myTeam=isHome?(m.home?.name||"My Team"):(m.away?.name||"My Team");
    const opponent=isHome?(m.away?.name||"Opponent"):(m.home?.name||"Opponent");
    const myScore=isHome?m.home_score:m.away_score;
    const opponentScore=isHome?m.away_score:m.home_score;

    let result="Scheduled";
    if(m.status==="completed"){
      result=Number(myScore)>Number(opponentScore)?"WIN":
        Number(myScore)<Number(opponentScore)?"LOSS":"DRAW";
    }

    return `
      <div class="item">
        <div class="avatar">⚽</div>
        <div class="grow">
          <b>${esc(myTeam)} vs ${esc(opponent)}</b>
          <small>${esc(m.stage||"League")} · Round ${m.round_no||"—"}</small>
        </div>
        <div style="text-align:right">
          <b>${myScore??"—"} : ${opponentScore??"—"}</b>
          <small>${result}</small>
        </div>
      </div>`;
  }).join("")||'<div class="empty">এখনো কোনো Match History নেই।</div>';

  box.innerHTML=`
    <div class="dashboard-profile">
      <div class="dashboard-user">
        ${avatar}
        <div class="grow">
          <h3>${esc(profile.display_name||"Player")}</h3>
          <p class="muted">${esc(me.email)}</p>
          <span class="pill">${esc(role)}</span>
          <div style="margin-top:9px">${me.email_confirmed_at?'<span class="pill">✓ Email Verified</span>':'<span class="pill gold">Email Not Verified</span> <button class="btn light" style="margin-left:6px" onclick="sendEmailVerification()">Verify Email Now</button>'}</div>
        </div>
      </div>

      <div class="profile-details">
        <div><small>eFootball ID</small><b>${esc(profile.efootball_id||"Not Added")}</b></div>
        <div><small>Device</small><b>${esc(profile.device||"Not Added")}</b></div>
        <div><small>Club</small><b>${esc(profile.club_name||"Not Added")}</b></div>
      </div>
    </div>

    <div class="card dashboard-edit">
      <h3>Edit Profile</h3>
      <p class="muted">নিজের Player Name, eFootball ID, Device, Club Name ও Photo নিজেই Update করতে পারবে। কোনো Admin Approval লাগবে না।</p>
      <div class="field">
        <label>Profile Photo</label>
        <input id="profilePhotoFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onchange="handleProfilePhotoSelection()">
         <div id="profilePhotoPreview" style="margin-top:10px"></div>
        <small class="muted" style="display:block;margin-top:8px">ছবি নির্বাচন করলেই স্বয়ংক্রিয়ভাবে Upload হবে। JPG, PNG, WEBP বা GIF · সর্বোচ্চ 5 MB।</small>
      </div>

      <div class="form" style="margin-top:14px">
        <div class="field">
          <label>Player Name</label>
          <input id="editPlayerName" value="${esc(profile.display_name||"")}">
        </div>
        <div class="field">
          <label>eFootball ID</label>
          <input id="editPlayerEid" value="${esc(profile.efootball_id||"")}">
        </div>
        <div class="field">
          <label>Device</label>
          <input id="editPlayerDevice" value="${esc(profile.device||"")}">
        </div>
        <div class="field">
          <label>Club Name</label>
          <input id="editPlayerClub" value="${esc(profile.club_name||"Ancestor of Sylhet")}">
        </div>
        <div class="field full">
          <button class="btn green" onclick="saveMyProfile()">Save Profile</button>
        </div>
      </div>
    </div>

    <div class="head"><h2>My Performance</h2></div>
    <div class="grid dashboard-stats">
      <div class="card"><small>Matches</small><h3>${completed.length}</h3></div>
      <div class="card"><small>Wins</small><h3>${wins}</h3></div>
      <div class="card"><small>Draws</small><h3>${draws}</h3></div>
      <div class="card"><small>Losses</small><h3>${losses}</h3></div>
      <div class="card"><small>Goals For</small><h3>${goalsFor}</h3></div>
      <div class="card"><small>Goals Against</small><h3>${goalsAgainst}</h3></div>
    </div>

    <div class="head"><h2>My Team</h2></div>
    <div class="list">${teamCards}</div>

    <div class="head"><h2>My Tournaments</h2></div>
    <div class="list">${tournamentCards}</div>

    <div class="head"><h2>Match History</h2></div>
    <div class="list">${history}</div>

    <div style="margin-top:18px">
      <button class="btn danger" onclick="logout()">Logout</button>
    </div>
  `;
} 

// Tournament Details: public read view for players and admins
async function openTournament(id){
  const t=tournaments.find(x=>String(x.id)===String(id));
  if(!t)return msg("Tournament পাওয়া যায়নি।","error");
  selectedTournamentId=String(id); tournamentDetailTab="overview";
  const {data,error}=await db.from("tournament_teams").select("team_id,team:teams(id,name,logo_url,description,captain_id)").eq("tournament_id",id); const playerRows=await db.from("tournament_participants").select("id,profile_id,team_id,status,profile:profiles(id,display_name,efootball_id,device,avatar_url)").eq("tournament_id",id); selectedHubPlayers=playerRows.error?[]:(playerRows.data||[]);
  if(error){console.error("Tournament teams:",error);selectedTournamentTeams=[];}
  else selectedTournamentTeams=(data||[]).map(x=>x.team).filter(Boolean);
  renderTournamentDetails();
  document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));
  let panel=$("tournamentDetailPage"); if(panel)panel.classList.remove("hidden");
  window.scrollTo(0,0);
}
function closeTournament(){selectedTournamentId="";let p=$("tournamentDetailPage");if(p)p.classList.add("hidden");go("tournaments")}
function setTournamentTab(tab){tournamentDetailTab=tab;renderTournamentDetails()}
function generateTournamentDetailFixtures(){if(!selectedTournamentId)return;const s=$('fixtureTournament');if(s)s.value=selectedTournamentId;generateFixtures();}
function renderTournamentDetails(){
  const t=tournaments.find(x=>String(x.id)===String(selectedTournamentId)); if(!t)return;
  let panel=$("tournamentDetailPage");
  if(!panel){panel=document.createElement("section");panel.id="tournamentDetailPage";panel.className="page hidden";panel.style.cssText="padding:18px;max-width:1100px;margin:auto";document.querySelector("main")?.appendChild(panel);if(!document.querySelector("main"))document.body.appendChild(panel);}
  const teamIds=selectedTournamentTeams.map(x=>String(x.id));
  const tm=matches.filter(x=>String(x.tournament_id)===String(t.id));
  const st=standings.filter(x=>String(x.tournament_id)===String(t.id));
  const ap=auctionPlayers.filter(x=>String(x.tournament_id)===String(t.id));
  const solo=String(t.type||'').toLowerCase().includes('solo')||String(aosSelectedCategory)==='solo'; const tabs=solo?[['players','Player'],['table','Points Table'],['group','Group Stage'],['knockout','Knockout Stage'],['matches','Match History'],['top','Top Player'],['draw','Automatic Draw / Generate Fixture']]:[['teams','Team & Squad'],['table','Points Table'],['group','Group Stage'],['knockout','Knockout Stage'],['matches','Match History'],['top','Top Player'],['draw','Automatic Draw / Generate Fixture']];
  const nav=tabs.map(([k,label])=>`<button class="btn ${tournamentDetailTab===k?'':'light'}" style="margin:4px" onclick="setTournamentTab('${k}')">${label}</button>`).join('');
  let content='';
  if(tournamentDetailTab==='overview') content=`<div class="card"><h3>${esc(t.name)}</h3><p>Type: ${esc(t.type||'—')} · Season: ${esc(t.season||'—')}</p><p>Status: ${esc(t.status||'—')}</p><p>Entry Fee: ${Number(t.entry_fee||0)} · Maximum Teams/Players: ${t.max_participants||'—'}</p><p>Registered Teams: ${selectedTournamentTeams.length}</p></div>`;
  if(tournamentDetailTab==='teams') content=selectedTournamentTeams.map(x=>`<div class="item" style="display:flex;align-items:center;gap:12px">${x.logo_url?`<img src="${esc(x.logo_url)}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:10px">`:`<div class="avatar">⚽</div>`}<div><b>${esc(x.name)}</b><small style="display:block">${esc(x.description||'Registered Team')}</small></div></div>`).join('')||'<div class="empty">এই Tournament-এ এখনো Team যুক্ত হয়নি।</div>';
  if(tournamentDetailTab==='squad') {
    const soldPlayers=ap.filter(x=>String(x.status||'').toLowerCase()==='sold');
    content=soldPlayers.map(x=>{
      const buyerTeam=teams.find(team=>String(team.id)===String(x.team_id))||x.team||null;
      const profile=x.profile||players.find(player=>String(player.id)===String(x.profile_id))||{};
      const photo=profile.avatar_url;
      return `<div class=\"item\" style=\"display:flex;align-items:center;gap:12px;margin-bottom:10px\">${photo?`<img src=\"${esc(photo)}\" alt=\"\" style=\"width:58px;height:58px;object-fit:cover;border-radius:50%\">`:`<div class=\"avatar\" style=\"width:58px;height:58px;display:grid;place-items:center\">👤</div>`}<div class=\"grow\"><b>${esc(profile.display_name||'Player')}</b><small style=\"display:block\">কেনা দাম: <b>${Number(x.sold_price||0).toLocaleString()} ৳</b></small><small style=\"display:block\">কিনেছে: <b>${esc(buyerTeam?.name||'Unknown Team')}</b></small></div></div>`;
    }).join('')||'<div class=\"empty\">এই Tournament-এ এখনো কোনো Player Sold হয়নি।</div>';
  }
  if(tournamentDetailTab==='auction') content=ap.map(x=>{const p=x.profile||players.find(z=>String(z.id)===String(x.profile_id))||{};return `<div class="item" style="display:flex;align-items:center;gap:12px">${p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="Player Photo" style="width:68px;height:68px;object-fit:cover;border-radius:14px">`:'<div class="avatar" style="width:68px;height:68px;border-radius:14px">👤</div>'}<div class="grow"><b>${esc(p.display_name||'Player')}</b><small style="display:block">Device: ${esc(p.device||'Not Added')}</small><small style="display:block">User ID: ${esc(p.efootball_id||'Not Added')}</small><small style="display:block">${esc(x.status||'')} · Base Price: ${Number(x.base_price||0)}</small></div></div>`;}).join('')||'<div class="empty">এই Tournament-এর Auction Player পাওয়া যায়নি।</div>';
  if(tournamentDetailTab==='players') content=selectedHubPlayers.map(p=>`<div class="item"><b>${esc(auctionPlayerName(p))}</b><small>${esc(p.profile?.efootball_id||'')} · ${esc(p.status||'registered')}</small></div>`).join('')||'<div class="empty">এই Solo Tournament-এ এখনো Player Register করেনি।</div>';
  if(tournamentDetailTab==='group') content=tm.filter(x=>['group','group stage','league'].includes(String(x.stage||'').toLowerCase())).map(x=>`<div class="item"><b>${esc(x.home?.name||'TBD')} vs ${esc(x.away?.name||'TBD')}</b><small>Group Stage · Round ${x.round_no||'—'}</small><b>${x.home_score??'—'} : ${x.away_score??'—'}</b></div>`).join('')||'<div class="empty">Group Stage Fixture এখনো তৈরি হয়নি।</div>';
  if(tournamentDetailTab==='top') { const rank={}; playerMatchStats.filter(s=>String(s.tournament_id)===String(t.id)).forEach(s=>{const id=String(s.player_id);rank[id]??={g:0,a:0,m:0};rank[id].g+=Number(s.goals||0);rank[id].a+=Number(s.assists||0);rank[id].m+=s.is_motm?1:0;}); content=Object.entries(rank).sort((a,b)=>(b[1].g*3+b[1].a+b[1].m*2)-(a[1].g*3+a[1].a+a[1].m*2)).map(([id,v],i)=>`<div class="item"><b>#${i+1} ${esc(players.find(p=>String(p.id)===id)?.display_name||'Player')}</b><small>Goals ${v.g} · Assists ${v.a} · MOTM ${v.m}</small></div>`).join('')||'<div class="empty">Player Stats এখনো যোগ হয়নি।</div>'; }
  if(tournamentDetailTab==='draw') content=solo?'<div class="empty">Solo Player-vs-Player Automatic Draw-এর জন্য আলাদা Player Fixture system প্রয়োজন; এটি পরবর্তী ধাপে যুক্ত করতে হবে।</div>':'<div class="card"><p>Registered Team থেকে Automatic Group Stage Fixture তৈরি করুন।</p><button class="btn green" onclick="generateTournamentDetailFixtures()">Generate Fixtures</button></div>';
  if(tournamentDetailTab==='matches') content=tm.map(x=>`<div class="item"><b>${esc(x.home?.name||'TBD')} vs ${esc(x.away?.name||'TBD')}</b><small>Round ${x.round_no||'—'} · ${esc(x.status||'')}</small><b>${x.home_score??'—'} : ${x.away_score??'—'}</b></div>`).join('')||'<div class="empty">এই Tournament-এর Fixture তৈরি হয়নি।</div>';
  if(tournamentDetailTab==='table') { if(solo){const pr={};playerMatchStats.filter(s=>String(s.tournament_id)===String(t.id)).forEach(s=>{const id=String(s.player_id);pr[id]??={p:0,w:0,d:0,l:0,pts:0,g:0,a:0};pr[id].p++;pr[id].g+=Number(s.goals||0);pr[id].a+=Number(s.assists||0);pr[id].pts+=Number(s.points||0);});content=Object.entries(pr).sort((a,b)=>b[1].pts-a[1].pts).map(([id,v],i)=>`<div class="item"><b>${i+1}. ${esc(players.find(p=>String(p.id)===id)?.display_name||'Player')}</b><small>Matches ${v.p} · Goals ${v.g} · Assists ${v.a} · Points ${v.pts}</small></div>`).join('')||'<div class="empty">Solo Player Points এখনো পাওয়া যায়নি।</div>';}else content=st.map((x,i)=>`<div class="item"><b>${i+1}. ${esc(x.team?.name||'Team')}</b><small>P ${x.played??0} · W ${x.won??0} · D ${x.drawn??0} · L ${x.lost??0} · GD ${x.goal_difference??0} · Points ${x.points??0}</small></div>`).join('')||'<div class="empty">এই Tournament-এর Points Table পাওয়া যায়নি।</div>';}
  if(tournamentDetailTab==='knockout') content=tm.filter(x=>String(x.stage||'').toLowerCase().includes('knockout')||String(x.stage||'').toLowerCase().includes('final')||String(x.stage||'').toLowerCase().includes('semi')).map(x=>`<div class="item"><b>${esc(x.home?.name||'TBD')} vs ${esc(x.away?.name||'TBD')}</b><small>${esc(x.stage||'Knockout')}</small><b>${x.home_score??'—'} : ${x.away_score??'—'}</b></div>`).join('')||'<div class="empty">Knockout fixture এখনো তৈরি হয়নি।</div>';
  panel.innerHTML=`<button class="btn light" onclick="closeTournament()">← Back to Events</button><div class="head"><h2>${esc(t.name)}</h2><span class="pill">${esc(t.status||'')}</span></div><div style="display:flex;flex-wrap:wrap;gap:4px;margin:12px 0">${nav}</div><div>${content}</div>`;
}


/* PUBLIC PLAYER DIRECTORY */
function renderPublicPlayers(){
  const box=$("publicPlayerList");if(!box)return;
  const term=($("playerSearch")?.value||"").trim().toLowerCase();
  const list=players.filter(p=>(p.display_name||"").toLowerCase().includes(term)||(p.efootball_id||"").toLowerCase().includes(term)||(p.club_name||"").toLowerCase().includes(term));
  $("registeredPlayerCount").textContent=players.length+" Players";
  box.innerHTML=list.map(p=>`<div class="card" style="cursor:pointer" onclick="openPublicPlayerProfile('${p.id}')"><div style="display:flex;align-items:center;gap:12px">${p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="Player Photo" style="width:72px;height:72px;object-fit:cover;border-radius:14px">`:'<div class="avatar" style="width:72px;height:72px;border-radius:14px">👤</div>'}<div class="grow"><h3>${esc(p.display_name||"Player")}</h3><small class="muted" style="display:block">Device: ${esc(p.device||"Not Added")}</small><small class="muted" style="display:block">User ID: ${esc(p.efootball_id||"Not Added")}</small></div><span class="pill">View</span></div></div>`).join("")||'<div class="empty">কোনো Player পাওয়া যায়নি।</div>';
}
function openPublicPlayerProfile(id){
  const p=players.find(x=>String(x.id)===String(id));if(!p)return;
  let page=$("publicPlayerDetail");if(!page){page=document.createElement("section");page.id="publicPlayerDetail";page.className="page hidden";document.querySelector("main").appendChild(page);}
  const stats=playerMatchStats.filter(s=>String(s.player_id)===String(id));
  const goals=stats.reduce((n,s)=>n+Number(s.goals||0),0),assists=stats.reduce((n,s)=>n+Number(s.assists||0),0),motm=stats.filter(s=>s.is_motm).length;
  page.innerHTML=`<button class="btn light" onclick="go('playersDirectory')">← Back to Players</button><div class="card" style="margin-top:14px;text-align:center">${p.avatar_url?`<img src="${esc(p.avatar_url)}" style="width:110px;height:110px;object-fit:cover;border-radius:50%;border:4px solid var(--gold)">`:'<div class="avatar" style="width:110px;height:110px;margin:auto;font-size:35px">👤</div>'}<h2>${esc(p.display_name||"Player")}</h2><span class="pill">${esc(p.role||"player")}</span><div class="profile-details" style="text-align:left;color:var(--ink)"><div><small>eFootball ID</small><b style="color:var(--ink)">${esc(p.efootball_id||"Not Added")}</b></div><div><small>Device</small><b style="color:var(--ink)">${esc(p.device||"Not Added")}</b></div><div><small>Club</small><b style="color:var(--ink)">${esc(p.club_name||"Not Added")}</b></div></div><div class="grid dashboard-stats" style="margin-top:14px"><div class="card"><small>Matches Recorded</small><h3>${stats.length}</h3></div><div class="card"><small>Goals</small><h3>${goals}</h3></div><div class="card"><small>Assists</small><h3>${assists}</h3></div><div class="card"><small>Man of the Match</small><h3>${motm}</h3></div></div></div>`;
  document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));page.classList.remove("hidden");window.scrollTo(0,0);
}

/* AWARDS CENTER — calculated from admin-entered match player statistics */
function setAwardTab(tab,button){awardTab=tab;document.querySelectorAll("#awardTabs .tab").forEach(x=>x.classList.remove("active"));button?.classList.add("active");renderAwards();}
function awardScore(rows){return rows.reduce((n,s)=>n+Number(s.goals||0)*3+Number(s.assists||0)*2+(s.is_motm?2:0),0);}
function renderAwards(){
 const box=$("awardList");if(!box)return;
 const now=new Date();let rows=playerMatchStats.filter(s=>s.player_id);
 if(awardTab==="motm") rows=rows.filter(s=>s.is_motm);
 else if(awardTab==="week") rows=rows.filter(s=>{const d=new Date(s.played_at||s.created_at);return (now-d)<=7*86400000;});
 else if(awardTab==="month") rows=rows.filter(s=>{const d=new Date(s.played_at||s.created_at);return d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();});
 else if(awardTab==="year") rows=rows.filter(s=>new Date(s.played_at||s.created_at).getFullYear()===now.getFullYear());
 else if(awardTab==="season") rows=rows.filter(s=>{const t=tournaments.find(x=>String(x.id)===String(s.tournament_id));return t&&t.season=== (tournaments.find(x=>x.season)?.season||t.season);});
 const groups=new Map();
 rows.forEach(s=>{const id=String(s.player_id);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(s);});
 let leaders=[...groups.entries()].map(([id,list])=>({player:players.find(p=>String(p.id)===id),rows:list,score:awardScore(list)})).filter(x=>x.player);
 leaders.sort((a,b)=>awardTab==="motm"?b.rows.length-a.rows.length:b.score-a.score);
 if(awardTab==="tournament"){
   const tournamentGroups=new Map();rows.forEach(s=>{const key=String(s.tournament_id);if(!tournamentGroups.has(key))tournamentGroups.set(key,[]);tournamentGroups.get(key).push(s);});
   leaders=[...tournamentGroups.entries()].flatMap(([tid,list])=>{const byPlayer=new Map();list.forEach(s=>{const k=String(s.player_id);if(!byPlayer.has(k))byPlayer.set(k,[]);byPlayer.get(k).push(s);});return [...byPlayer.entries()].map(([id,r])=>({player:players.find(p=>String(p.id)===id),rows:r,score:awardScore(r),tournament:tournaments.find(t=>String(t.id)===tid)}));}).filter(x=>x.player).sort((a,b)=>b.score-a.score);
 }
 box.innerHTML=leaders.slice(0,20).map((x,i)=>`<div class="card" style="text-align:center">${x.player.avatar_url?`<img src="${esc(x.player.avatar_url)}" style="width:76px;height:76px;border-radius:50%;object-fit:cover">`:'<div class="avatar" style="width:76px;height:76px;margin:auto;font-size:26px">👤</div>'}<p class="pill gold">${i===0?"🏆 TOP PLAYER":"#"+(i+1)}</p><h3>${esc(x.player.display_name)}</h3><p class="muted">${esc(x.tournament?.name||"AOS Player Awards")}</p><div class="grid"><div><b>${x.rows.reduce((n,s)=>n+Number(s.goals||0),0)}</b><small style="display:block">Goals</small></div><div><b>${x.rows.reduce((n,s)=>n+Number(s.assists||0),0)}</b><small style="display:block">Assists</small></div><div><b>${x.rows.filter(s=>s.is_motm).length}</b><small style="display:block">MOTM</small></div></div><h3>${x.score} Points</h3><button class="btn" onclick="downloadAwardCard('${x.player.id}','${awardTab}',${x.score})">Download Award Card</button></div>`).join("")||'<div class="empty">এখনো এই Award-এর জন্য Match Player Stats জমা হয়নি। Admin Panel থেকে Match Stats update করুন।</div>';
}
function downloadAwardCard(playerId,category,score){
 const p=players.find(x=>String(x.id)===String(playerId));if(!p)return;
 const c=document.createElement("canvas");c.width=1200;c.height=700;const x=c.getContext("2d");
 const g=x.createLinearGradient(0,0,1200,700);g.addColorStop(0,"#101b35");g.addColorStop(1,"#24558f");x.fillStyle=g;x.fillRect(0,0,1200,700);
 x.strokeStyle="#f3c44f";x.lineWidth=12;x.strokeRect(28,28,1144,644);
 x.textAlign="center";x.fillStyle="#f3c44f";x.font="bold 42px Arial";x.fillText("ANCESTOR OF SYLHET",600,120);
 x.fillStyle="#fff";x.font="bold 62px Arial";x.fillText("PLAYER AWARD",600,245);
 x.font="bold 54px Arial";x.fillText(p.display_name||"AOS Player",600,365);
 x.fillStyle="#f3c44f";x.font="bold 42px Arial";x.fillText(category.toUpperCase().replace("MOTM","MAN OF THE MATCH"),600,455);
 x.fillStyle="#fff";x.font="bold 34px Arial";x.fillText("PERFORMANCE POINTS: "+score,600,540);
 x.font="24px Arial";x.fillText("OFFICIAL AOS TOURNAMENT CENTER",600,615);
 const a=document.createElement("a");a.download="AOS-Award-"+(p.display_name||"Player").replace(/[^a-z0-9]+/gi,"-")+".png";a.href=c.toDataURL("image/png");a.click();
}
function ensurePlayerStatsAdminUI(){
 const area=$("adminStatsMount");if(!area||$("playerStatsAdminCard"))return;
 area.insertAdjacentHTML("beforeend",`<div class="card" id="playerStatsAdminCard" style="margin-top:14px"><h3>Update Match Player Stats</h3><p class="muted">প্রতিটি Match-এর পর Player-এর Goals, Assists ও Man of the Match নির্বাচন করুন।</p><div class="form"><div class="field"><label>Completed Match</label><select id="statMatch"></select></div><div class="field"><label>Player</label><select id="statPlayer"></select></div><div class="field"><label>Goals</label><input id="statGoals" type="number" min="0" value="0"></div><div class="field"><label>Assists</label><input id="statAssists" type="number" min="0" value="0"></div><div class="field full"><label><input id="statMotm" type="checkbox"> Man of the Match</label></div><div class="field full"><button class="btn green" onclick="savePlayerMatchStats()">Save Player Stats</button></div></div></div>`);
}
function setupPlayerStatsAdminUI(){
 ensurePlayerStatsAdminUI();if(!$("statMatch"))return;
 const completed=matches.filter(m=>m.status==="completed");
 fillSelect("statMatch",completed,"Select Completed Match",m=>m.id,m=>`${m.home?.name||"Team"} vs ${m.away?.name||"Team"} · ${m.played_at?new Date(m.played_at).toLocaleDateString():"Completed"}`);
 fillSelect("statPlayer",players.filter(p=>p.display_name),"Select Player",p=>p.id,p=>p.display_name);
}
async function savePlayerMatchStats(){
 if(!requireAdmin())return;
 const match=matches.find(m=>String(m.id)===$("statMatch").value),playerId=$("statPlayer").value;
 if(!match||!playerId)return msg("Match ও Player নির্বাচন করুন।","error");
 const payload={match_id:match.id,tournament_id:match.tournament_id,player_id:playerId,goals:Number($("statGoals").value||0),assists:Number($("statAssists").value||0),is_motm:$("statMotm").checked,played_at:match.played_at||new Date().toISOString(),created_by:me.id};
 const {error}=await db.from("player_match_stats").upsert(payload,{onConflict:"match_id,player_id"});
 if(error)return msg("Player Stats Save Error: "+error.message+" — Supabase SQL migration চালানো হয়েছে কি না দেখুন।","error");
 msg("Player Match Stats Save হয়েছে। Award Ranking আপডেট হচ্ছে।","success");await loadAll();
}
function renderHomeManagement(){
 const box=$("homeManagementList");if(!box)return;
 const records=managementTableReady
  ? managementMembers.filter(m=>m.is_active).sort((a,b)=>Number(a.display_order||0)-Number(b.display_order||0))
  : players.filter(p=>["admin","moderator","sub_admin"].includes(String(p.role||"").toLowerCase())).map(p=>({id:p.id,name:p.display_name,position:String(p.role).toLowerCase()==="admin"?"Administrator":String(p.role).toLowerCase()==="sub_admin"?"Sub Admin":"Moderator",department:"AOS Management",photo_url:p.avatar_url,is_active:true}));
 box.innerHTML=records.map(m=>{
  const photo=m.photo_url?'<img loading="lazy" src="'+esc(m.photo_url)+'" alt="'+esc(m.name||"Management member")+'" onerror="this.parentElement.textContent=\''+esc((m.name||"A").trim().charAt(0).toUpperCase())+'\'">':esc((m.name||"A").trim().charAt(0).toUpperCase());
  return '<article class="home-management-card"><div class="home-management-photo">'+photo+'</div><h3>'+esc(m.name||"AOS Management")+'</h3><span class="home-management-position">'+esc(m.position||"Management Member")+'</span>'+(m.department?'<p>'+esc(m.department)+'</p>':'')+'</article>';
 }).join("")||'<div class="empty">Management Panel-এ এখনো কোনো Active Member প্রকাশ করা হয়নি।</div>';
}
function renderManagement(){
 const box=$("managementList");if(!box)return;
 const panel=$("managementAdminPanel");
 if(panel)panel.classList.toggle("hidden",!me||String(role).toLowerCase()!=="admin");
 const records=managementTableReady
   ? managementMembers.filter(m=>m.is_active)
   : players.filter(p=>["admin","moderator","sub_admin"].includes(String(p.role||"").toLowerCase())).map(p=>({id:p.id,name:p.display_name,position:String(p.role).toLowerCase()==="admin"?"Administrator":String(p.role).toLowerCase()==="sub_admin"?"Sub Admin":"Moderator",department:"AOS Management",photo_url:p.avatar_url,responsibilities:p.club_name,is_active:true}));
 box.innerHTML=records.map(m=>`<div class="card" style="text-align:center">${m.photo_url?`<img src="${esc(m.photo_url)}" alt="${esc(m.name)}" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid var(--gold)">`:'<div class="avatar" style="width:96px;height:96px;margin:auto;font-size:30px">🛡</div>'}<h3>${esc(m.name||"AOS Management")}</h3><span class="pill">${esc(m.position||"Management Member")}</span><p class="muted">${esc(m.department||"Ancestor of Sylhet")}</p>${m.responsibilities?`<p>${esc(m.responsibilities)}</p>`:""}</div>`).join("")||'<div class="empty">এখনো কোনো Management Member যুক্ত করা হয়নি।</div>';
 const adminList=$("managementAdminList");
 if(adminList){
   adminList.innerHTML=managementMembers.map(m=>`<div class="item"><div class="grow"><b>${esc(m.name)}</b><small>${esc(m.position)} · ${m.is_active?"Public":"Hidden"}</small></div><button class="btn light" onclick="editManagementMember('${esc(m.id)}')">Edit</button><button class="btn danger" onclick="deleteManagementMember('${esc(m.id)}')">Delete</button></div>`).join("")||'<div class="empty">কোনো সদস্য নেই। উপরের ফর্ম থেকে প্রথম সদস্য যোগ করুন।</div>';
 }
}
function previewManagementPhoto(input){
 const preview=$("managementPhotoPreview");
 const file=input?.files?.[0];
 if(!preview)return;
 if(!file){preview.src="";preview.classList.add("hidden");return;}
 if(!file.type.startsWith("image/")){input.value="";return msg("শুধু Image file নির্বাচন করুন।","error");}
 if(file.size>5*1024*1024){input.value="";return msg("ছবির সাইজ 5MB-এর মধ্যে রাখুন।","error");}
 preview.src=URL.createObjectURL(file);preview.classList.remove("hidden");
}
function resetManagementForm(){
 editingManagementId="";
 ["managementName","managementPosition","managementDepartment","managementResponsibilities","managementOrder"].forEach(id=>{const el=$(id);if(el)el.value=id==="managementOrder"?"0":"";});
 if($("managementPhotoFile")){$("managementPhotoFile").value="";$("managementPhotoFile").dataset.existingUrl="";}
 const preview=$("managementPhotoPreview");if(preview){preview.src="";preview.classList.add("hidden");}
 if($("managementActive"))$("managementActive").checked=true;
 const heading=$("managementFormTitle");if(heading)heading.textContent="Add Management Member";
 const save=$("managementSaveButton");if(save)save.textContent="Save Member";
}
function editManagementMember(id){
 if(!requireMainAdmin())return;
 const m=managementMembers.find(x=>String(x.id)===String(id));if(!m)return;
 editingManagementId=String(m.id);
 $("managementName").value=m.name||"";
 $("managementPosition").value=m.position||"";
 $("managementDepartment").value=m.department||"";
 $("managementPhotoFile").value="";
 const preview=$("managementPhotoPreview");if(preview){if(m.photo_url){preview.src=m.photo_url;preview.classList.remove("hidden");}else{preview.src="";preview.classList.add("hidden");}}
 $("managementPhotoFile").dataset.existingUrl=m.photo_url||"";
 $("managementResponsibilities").value=m.responsibilities||"";
 $("managementOrder").value=Number(m.display_order||0);
 $("managementActive").checked=!!m.is_active;
 $("managementFormTitle").textContent="Edit Management Member";
 $("managementSaveButton").textContent="Update Member";
 $("managementName").focus();
}
async function saveManagementMember(){
 if(!requireMainAdmin())return;
 const name=$("managementName").value.trim();
 const position=$("managementPosition").value.trim();
 const photoInput=$("managementPhotoFile");
 const photoFile=photoInput?.files?.[0]||null;
 if(!name||!position)return msg("সদস্যের নাম ও পদবি লিখুন।","error");
 let photoUrl=photoInput?.dataset?.existingUrl||managementMembers.find(m=>String(m.id)===editingManagementId)?.photo_url||null;
 if(photoFile){
   if(!photoFile.type.startsWith("image/"))return msg("শুধু Image file নির্বাচন করুন।","error");
   if(photoFile.size>5*1024*1024)return msg("ছবির সাইজ 5MB-এর মধ্যে রাখুন।","error");
   const ext=(photoFile.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
   const path=`management/${me.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
   const upload=await db.storage.from("management-photos").upload(path,photoFile,{upsert:false,contentType:photoFile.type});
   if(upload.error)return msg("ছবি Upload হয়নি: "+upload.error.message+"। Storage SQL চালানো হয়েছে কি না দেখুন।","error");
   photoUrl=db.storage.from("management-photos").getPublicUrl(path).data.publicUrl;
 }
 const payload={
   name,position,
   department:$("managementDepartment").value.trim(),
   photo_url:photoUrl,
   responsibilities:$("managementResponsibilities").value.trim(),
   display_order:Number($("managementOrder").value||0),
   is_active:$("managementActive").checked
 };
 const result=editingManagementId
   ? await db.from("management_members").update(payload).eq("id",editingManagementId)
   : await db.from("management_members").insert({...payload,created_by:me.id});
 if(result.error)return msg("Management Member Save Error: "+result.error.message+" — Supabase migration চালানো হয়েছে কি না দেখুন।","error");
 msg(editingManagementId?"Management Member update হয়েছে।":"নতুন Management Member যোগ হয়েছে।","success");
 resetManagementForm();
 await loadAll();
}
async function deleteManagementMember(id){
 if(!requireMainAdmin())return;
 const m=managementMembers.find(x=>String(x.id)===String(id));
 if(!m||!confirm("এই Management Member-কে delete করবেন?"))return;
 const {error}=await db.from("management_members").delete().eq("id",id);
 if(error)return msg("Delete করা যায়নি: "+error.message,"error");
 msg("Management Member delete হয়েছে।","success");
 await loadAll();
}

// Main Render Function

async function loadMyProfileRequests(){
 const box=$("myProfileRequests");if(!box||!me)return;
 const {data,error}=await db.from("profile_edit_requests").select("id,status,admin_note,created_at").eq("player_id",me.id).order("created_at",{ascending:false}).limit(5);
 if(error){box.innerHTML='<small class="muted">Request status load করা যায়নি।</small>';return;}
 box.innerHTML=(data||[]).map(r=>'<div class="item"><div class="grow"><b>Profile Edit Request</b><small>'+esc(r.status.toUpperCase())+' · '+new Date(r.created_at).toLocaleString()+(r.admin_note?' · '+esc(r.admin_note):'')+'</small></div><span class="pill '+(r.status==="approved"?"":"gold")+'">'+esc(r.status)+'</span></div>').join("")||'<small class="muted">এখনো কোনো Edit Request নেই।</small>';
}
function ensurePlayerApprovalPanel(){
 if(!["admin","sub_admin"].includes(String(role).toLowerCase()))return;
 const area=$("adminProfileApprovalMount");if(!area)return;
 if(!$("playerApprovalPanel"))area.insertAdjacentHTML("beforeend",'<div class="card" id="playerApprovalPanel" style="margin-bottom:15px"><div class="head"><h3>Player Account Directory</h3><span class="pill">Admin & Sub Admin</span></div><div class="head"><h3>Tournament Registration Approvals</h3><span class="pill gold">Auction Applications</span></div><div id="tournamentRegistrationApprovalList" class="list"></div><p class="muted">Player নিজের Account Information নিজেই Update করতে পারবে। প্রয়োজন হলে Account Status পরিচালনা করুন।</p><div class="head"><h3>Gmail Recovery Requests</h3><span class="pill">Admin Only</span></div><div id="adminAccountRecoveryRequests" class="list"></div><div class="head"><h3>All Player Information</h3><span class="pill">Admin Only</span></div><p class="muted">সব Registered Player-এর নাম, ছবি, Gmail, eFootball ID, Device, Club, Role ও Account Status এখানে দেখা যাবে।</p><input id="adminPlayerSearch" oninput="renderAdminPlayerDirectory()" placeholder="নাম, Gmail, eFootball ID, Device বা Club দিয়ে খুঁজুন"><div id="adminRegisteredPlayers" class="list"></div></div>');
 loadProfileApprovalPanel();
}

async function loadProfileApprovalPanel(){
 if(!["admin","sub_admin"].includes(String(role).toLowerCase()))return;
 const playerBox=$("adminRegisteredPlayers");if(!playerBox)return;
 await renderTournamentRegistrationApprovals();
 const {data:directory,error:directoryError}=await db.rpc("aos_admin_player_directory");
 if(directoryError){playerBox.innerHTML='<div class="notice error">Player directory load হয়নি: '+esc(directoryError.message)+'</div>';return;}
 adminPlayerDirectory=directory||[];renderAdminPlayerDirectory();await renderAccountRecoveryRequests();
}

async function renderAccountRecoveryRequests(){
 const box=$("adminAccountRecoveryRequests");if(!box)return;if(String(role).toLowerCase()!=="admin"){box.innerHTML='<div class="empty">Gmail Recovery Request শুধু Main Admin দেখতে পারবেন।</div>';return;}
 const {data,error}=await db.from("aos_account_recovery_requests").select("*").eq("status","pending").order("created_at",{ascending:true});
 if(error){box.innerHTML='<div class="notice error">'+esc(error.message)+'</div>';return;}
 box.innerHTML=(data||[]).map(r=>{
  const p=adminPlayerDirectory.find(x=>String(x.efootball_id||"").trim().toLowerCase()===String(r.efootball_id||"").trim().toLowerCase());
  return '<article class="item admin-player-row"><div class="grow"><b>'+esc(r.display_name)+'</b><small>eFootball ID: '+esc(r.efootball_id)+' · Device: '+esc(r.device||"—")+' · Club: '+esc(r.club_name||"—")+'</small><small>Contact: '+esc(r.contact_email||"Not provided")+' · Submitted: '+new Date(r.created_at).toLocaleString()+'</small><small style="color:#d7ee82">Possible registered Gmail (Admin only): '+esc(p?.email||"No exact eFootball ID match")+'</small><small>'+esc(r.details||"")+'</small></div><button class="btn green" onclick="reviewAccountRecovery(&quot;'+r.id+'&quot;,&quot;reviewed&quot;)">Reviewed</button><button class="btn light" onclick="reviewAccountRecovery(&quot;'+r.id+'&quot;,&quot;closed&quot;)">Close</button></article>';
 }).join("")||'<div class="empty">কোনো Pending Gmail Recovery Request নেই।</div>';
}
async function reviewAccountRecovery(id,status){
 if(!requireMainAdmin())return;
 const {error}=await db.from("aos_account_recovery_requests").update({status,reviewed_at:new Date().toISOString(),reviewed_by:me.id}).eq("id",id);
 if(error)return msg("Request update হয়নি: "+error.message,"error");
 msg("Recovery Request update হয়েছে। Player-কে নিরাপদভাবে যোগাযোগ করুন।","success");
 await renderAccountRecoveryRequests();
}
function renderAdminPlayerDirectory(){
 const box=$("adminRegisteredPlayers");if(!box)return;
 const q=String($("adminPlayerSearch")?.value||"").trim().toLowerCase();
 const list=adminPlayerDirectory.filter(p=>[p.display_name,p.efootball_id,p.device,p.club_name,p.role,p.email].some(v=>String(v||"").toLowerCase().includes(q)));
 box.innerHTML=list.map(p=>'<article class="item admin-player-row">'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="Player photo" style="width:58px;height:58px;object-fit:cover;border-radius:50%;border:2px solid #b7d93a">':'<div class="avatar">👤</div>')+'<div class="grow"><b>'+esc(p.display_name||"Player")+'</b><small>Gmail: '+esc(p.email||"Not available")+' · eFootball ID: '+esc(p.efootball_id||"—")+' · Device: '+esc(p.device||"—")+' · Club: '+esc(p.club_name||"—")+'</small><small>Role: '+esc(p.role||"player")+' · Status: '+(p.is_active?'Active':'Inactive')+' · Joined: '+(p.created_at?new Date(p.created_at).toLocaleDateString():"—")+'</small></div>'+(p.is_active?'<button class="btn danger" onclick="removeRegisteredPlayer(&quot;'+p.id+'&quot;)">Deactivate</button>':'<button class="btn green" onclick="restoreRegisteredPlayer(&quot;'+p.id+'&quot;)">Activate</button>')+'</article>').join("")||'<div class="empty">কোনো Player পাওয়া যায়নি।</div>';
}
async function reviewProfileRequest(id,approve){
 if(!requireAdmin())return;
 const {data:r,error}=await db.from("profile_edit_requests").select("*").eq("id",id).eq("status","pending").maybeSingle();
 if(error||!r)return msg(error?.message||"Request পাওয়া যায়নি।","error");
 if(approve){
  const d=r.requested_data||{},allowed={display_name:d.display_name,efootball_id:d.efootball_id,device:d.device,club_name:d.club_name,avatar_url:d.avatar_url};
  Object.keys(allowed).forEach(k=>{if(allowed[k]===undefined)delete allowed[k];});
  const {error:updateError}=await db.from("profiles").update(allowed).eq("id",r.player_id);
  if(updateError)return msg("Profile approve হয়নি: "+updateError.message,"error");
 }
 const {error:reviewError}=await db.from("profile_edit_requests").update({status:approve?"approved":"rejected",reviewed_by:me.id,reviewed_at:new Date().toISOString()}).eq("id",id);
 if(reviewError)return msg(reviewError.message,"error");
 msg(approve?"Profile Edit অনুমোদন হয়েছে।":"Profile Edit Request বাতিল হয়েছে।","success");await loadAll();
}
async function restoreRegisteredPlayer(id){if(!requireAdmin())return;const {error}=await db.from("profiles").update({is_active:true}).eq("id",id);if(error)return msg("Player Activate হয়নি: "+error.message,"error");msg("Player আবার Active করা হয়েছে।","success");await loadAll();}
async function removeRegisteredPlayer(id){
 if(!requireAdmin())return;
 if(!confirm("এই Player-কে Website থেকে Remove করতে চাও?"))return;
 const {error}=await db.from("profiles").update({is_active:false}).eq("id",id);
 if(error)return msg("Player Remove হয়নি: "+error.message,"error");
 msg("Player Website থেকে Remove করা হয়েছে।","success");await loadAll();
}

function renderHomePlayer(p){
 const initial=esc((p.display_name||'?')[0].toUpperCase());
 const photo=p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="'+esc(p.display_name||'Player')+' photo" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'">':'';
 return '<div class="item home-player-item"><div class="home-player-avatar">'+photo+'<span '+(p.avatar_url?'style="display:none"':'')+'>'+initial+'</span></div><div class="grow"><b>'+esc(p.display_name||'Player')+'</b><small>'+esc(p.club_name||'Ancestor of Sylhet')+' · '+esc(p.efootball_id||'')+'</small></div><span class="pill">Player</span></div>';
}
const aosTournamentCategories=[{id:'solo',name:'Solo Tournament',icon:'👤',keys:['solo']},{id:'coop',name:'Co-op Tournament',icon:'🤝',keys:['coop','co-op']},{id:'duo',name:'Duo Tournament',icon:'👥',keys:['duo']},{id:'3v3',name:'3 vs 3',icon:'⚽',keys:['3 vs 3','3v3']},{id:'premier',name:'Premier League',icon:'🏆',keys:['premier league']},{id:'champions',name:'Champion League',icon:'🌟',keys:['champion league','champions league']},{id:'laliga',name:'La Liga',icon:'🇪🇸',keys:['la liga','laliga']},{id:'aos',name:'AOS Super League',icon:'🛡️',keys:['aos super league']}];
function openAOSTournamentCategory(id){aosSelectedCategory=id;go('tournamentHub');renderAOSTournamentHub();}
function renderAOSTournamentHub(){const box=$('tournamentHubContent');if(!box)return;if(!aosSelectedCategory){box.innerHTML='<div class="grid tournament-hub-grid">'+aosTournamentCategories.map(c=>'<button class="card tournament-hub-card" onclick="openAOSTournamentCategory(\''+c.id+'\')"><div class="tournament-hub-icon">'+c.icon+'</div><h3>'+esc(c.name)+'</h3><small>Open Tournament →</small></button>').join('')+'</div>';return;}const cat=aosTournamentCategories.find(c=>c.id===aosSelectedCategory);if(!cat)return;const list=tournaments.filter(t=>{const s=(String(t.name||'')+' '+String(t.type||'')).toLowerCase();return cat.keys.some(k=>s.includes(k));});box.innerHTML='<button class="btn light" onclick="aosSelectedCategory=\'\';renderAOSTournamentHub()">← All Categories</button><div class="head"><h2>'+cat.icon+' '+esc(cat.name)+'</h2><span class="pill">'+list.length+' Tournament(s)</span></div><div class="grid">'+list.map(t=>'<div class="card"><h3>'+esc(t.name)+'</h3><p class="muted">'+esc(t.season||'')+' · '+esc(t.status||'')+'</p><button class="btn" onclick="openTournament(\''+t.id+'\')">Open Tournament</button></div>').join('')+'</div>'+(list.length?'':'<div class="empty">এই Category-তে Tournament নেই। Admin Panel থেকে একই নাম/ধরনের Tournament তৈরি করুন।</div>');}
function render() {
  const adminArea=$("adminArea");if(adminArea&&!adminArea.classList.contains("hidden"))setAdminTab(activeAdminTab);
  const memoryAdmin=$("aosMemoryAdmin");if(memoryAdmin)memoryAdmin.classList.toggle("hidden",!(me&&["admin","sub_admin"].includes(String(role).toLowerCase())));const subNav=$("subAdminNavLink");if(subNav)subNav.classList.toggle("hidden",!(me&&String(role).toLowerCase()==="admin"));if(me&&String(role).toLowerCase()==="admin"&&$("subAdminManagement")&&!$("subAdminManagement").classList.contains("hidden"))loadSubAdminManagement();
  renderAOSMemories();
  loadCommunityFeed();
  renderAOSTournamentHub();
  renderPlayerTournamentRegistration();
  renderMatchPosterCenter();
  renderPublicPlayers();
  renderTeamDirectory();
  ensurePlayerApprovalPanel();
  renderAwards();
  renderManagement();
  renderHomeManagement();
  setupPlayerStatsAdminUI();
  setupAuctionTournamentSelect();
  setupAuctionArenaTournamentSelect();
  setupAuctionProfileSelect();
  renderAuctionControlPanel();

  populateTournamentSelects();
  setupTeamManagement();

 setupMemberAssignmentSelects();
renderTeamMemberList(); fillSelect(
    "resultMatch",
    matches,
    "-- Select Match --",
    m => m.id,
    m => `${m.home?.name || "Team"} vs ${m.away?.name || "Team"} | Round ${m.round_no} | ${m.stage || "League"}`
  );

$("nT").textContent=tournaments.length;
$("nP").textContent=players.length;
$("nM").textContent=matches.length;
const recentMatches=[...matches].sort((x,y)=>new Date(y.played_at||y.created_at||0)-new Date(x.played_at||x.created_at||0)).slice(0,5);
$("homeMatches").innerHTML=recentMatches.map(m=>`<div class="item"><div class="grow"><b>${esc(m.home?.name||"TBD")} vs ${esc(m.away?.name||"TBD")}</b><small>Round ${m.round_no||"—"} · ${esc(m.status||"scheduled")}</small></div><b>${m.home_score??"—"} : ${m.away_score??"—"}</b></div>`).join("")||'<div class="empty">এখনো কোনো Match/Fixture যোগ করা হয়নি।</div>';
const recentPlayers=[...players].filter(p=>p.display_name).slice(0,5);
$("homePlayers").innerHTML=recentPlayers.map(renderHomePlayer).join("")||'<div class="empty">এখনো কোনো Player Register করেনি।</div>';
const tc=tournaments.map(t=>`<div class="card"><span class="pill">${esc(t.type||"Tournament")}</span><h3>${esc(t.name)}</h3><p class="muted">${esc(t.season||"")} · ${esc(t.status||"")}</p><p class="muted">Entry: ${Number(t.entry_fee||0)} · Max: ${t.max_participants||"—"}</p><button class="btn" onclick="openTournament('${t.id}')">Open Tournament</button>${["admin","moderator","sub_admin"].includes(String(role).toLowerCase())?` <button class="btn light" onclick="deleteTournament('${t.id}')">Delete</button>`:""}</div>`).join("")||'<div class="empty">এখনো Tournament নেই</div>';$('homeTours').innerHTML=tc;$('tourList').innerHTML=tc;

$("playerList").innerHTML=players.map((p,i)=>`<div class="item"><div class="avatar">${esc((p.display_name||"?")[0])}</div><div class="grow"><b>${esc(p.display_name||"Player")}</b><small>${esc(p.club_name||"")} · ${esc(p.efootball_id||"")}</small></div><span class="pill">${esc(p.role||"player")}</span></div>`).join("")||'<div class="empty">কোনো Player নেই</div>';

$("matchList").innerHTML=matches.map(m=>`<div class="item"><div class="grow"><b>${esc(m.home?.name||"TBD")} vs ${esc(m.away?.name||"TBD")}</b><small>Round ${m.round_no} · ${esc(m.status)}</small></div><b>${m.home_score??"—"} : ${m.away_score??"—"}</b><small>${m.stage||"League"}</small></div>`).join("")||'<div class="empty">Fixture তৈরি হয়নি</div>';

$("standingList").innerHTML=`<div class="tablewrap"><table><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead><tbody>${standings.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.team?.name||"")}</td><td>${s.played}</td><td>${s.won}</td><td>${s.drawn}</td><td>${s.lost}</td><td>${s.goals_for}</td><td>${s.goals_against}</td><td>${s.goal_difference}</td><td><b>${s.points}</b></td></tr>`).join("")}</tbody></table></div>`;

// AUCTION ARENA
const arenaPlayers = auctionTournamentId
  ? auctionEligiblePlayers(auctionTournamentId).sort((a,b)=>(Number(a.serial_no||999999)-Number(b.serial_no||999999))||new Date(a.created_at)-new Date(b.created_at))
  : [];
const activeLotId=auctionRoom?.current_player_id||"";
const roomLive=auctionRoom?.room_status==="live";
const auctionStaff=["admin","moderator","sub_admin"].includes(String(role).toLowerCase());
const currentLot=arenaPlayers.find(a=>String(a.id)===String(activeLotId))||null;
const lotBids=currentLot?auctionBids.filter(b=>String(b.auction_player_id)===String(currentLot.id)).sort((x,y)=>Number(y.amount)-Number(x.amount)): [];
const highestBid=lotBids[0]||null;
const myBidTeams=auctionTeams.filter(t=>{const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id));return !!cfg&&(String(cfg.captain_id||"")===String(me?.id||"")||String(cfg.manager_id||"")===String(me?.id||""));});
const bidTeamOptions=myBidTeams.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join("");
const stage=Number(auctionRoom?.call_stage||0);
const stageLabels=["BIDDING","1","2","3","LAST CALL"];
const stageText=stageLabels[stage]||"WAITING";
const callSteps=["BID OPEN","1","2","3","LAST CALL"];
const bidTeamRows=auctionTeams.map(t=>{
  const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id))||{};
  const top=lotBids.filter(b=>String(b.team_id)===String(t.id)).sort((x,y)=>Number(y.amount)-Number(x.amount))[0];
  return {team:t,cfg,top};
}).sort((x,y)=>Number(y.top?.amount||0)-Number(x.top?.amount||0));
const bidTeamMarkup=bidTeamRows.map((x,i)=>'<div class="auction-team-bid-row '+(i===0&&x.top?'leading':'')+'">'+(x.team.logo_url?'<img src="'+esc(x.team.logo_url)+'">':'<div class="avatar">🏆</div>')+'<div class="grow"><b>'+esc(x.team.name)+'</b><small>'+(x.top?'Highest bid by this team':'No bid yet')+' · Left '+Number(x.cfg.budget_remaining??x.team.budget??0).toLocaleString()+'</small></div><strong>'+(x.top?Number(x.top.amount).toLocaleString():'—')+'</strong></div>').join("");
const callMarkup=callSteps.map((label,i)=>'<div class="auction-call-step '+(i<stage?'done':i===stage?'active':'')+' '+(i===4?'last':'')+'"><span>'+(i===4?'★':i===0?'↗':i)+'</span>'+label+'</div>').join("");
if(!auctionTournamentId){
  $("auctionList").innerHTML='<div class="empty">Auction Tournament নির্বাচন করলে Live Bidding Board দেখা যাবে।</div>';
   renderAuctionBidReactionBar();
}else{
  const playerPhoto=auctionPlayerPhoto(currentLot);
  const leadingTeam=highestBid?.team||null;
  const currentTeam=leadingTeam?'<div class="aos-live-leading">'+(leadingTeam.logo_url?'<img src="'+esc(leadingTeam.logo_url)+'">':'🏆')+'<span>Leading: '+esc(leadingTeam.name)+'</span></div>':'<div class="aos-live-leading">Waiting for the first bid</div>';
  const bidSelect=myBidTeams.length?'<select id="auctionLiveTeam"><option value="">Select Your Team</option>'+bidTeamOptions+'</select>':'<select disabled><option>Captain / Manager Access নেই</option></select>';
  const bidButton=currentLot&&currentLot.status==="available"&&roomLive&&myBidTeams.length?'<button class="btn green" onclick="placeBid(&#39;'+currentLot.id+'&#39;,$(&quot;auctionLiveTeam&quot;).value)">PLACE BID</button>':'<button class="btn green" disabled>PLACE BID</button>';
  const staffActions=currentLot&&auctionStaff&&stage>=4?'<button class="btn" onclick="buyPlayer(&#39;'+currentLot.id+'&#39;,$(&quot;auctionLiveTeam&quot;)?.value||&quot;&quot;)">CONFIRM SOLD</button>':'';
  const activePanel=currentLot?'<div class="aos-live-hero"><div class="aos-live-hero-top"><b>⚡ CURRENT PLAYER ON AUCTION</b><span class="aos-live-pill">'+(roomLive?'● '+stageText:'● '+String(auctionRoom?.room_status||'SETUP').toUpperCase())+'</span></div><div class="aos-live-player"><div class="aos-live-photo-wrap">'+(playerPhoto?'<img class="aos-live-photo" src="'+esc(playerPhoto)+'" alt="Auction player">':'<div class="aos-live-photo aos-live-placeholder">👤</div>')+'</div><div class="aos-live-bid-focus"><div class="aos-live-label">CURRENT BID</div><div class="aos-live-amount">'+(highestBid?'৳ '+Number(highestBid.amount).toLocaleString():'No Bid Yet')+'</div>'+currentTeam+'<div id="auctionBidReactionBar"></div><div class="aos-live-bid-controls">'+bidSelect+bidButton+staffActions+'</div></div><div class="aos-live-call-box"><b>AUCTION CALL</b><strong>'+stageText+'</strong><small>'+(roomLive?'Bidding is '+(stage>=4?'closing':'open'):'Auction is not live')+'</small></div></div><div class="aos-live-player-name"><div><h2>'+esc(auctionPlayerName(currentLot))+'</h2><p>'+esc(auctionPlayerDevice(currentLot))+' · eFootball ID: '+esc(auctionPlayerEfootballId(currentLot))+'</p></div><div><small>BASE PRICE</small><b>৳ '+Number(currentLot.base_price||0).toLocaleString()+'</b></div></div><div class="auction-call-track">'+callMarkup+'</div>'+(roomLive&&stage===4?'<div class="aos-last-call-countdown" style="margin-top:16px;padding:16px 18px;border:2px solid #c99b35;border-radius:16px;background:linear-gradient(135deg,#173d2d,#0d241a);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b style="display:block;color:#f4d477;font-size:clamp(14px,2vw,20px);letter-spacing:1px">⏳ LAST CALL · AUTO SOLD</b><small style="color:#e8e8df">১০ সেকেন্ডের মধ্যে নতুন Bid না এলে সর্বশেষ সর্বোচ্চ Bid করা Team Player-টি পাবে।</small></div><div style="min-width:82px;text-align:center"><strong id="auctionLastCallCountdown" style="font-size:clamp(38px,6vw,56px);line-height:1;color:#f6d36b;font-variant-numeric:tabular-nums">10</strong><small style="display:block;color:#fff">SECONDS</small></div></div>':'')+'</div>':'<div class="aos-live-hero"><div class="aos-live-hero-top"><b>⚡ LIVE AUCTION STAGE</b><span class="aos-live-pill">WAITING</span></div><div class="aos-live-wait">Admin এখনো কোনো Player Live করেননি।</div></div>';
  const soldCount=arenaPlayers.filter(p=>p.status==="sold").length;
  const squadPreview=auctionTeams.map(t=>{const cfg=auctionTeamSettings.find(x=>String(x.team_id)===String(t.id))||{};const sold=arenaPlayers.filter(p=>String(p.team_id)===String(t.id)&&p.status==="sold");const captain=players.find(p=>String(p.id)===String(cfg.captain_id||t.captain_id||""));return '<div class="aos-squad-preview">'+(t.logo_url?'<img src="'+esc(t.logo_url)+'">':'<span class="aos-team-placeholder">🏆</span>')+'<div class="grow"><b>'+esc(t.name)+'</b><small>'+(captain?'Captain: '+esc(captain.display_name)+' · ':'')+'Budget left: ৳ '+Number(cfg.budget_remaining??t.budget??0).toLocaleString()+'</small><div class="aos-mini-players">'+sold.slice(0,5).map(p=>auctionPlayerPhoto(p)?'<img src="'+esc(auctionPlayerPhoto(p))+'" title="'+esc(auctionPlayerName(p))+'">':'<span title="'+esc(p.profile?.display_name||'Player')+'">👤</span>').join('')+(sold.length>5?'<i>+'+(sold.length-5)+'</i>':'')+'</div></div><strong>'+sold.length+'</strong></div>';}).join("");
  const recentBids=[...auctionBids].filter(b=>arenaPlayers.some(p=>String(p.id)===String(b.auction_player_id))).sort((x,y)=>new Date(y.created_at||0)-new Date(x.created_at||0)).slice(0,7);
  const historyMarkup=recentBids.map((b,i)=>'<div class="aos-history-row"><span><b>'+(i+1)+'. '+esc(b.team?.name||'Team')+'</b><small>'+esc(auctionPlayerName(arenaPlayers.find(p=>String(p.id)===String(b.auction_player_id))))+'</small></span><strong>৳ '+Number(b.amount).toLocaleString()+'</strong><time>'+(b.created_at?new Date(b.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')+'</time></div>').join("")||'<div class="empty">Auction History এখনো খালি।</div>';
  const playerDetails=currentLot?'<div class="aos-player-details">'+(playerPhoto?'<img src="'+esc(playerPhoto)+'">':'<span>👤</span>')+'<div><b>'+esc(currentLot.profile?.display_name||'Auction Player')+'</b><small>'+esc(auctionPlayerDevice(currentLot))+'</small><small>eFootball ID: '+esc(auctionPlayerEfootballId(currentLot))+'</small><small>Serial #'+(currentLot.serial_no||'—')+' · '+esc(currentLot.status.toUpperCase())+'</small><small>Base Price: ৳ '+Number(currentLot.base_price||0).toLocaleString()+'</small><small>Sold Price: '+(currentLot.status==='sold'?'৳ '+Number(currentLot.sold_price||0).toLocaleString():'—')+'</small></div></div>':'<div class="empty">Current Player Live হলে Details দেখা যাবে।</div>';
  const bidTeamMarkup=bidTeamRows.map((x,i)=>'<div class="auction-team-bid-row '+(i===0&&x.top?'leading':'')+'">'+(x.team.logo_url?'<img src="'+esc(x.team.logo_url)+'">':'<div class="avatar">🏆</div>')+'<div class="grow"><b>'+esc(x.team.name)+'</b><small>'+(x.top?'Highest bid by this team':'No bid yet')+' · Left ৳ '+Number(x.cfg.budget_remaining??x.team.budget??0).toLocaleString()+'</small></div><strong>'+(x.top?'৳ '+Number(x.top.amount).toLocaleString():'—')+'</strong></div>').join("");
  const snapshot='<div class="aos-snapshot"><div><small>TEAMS</small><b>'+auctionTeams.length+'</b></div><div><small>PLAYER POOL</small><b>'+arenaPlayers.length+'</b></div><div><small>SOLD</small><b>'+soldCount+'</b></div></div>';
  $("auctionList").innerHTML='<div class="aos-live-dashboard"><div class="aos-live-dashboard-title"><div><small>ANCESTOR OF SYLHET</small><h2>🔨 AOS Auction Arena</h2><p>Live Player Auction · IPL Style</p></div><span class="aos-live-now"><i></i> AUCTION '+(roomLive?'LIVE':'READY')+'</span></div><div class="aos-live-layout"><main class="aos-live-main">'+activePanel+'<div class="aos-live-lower"><section class="aos-live-card"><h3>🏆 All Teams & Squad <span>'+auctionTeams.length+' Teams</span></h3>'+(squadPreview||'<div class="empty">এই Tournament-এ Team নেই।</div>')+'</section><section class="aos-live-card"><h3>ℹ️ Player Details</h3>'+playerDetails+'</section><section class="aos-live-card"><h3>📜 Auction History <span>Recent Bids</span></h3>'+historyMarkup+'</section></div></main><aside class="aos-live-right"><section class="aos-live-card"><h3>🏆 Team Bids</h3>'+(bidTeamMarkup||'<div class="empty">Team এখনো যুক্ত হয়নি।</div>')+'</section><section class="aos-live-card aos-live-voice-card"><div class="aos-voice-heading"><h3>🎙 Voice Room (Auction Chat)</h3><span id="auctionVoiceState" class="pill gold">Not Joined</span></div><p>Team Captains, Managers ও Members-এর Live Voice Room</p><div id="auctionVoiceControls" class="aos-voice-controls"><button class="btn green" onclick="joinAuctionVoice()">Join Voice Room</button></div><div id="auctionVoiceParticipants" class="list"><small class="muted">এখনো Voice Room-এ Join করা হয়নি।</small></div></section><section class="aos-live-card"><h3>📊 Auction Snapshot</h3>'+snapshot+'<div class="aos-snapshot-call"><small>CURRENT CALL</small><b>'+stageText+'</b></div></section></aside></div></div>';
  const voicePanel=$("auctionChatPanel");if(voicePanel)voicePanel.classList.add("hidden");

}
// ADMIN AUCTION PLAYER LIST
$("adminAuction").innerHTML=auctionPlayers.map(a=>`
  <div class="item">
    <div class="grow">
      <b>${esc(a.profile?.display_name||"Player")}</b>
      <small>
        Base: ${Number(a.base_price||0).toLocaleString()}
        · ${esc(a.status)}
      </small>
    </div>
  </div>
`).join("")||'<div class="empty">কোনো Auction Player নেই</div>';

$("champList").innerHTML = champions.map(c => `
  <div class="card">
    <span class="pill gold">🏆 CHAMPION</span>
    <h3>${esc(c.winner_name)}</h3>
    <p class="muted">Champion</p>
    <hr>
    <span class="pill">🥈 RUNNER-UP</span>
    <h3>${esc(c.runner_up || "Not Available")}</h3>
    <p class="muted">${esc(c.tournament_name)}</p>
  </div>
`).join("") || '<div class="empty">Champion record এখনো নেই</div>';

const normalizedRole=String(role||"player").trim().toLowerCase();$("adminGate").classList.toggle("hidden",["admin","moderator","sub_admin"].includes(normalizedRole));$("adminArea").classList.toggle("hidden",!["admin","moderator","sub_admin"].includes(normalizedRole));$("roleBadge").textContent=normalizedRole;
renderPlayerDashboard();
if(me)loadMyProfileRequests();

const selectedBracketId = $("bracketTournament")?.value;

const knockoutMatches = matches.filter(m =>
  m.stage === "knockout" &&
  (!selectedBracketId || String(m.tournament_id) === String(selectedBracketId))
);

if (!knockoutMatches.length) {
  $("bracketView").innerHTML =
    '<div class="empty">Knockout bracket তৈরি হয়নি</div>';
} else {
  const grouped = {};

  knockoutMatches.forEach(m => {
    const round = Number(m.round_no);
    if (!grouped[round]) grouped[round] = [];
    grouped[round].push(m);
  });

  const roundNumbers = Object.keys(grouped)
    .map(Number)
    .sort((a, b) => a - b);

  $("bracketView").innerHTML = roundNumbers.map((round, index) => {
    const roundMatches = grouped[round];
    const count = roundMatches.length;
    const remaining = roundNumbers.length - index - 1;

    let title = `Round ${index + 1}`;

    if (remaining === 0) title = "FINAL";
    else if (remaining === 1) title = "SEMI FINAL";
    else if (remaining === 2) title = "QUARTER FINAL";
    else if (remaining === 3) title = "ROUND OF 16";

    return `
      <div class="round">
        <b>${title}</b>

        ${roundMatches.map(m => `
          <div class="match">
            <div>
              ${String(m.winner_team_id) === String(m.home_team_id) ? "🏆 " : ""}
              ${esc(m.home?.name || "TBD")}
              <b>${m.home_score ?? "—"}</b>
            </div>

            <div>
              ${String(m.winner_team_id) === String(m.away_team_id) ? "🏆 " : ""}
              ${esc(m.away?.name || "TBD")}
              <b>${m.away_score ?? "—"}</b>
            </div>

            <small>${esc(m.status)}</small>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}

} // render() Function শেষ

async function deleteTournament(id) {
  if (!requireAdmin() || !confirm("এই tournament delete করবেন?")) return;

  const r = await db.from("tournaments").delete().eq("id", id);

  if (r.error) return msg(r.error.message, "error");

  await loadAll();
}

// Website Initialize
window.placeBid = placeBid;
window.buyPlayer = buyPlayer;
window.joinAuctionVoice=joinAuctionVoice;
window.leaveAuctionVoice=leaveAuctionVoice;
window.toggleAuctionVoiceMic=toggleAuctionVoiceMic;
window.toggleAuctionVoiceSpeaker=toggleAuctionVoiceSpeaker;
window.adminMuteAuctionVoiceUser=adminMuteAuctionVoiceUser;

init();

// AOS MATCH POSTER CENTER
const AOS_POSTER_LOGO_URL="https://bzjecjlevbcrjgwkbadi.supabase.co/storage/v1/object/public/site-assets/branding/aos-logo";
function matchPosterEntries(){
 const teamEntries=matches.map(m=>{
  const t=tournaments.find(x=>String(x.id)===String(m.tournament_id))||{};
  const h=teams.find(x=>String(x.id)===String(m.home_team_id))||m.home||{},a=teams.find(x=>String(x.id)===String(m.away_team_id))||m.away||{};
  return {id:m.id,kind:"team",homeName:h.name||m.home?.name||"Home Team",awayName:a.name||m.away?.name||"Away Team",homeImage:h.logo_url||m.home?.logo_url||"",awayImage:a.logo_url||m.away?.logo_url||"",tournament:t.name||"AOS Tournament",round:m.round_no,stage:m.stage||"League",status:m.status||"scheduled",homeScore:m.home_score,awayScore:m.away_score,createdAt:m.created_at};
 });
 const soloEntries=matchPosterSoloFixtures.map(f=>{
  const t=tournaments.find(x=>String(x.id)===String(f.tournament_id))||{},h=players.find(x=>String(x.id)===String(f.home_player_id))||{},a=players.find(x=>String(x.id)===String(f.away_player_id))||{};
  return {id:f.id,kind:"solo",homeName:h.display_name||"Player 1",awayName:a.display_name||"Player 2",homeImage:h.avatar_url||"",awayImage:a.avatar_url||"",tournament:t.name||"AOS Solo Tournament",round:f.round_no,stage:"Solo Match",status:f.status||"scheduled",homeScore:f.home_score,awayScore:f.away_score,createdAt:f.created_at};
 });
 return teamEntries.concat(soloEntries).sort((a,b)=>(Number(a.round||0)-Number(b.round||0))||new Date(a.createdAt||0)-new Date(b.createdAt||0));
}
function renderMatchPosterCenter(){
 const root=$("matchPosterList");if(!root)return;
 const rows=matchPosterEntries().filter(x=>{const f=$("matchPosterFilter")?.value||"all";return f==="all"||(f==="solo"?x.kind==="solo":x.kind==="team");});
 if(!rows.length){root.innerHTML='<div class="empty">এখনো কোনো Fixture পাওয়া যায়নি। Tournament Fixture তৈরি হলে এখানে VS Poster বানাতে পারবেন।</div>';return;}
 root.innerHTML=rows.map(x=>{
  const solo=x.kind==="solo",score=x.homeScore!==null&&x.homeScore!==undefined&&x.awayScore!==null&&x.awayScore!==undefined?'<span class="poster-score">'+x.homeScore+' : '+x.awayScore+'</span>':"";
  const h=x.homeImage?'<img src="'+esc(x.homeImage)+'" alt="">':'<span>👤</span>',a=x.awayImage?'<img src="'+esc(x.awayImage)+'" alt="">':'<span>👤</span>';
  return '<article class="match-poster-entry"><div class="match-poster-entry-head"><span class="pill '+(solo?"gold":"")+'">'+(solo?"SOLO MATCH":"TEAM MATCH")+'</span><span class="muted">'+esc(String(x.status||"scheduled").replace(/_/g," ").toUpperCase())+'</span></div><div class="match-poster-entry-tournament">'+esc(x.tournament)+'</div><div class="match-poster-entry-vs"><div class="match-poster-mini">'+h+'<b>'+esc(x.homeName)+'</b></div><strong>VS</strong><div class="match-poster-mini">'+a+'<b>'+esc(x.awayName)+'</b></div></div><div class="match-poster-entry-foot"><span>'+esc(x.stage||"Match")+' · Round '+esc(String(x.round||"—"))+'</span>'+score+'</div><div class="match-poster-entry-actions"><button class="btn green" onclick="downloadAOSMatchPoster(\''+x.id+'\',\''+x.kind+'\')">⬇ Download PNG</button><button class="btn light" onclick="shareAOSMatchPoster(\''+x.id+'\',\''+x.kind+'\')">↗ Share Poster</button></div></article>';
 }).join("");
}
function posterLoadImage(url){return new Promise(resolve=>{if(!url)return resolve(null);const i=new Image();i.crossOrigin="anonymous";i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=url;});}
function posterFitText(ctx,text,width,font){ctx.font=font;let s=String(text||"");while(s.length>3&&ctx.measureText(s).width>width)s=s.slice(0,-2)+"…";return s;}
function posterDrawImage(ctx,img,x,y,size,label){
 ctx.save();ctx.beginPath();ctx.arc(x+size/2,y+size/2,size/2,0,Math.PI*2);ctx.closePath();ctx.fillStyle="#173e32";ctx.fill();ctx.clip();
 if(img){const scale=Math.max(size/img.width,size/img.height),w=img.width*scale,h=img.height*scale;ctx.drawImage(img,x+(size-w)/2,y+(size-h)/2,w,h);}
 else{ctx.fillStyle="#e8d28b";ctx.font="bold 68px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText((label||"?").slice(0,1).toUpperCase(),x+size/2,y+size/2);}
 ctx.restore();ctx.strokeStyle="#e8c76d";ctx.lineWidth=7;ctx.beginPath();ctx.arc(x+size/2,y+size/2,size/2+2,0,Math.PI*2);ctx.stroke();
}
async function buildAOSMatchPoster(e){
 const [logo,home,away]=await Promise.all([posterLoadImage(AOS_POSTER_LOGO_URL),posterLoadImage(e.homeImage),posterLoadImage(e.awayImage)]);
 const c=document.createElement("canvas");c.width=1080;c.height=1350;const x=c.getContext("2d");
 const bg=x.createLinearGradient(0,0,0,1350);bg.addColorStop(0,"#080504");bg.addColorStop(.3,"#741e08");bg.addColorStop(.58,"#d3420b");bg.addColorStop(1,"#080403");x.fillStyle=bg;x.fillRect(0,0,1080,1350);
 const glow=x.createRadialGradient(540,570,20,540,570,680);glow.addColorStop(0,"#ffb13b99");glow.addColorStop(1,"#f34b0b00");x.fillStyle=glow;x.fillRect(0,0,1080,1350);
 // Stadium roof beams and floodlights.
 x.strokeStyle="#fa4b16";x.lineWidth=11;for(let i=0;i<5;i++){x.beginPath();x.moveTo(-80+i*25,0);x.lineTo(250+i*20,180);x.lineTo(830-i*20,180);x.lineTo(1160-i*25,0);x.stroke();}
 function lights(px,py,flip){x.save();x.translate(px,py);x.rotate(flip?-.3:.3);x.shadowColor="#ff9b45";x.shadowBlur=35;x.fillStyle="#fff0cf";x.fillRect(-72,-38,144,76);x.shadowBlur=0;for(let r=0;r<4;r++)for(let q=0;q<7;q++){x.fillStyle="#fff";x.beginPath();x.arc(-55+q*18,-25+r*16,4,0,7);x.fill();}x.restore();}
 lights(105,260,false);lights(975,260,true);
 x.globalAlpha=.18;for(let i=0;i<10;i++){x.fillStyle=i%2?"#ffe0a0":"#ff8c35";x.beginPath();x.moveTo(105,260);x.lineTo(220+i*55,790);x.lineTo(270+i*55,790);x.fill();x.beginPath();x.moveTo(975,260);x.lineTo(810-i*48,790);x.lineTo(860-i*48,790);x.fill();}x.globalAlpha=1;
 x.fillStyle="#130704";x.fillRect(0,760,1080,590);for(let i=0;i<130;i++){x.fillStyle=i%3?"#080504":"#351006";x.beginPath();x.arc((i*83)%1080,770+(i*47)%180,4+i%5,0,7);x.fill();}
 const shade=x.createLinearGradient(0,850,0,1350);shade.addColorStop(0,"#05030200");shade.addColorStop(1,"#050302f5");x.fillStyle=shade;x.fillRect(0,820,1080,530);
 // Lightning effect behind the VS.
 x.save();x.strokeStyle="#ffe08a";x.lineWidth=5;x.shadowColor="#ffd36c";x.shadowBlur=25;for(const d of [-1,1]){x.beginPath();x.moveTo(540,390);x.lineTo(540+d*60,455);x.lineTo(540+d*25,505);x.lineTo(540+d*125,570);x.lineTo(540+d*90,620);x.stroke();}x.restore();
 for(let i=0;i<55;i++){const a=i*2.4,r=25+(i%12)*13;x.fillStyle=i%2?"#ffb13b":"#fff0a6";x.globalAlpha=.3+(i%4)*.15;x.beginPath();x.arc(540+Math.cos(a)*r,530+Math.sin(a)*r,2+i%3,0,7);x.fill();}x.globalAlpha=1;
 x.strokeStyle="#ff8a36";x.lineWidth=5;x.strokeRect(26,26,1028,1298);x.strokeStyle="#ffffff40";x.lineWidth=2;x.strokeRect(43,43,994,1264);
 // Dedicated header spacing prevents the club name being hidden by the logo.
 if(logo){const z=100/Math.max(logo.width,logo.height),w=logo.width*z,h=logo.height*z;x.save();x.shadowColor="#fff";x.shadowBlur=16;x.drawImage(logo,540-w/2,58,w,h);x.restore();}
 x.textAlign="center";x.fillStyle="#fff";x.font="900 31px Arial";x.shadowColor="#000";x.shadowBlur=8;x.fillText("ANCESTOR OF SYLHET",540,190);x.shadowBlur=0;
 x.fillStyle="#ffca76";x.font="bold 18px Arial";x.fillText("OFFICIAL TOURNAMENT CENTER",540,222);
 x.fillStyle="#fff";x.font="900 76px Arial";x.shadowColor="#f85a16";x.shadowBlur=20;x.fillText("MATCH DAY",540,325);x.shadowBlur=0;
 x.fillStyle="#ffe0a0";x.font="bold 27px Arial";x.fillText(posterFitText(x,String(e.tournament||"AOS TOURNAMENT").toUpperCase(),850,"bold 27px Arial"),540,375);
 posterDrawImage(x,home,115,445,300,e.homeName);posterDrawImage(x,away,665,445,300,e.awayName);
 x.fillStyle="#100704dd";x.beginPath();x.roundRect(440,525,200,112,26);x.fill();x.fillStyle="#ffe08a";x.font="900 88px Arial";x.fillText("VS",540,610);
 x.fillStyle="#fff";x.font="900 34px Arial";x.shadowColor="#000";x.shadowBlur=10;x.fillText(posterFitText(x,e.homeName,440,"900 34px Arial"),265,805);x.fillText(posterFitText(x,e.awayName,440,"900 34px Arial"),815,805);x.shadowBlur=0;
 if(e.homeScore!==null&&e.homeScore!==undefined&&e.awayScore!==null&&e.awayScore!==undefined){x.fillStyle="#ffe08a";x.font="900 54px Arial";x.fillText(e.homeScore+" - "+e.awayScore,540,895);}else{x.fillStyle="#ffe0a0";x.font="bold 28px Arial";x.fillText(e.kind==="solo"?"PLAYER SHOWDOWN":"OFFICIAL FIXTURE",540,895);}
 x.strokeStyle="#ffb35b99";x.lineWidth=2;x.beginPath();x.moveTo(150,960);x.lineTo(930,960);x.stroke();
 x.fillStyle="#fff";x.font="bold 30px Arial";x.fillText(String(e.stage||"MATCH").toUpperCase()+"  •  ROUND "+(e.round||"—"),540,1030);
 x.fillStyle="#ffd18b";x.font="bold 23px Arial";x.fillText(String(e.status||"SCHEDULED").replace(/_/g," ").toUpperCase(),540,1080);
 x.fillStyle="#fff";x.font="bold 23px Arial";x.fillText("PLAY TOGETHER  •  GROW TOGETHER",540,1190);x.fillStyle="#ffbd69";x.font="bold 18px Arial";x.fillText("AOS OFFICIAL MATCH POSTER",540,1250);
 return c;
}
async function downloadAOSMatchPoster(id,kind){
 const e=matchPosterEntries().find(z=>String(z.id)===String(id)&&z.kind===kind);if(!e)return msg("Fixture পাওয়া যায়নি।","error");
 try{const c=await buildAOSMatchPoster(e),a=document.createElement("a");a.download="AOS-"+(kind==="solo"?"Solo":"Team")+"-VS-"+String(id).slice(0,8)+".png";a.href=c.toDataURL("image/png");a.click();msg("VS Poster PNG Download হয়েছে।","success");}catch(err){msg("Poster তৈরি হয়নি: "+err.message,"error");}
}
async function shareAOSMatchPoster(id,kind){
 const e=matchPosterEntries().find(z=>String(z.id)===String(id)&&z.kind===kind);if(!e)return msg("Fixture পাওয়া যায়নি।","error");
 try{const c=await buildAOSMatchPoster(e),blob=await new Promise(r=>c.toBlob(r,"image/png"));if(!blob)throw new Error("PNG তৈরি করা যায়নি");const f=new File([blob],"AOS-Match-"+String(id).slice(0,8)+".png",{type:"image/png"});
 if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[f]}))){await navigator.share({title:"AOS Match Poster",text:e.homeName+" vs "+e.awayName+" · "+e.tournament,files:[f]});}
 else{const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);msg("Direct Share সমর্থিত নয়, Poster Download হয়েছে।","success");}
 }catch(err){if(err.name!=="AbortError")msg("Poster Share হয়নি: "+err.message,"error");}
}
