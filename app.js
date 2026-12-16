'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const heart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z"/></svg>';
const pin='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12Z"/><circle cx="12" cy="10" r="2.6"/></svg>';
const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>';
const prices=['不限','＜1500','1500–2500','2501–3500','＞3500'];
const ranges=[['',''],['',1499],[1500,2500],[2501,3500],[3501,'']];
const features=['押一付一','两厅','双卫','小程序入口'];
const areas=['不限','汉阳','经开'];
let homes=[],checked='',area=0,price=0,onlyFav=false,filters=new Set(),records={},toastTimer;
const key='jiangcheng-v1';
try{records=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
const notify=s=>{let t=$('toast');($('box').open?$('box'):document.body).append(t);t.textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.textContent='',2700)};
function save(){try{localStorage.setItem(key,JSON.stringify(records))}catch{notify('浏览器未允许存储，本次记录仅临时有效')}}
function prepare(h){
 const u=new URL(h.url),f=u.hostname==='m.fang.com',m=u.pathname.match(/\/(1|8)_(\d+)\.html$/),a=u.pathname.match(/^\/(g?fangyuan)\/(\d+)$/);
 if(!(f&&m||u.hostname==='wh.zu.anjuke.com'&&a)||u.protocol!=='https:')throw Error('链接格式错误');
 h.id=f?m[2]:a[2];h.source=f?'房天下':'安居客';h.mobile=f?h.url:'https://m.anjuke.com/wh/rent/'+h.id+'-'+(a[1]==='gfangyuan'?2:3)+'/';
 h.key=(f?'f':'a')+h.id;h.cash=h.pay?h.price*(1+h.pay):null;
 if(f){
 const direct=m[1]==='1';
 h.wx='weixin://dl/business/?appid=wxffbb41ec9b99a969&path=pages/zf/details/detail&query='+encodeURIComponent('city=wuhan&housetype=JUHE&houseid='+(direct?h.id:0)+'&groupid='+(direct?0:h.id)+'&sourcetype='+(direct?4:3));
 }
 return h;
}
function options(id,names,current){
 $(id).innerHTML=names.map((s,i)=>'<button data-filter="'+id+'" data-val="'+i+'" aria-pressed="'+(id==='more'?filters.has(i):current===i)+'">'+s+'</button>').join('');
}
function zones(){
 const list=[...new Set(homes.filter(h=>!area||h.district===areas[area]).map(h=>h.zone))].sort((a,b)=>a.localeCompare(b,'zh'));
 $('zone').innerHTML='<option value="">全部片区</option>'+list.map(z=>'<option>'+esc(z)+'</option>').join('');
}
function status(h){
 if(/疑似|另一平台|挂牌相似|跨平台|61.63㎡/.test(h.note)||h.note.includes('可能与'))return ['疑似重复','warn'];
 if(h.floor.includes('冲突')||h.con.includes('不一致'))return ['信息冲突','warn'];
 if(h.size<45)return ['核实两卧','warn'];
 if(h.tag.includes('已核验'))return [h.tag.includes('房本')?'平台核房本':'平台核备案',''];
 return [h.wx?'原页可查':'检索快照','gray'];
}
function summary(h){return '<p class="summary">'+[h.room,h.size+'㎡',h.face,h.floor].map(esc).join(' · ')+'</p><div class="line"><span class="rent"><small>¥ </small>'+h.price.toLocaleString('en-US')+'<small> /月</small></span><span class="cash">'+(h.cash?'押一付'+(h.pay===3?'三':'一')+' · 首笔租押 ¥'+h.cash.toLocaleString('en-US'):'押付待问')+'</span></div><div class="analysis"><p><em>优点</em>'+esc(h.pro)+'</p><p><em>短板</em>'+esc(h.con)+'</p></div>'}
function links(h,detail=false){
 const mobile=matchMedia('(max-width: 760px)').matches||/Android|iPhone|iPad/i.test(navigator.userAgent);
 const url=mobile?h.mobile:h.url;
 return '<div class="buttons">'+(detail?'':'<button class="btn" data-show="'+h.key+'">详情 / 记录</button>')+
 (h.wx?'<a class="btn wx" data-wx href="'+esc(h.wx)+'">微信小程序</a>':'')+
 '<a class="btn blue" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">看原帖 '+arrow+'</a></div>';
}
function card(h){
 const r=records[h.key]||{},[tag,c]=status(h);
 return '<article id="'+h.key+'"><div class="line"><div class="loc">'+pin+esc(h.district+' · '+h.zone)+' <span class="tag '+c+'">'+tag+'</span></div><button data-love="'+h.key+'" class="heart '+(r.love?'liked':'')+'" aria-label="收藏'+esc(h.name)+'" aria-pressed="'+!!r.love+'">'+heart+'</button></div><h3>'+esc(h.name)+'</h3>'+summary(h)+'<div class="bottom"><div class="line meta"><span>'+h.source+' · '+h.date.slice(5).replace('-','/')+' 更新</span><span>'+esc(r.status||'')+(r.note?' · 已记备注':'')+'</span></div>'+links(h)+'</div></article>';
}
function render(){
 options('area',areas,area);options('price',prices,price);options('more',features);
 $('fav').setAttribute('aria-pressed',onlyFav);$('num').textContent=homes.filter(h=>records[h.key]?.love).length;
 const min=+$('low').value||0,max=$('high').value===''?Infinity:+$('high').value,z=$('zone').value,q=$('keyword').value.trim().toLowerCase();
 const checks=[h=>h.pay===1,h=>h.room.includes('2厅'),h=>h.room.includes('2卫'),h=>!!h.wx];
 const list=homes.filter(h=>(!area||areas[area]===h.district)&&(!z||h.zone===z)&&(!onlyFav||records[h.key]?.love)&&h.price>=min&&h.price<=max&&[...filters].every(i=>checks[i](h))&&[h.zone,h.name,h.district,h.id,h.source].join(' ').toLowerCase().includes(q));
 const sort=$('sort').value;
 list.sort(({date:a,...x},{date:b,...y})=>({asc:x.price-y.price,desc:y.price-x.price,size:y.size-x.size,cash:(x.cash??Infinity)-(y.cash??Infinity)}[sort]||b.localeCompare(a)));
 $('count').innerHTML=(onlyFav?'收藏 ':'共 ')+'<b>'+list.length+'</b> 条'+(onlyFav?'':'挂牌');
 $('grid').innerHTML=list.map(card).join('');
 $('empty').hidden=!!list.length;
 $('empty').innerHTML=(min>max?'最低租金超过了最高租金':onlyFav?'当前条件下没有收藏的房源':'没有符合条件的挂牌')+'　<button id="reset">查看全部</button>';
}
function reset(){
 area=price=0;filters.clear();onlyFav=false;['keyword','low','high'].forEach(i=>$(i).value='');$('sort').value='date';zones();render();
}
function show(title,content){
 $('body').innerHTML='<h2 id="heading">'+esc(title)+'</h2>'+content;
 if(!$('box').open)$('box').showModal();$('box').scrollTop=0;
}
let active;
function detail(h){
 active=h;
 const r=records[h.key]||{};
 const map='https://uri.amap.com/search?keyword='+encodeURIComponent('武汉 '+h.name)+'&city='+encodeURIComponent('武汉')+'&view=map';
 show(h.name,'<p>'+esc(h.district+' · '+h.zone+'　'+h.date+' 更新')+'</p>'+summary(h)+'<h3>看房前先问</h3><p>'+esc(h.note)+'</p><p>'+esc(h.tag)+' · 未联系确认空置</p>'+links(h,true)+
 '<small>'+(h.wx?'若微信未打开，请用手机浏览器重试，或进原帖点「打开小程序」。':'在手机原帖查找「通过小程序咨询」。平台可能要求验证，或只提供 App 入口。')+'</small>'+
 '<p class="code">'+h.source+' · '+h.id+'　<button class="link" data-copy="id">复制编号</button></p>'+
 '<div class="buttons"><button class="btn" data-copy="message">复制询房话术</button><a class="btn" target="_blank" rel="noreferrer" href="'+map+'">地图搜小区</a></div>'+
 '<div class="buttons"><button class="btn" data-copy="share">分享这条</button>'+(h.wx?'':'<a class="btn" href="'+esc(h.url)+'" target="_blank" rel="noreferrer">电脑版原帖</a><a class="btn" href="'+esc(h.mobile)+'" target="_blank" rel="noreferrer">手机原帖</a>')+'</div>'+
 '<div class="line"><h3>我的看房记录</h3><select id="status" aria-label="联系状态">'+['未联系','已联系','已约看','已看房','已出租','不考虑'].map(v=>'<option '+(v===r.status?'selected':'')+'>'+v+'</option>').join('')+'</select></div><p><textarea rows="2" placeholder="备注具体楼层、约看时间或谈价结果" aria-label="私人备注" id="memo"></textarea></p><small>自动保存在本浏览器，分享链接不含你的记录。</small>');
 $('memo').value=r.note||'';
 $('memo').oninput=$('status').onchange=()=>{records[h.key]={...records[h.key],status:$('status').value,note:$('memo').value};save();render()};
}
function description(){
 show('房源从哪里来','<p>最近整理于 '+esc(checked)+'。仅收录武汉汉阳和经开（沌口）的整租两居，采集不设租金上限。每一条对应一条挂牌，同屋多发可能重复。</p><h3>如何判断可信度</h3><p>房天下按公开详情核对，安居客主要依据房源检索快照。房本或备案标记由平台提供。排除已知下架、明显户型矛盾和声明使用相似图片的帖子。</p><p>优缺点依据原帖和楼层、朝向、面积等信息整理，未现场验房。请先确认同一套房的近期实拍、可入住日期及费用。</p><h3>费用和时间</h3><p>首笔租押只算首期租金加押金，另收的费用见详情。未披露押付方式的排在首笔排序末尾。卡片日期为平台标注的更新日，未核实当前空置。默认仅展示最近14天更新的挂牌。</p><h3>手机查看</h3><p>房天下提供尝试唤起微信的按钮。安居客可进手机原帖寻找小程序入口。平台可能要求验证，无法打开时可复制编号或小区名搜索。</p>');
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button,a');if(!el)return;const d=el.dataset,i=+d.val;
 if(d.filter){
 if(d.filter==='area'){area=i;zones()}
 if(d.filter==='price'){price=i;[$('low').value,$('high').value]=ranges[i]}
 if(d.filter==='more')filters.has(i)?filters.delete(i):filters.add(i);
 render();
 }
 if(d.love){const r=records[d.love]??={};r.love=!r.love;save();render()}
 if(d.show)detail(homes.find(h=>h.key===d.show));
 if('wx'in d)notify('若微信未唤起，请点「看原帖」');
 if(d.copy&&active){
 const h=active;
 const txt=d.copy==='id'?h.id:d.copy==='message'?'您好，'+h.name+'这套'+h.size+'㎡的'+h.room+'，'+h.price+'元/月整租还在吗？能否发一段近期全屋实拍，确认两个卧室、具体楼层、押付和全部费用？只看这套，谢谢。':location.origin+location.pathname+'#'+h.key;
 try{await navigator.clipboard.writeText(txt);notify(d.copy==='share'?'已复制房源分享链接':'已复制')}catch{window.prompt('复制以下内容',txt)}
 }
 if(el.id==='fav'){onlyFav=!onlyFav;render()}
 if(el.id==='clear'||el.id==='reset')reset();
 if(el.id==='info'||el.id==='explain')description();
 if(el.id==='qr')show('手机扫码看房','<img src="site.svg" alt="本站二维码"><p>扫码打开整份清单。收藏和看房记录保存在各自设备上。</p>');
 if(el.id==='close')$('box').close()
});
$('box').onclick=e=>{if(e.target===$('box'))$('box').close()};
$('star').innerHTML=heart;
$('low').oninput=$('high').oninput=()=>{price=$('low').value||$('high').value?-1:0;render()};
$('keyword').oninput=$('zone').onchange=$('sort').onchange=render;
fetch('homes.json',{cache:'no-store'}).then(r=>r.json()).then(data=>{
 checked=data.checked;
 const now=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const limit=Math.max(Date.parse(checked),Date.parse(now))-13*86400000;
 homes=data.homes.filter(h=>Date.parse(h.date)>=limit).map(prepare);
 $('asof').textContent=checked.replaceAll('-','.')+' 整理 · 空置待确认';
 zones();render();
 const h=homes.find(h=>'#'+h.key===location.hash);if(h)detail(h);
 if(!homes.length)$('empty').textContent='暂时没有近14天的挂牌，请等待数据更新。';
}).catch(()=>{$('asof').textContent='数据加载失败，请刷新重试';$('empty').hidden=false;$('empty').innerHTML='<a href="./">重新加载</a>'});
