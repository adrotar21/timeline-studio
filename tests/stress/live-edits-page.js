window.confirm=()=>true;window.liveEd=function(seed){let s=seed*7919+13;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return Math.floor(s/65536)%n};for(let i=0;i<3;i++)R(9);const A=App,p=A.proj,pick=()=>p.items[R(p.items.length)];if(!p.items.length||!p.swimlanes.length)return 0;const done=()=>{A.sched();A.autoSave();return 1};A._LICENSING_ENABLED=false;
 switch(R(12)){
  case 0:A.addItem(R(2)?'task':'milestone',U.addDays('2027-01-04',R(200)),p.swimlanes[R(p.swimlanes.length)].id,'',R(3));return 1;
  case 1:if(p.items.length<8)return 0;A.sel=[pick().id];A.deleteSel();return 1;
  case 2:case 3:case 4:A.sel=[pick().id,pick().id];A._nudgeSnapped=false;A.nudge(R(2)?'ArrowLeft':'ArrowRight',!!R(2));return 1;
  case 5:A.sel=[pick().id,pick().id];A.linkDepFromSel();return 1;
  case 6:{A.snap();const i=pick();i.name='N'+seed;i.progress=R(100);return done()}
  case 7:A.snap();A._setPin([pick()],!!R(2),!!R(2));return done();
  case 8:if(p.swimlanes.length<3||R(4))return 0;A._esl=p.swimlanes[R(p.swimlanes.length)];A.delSwM();return 1;
  case 9:A._esl=null;A._tmpSubs=[];A._tmpSlLinks=[];A._tmpDefSubId=null;A.$.sw_name.value='Lane '+seed;A.$.sw_color.value='#336699';A.saveSwM();return 1;
  case 10:A.undo();return 1;
  case 11:R(3)?A.redo():A.autoArrange('all');return 1;
 }};
