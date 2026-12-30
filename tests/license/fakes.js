/* A small Stripe and a D1 database for the license tests. The Stripe here keeps state (sessions, subscriptions,
   invoices, coupons) and refuses parameters the real one would refuse, as far as the service uses them. */
const crypto=require('crypto');

function makeDB(schema){
  const{DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const stmt=(sql,args)=>({
    bind:(...a)=>stmt(sql,a),
    _run(){
      const s=db.prepare(sql),o={};(args||[]).forEach((v,i)=>{if(v===undefined)throw new Error('D1_TYPE_ERROR: undefined at ?'+(i+1));o['?'+(i+1)]=v});
      const p=args&&args.length?[o]:[];
      if(/^\s*(select|with)/i.test(sql))return{results:s.all(...p).map(r=>({...r})),meta:{changes:0}};
      const r=s.run(...p);return{results:[],meta:{changes:Number(r.changes)}};
    },
    async first(){return api.fail?api._boom():this._run().results[0]||null},
    async all(){return api.fail?api._boom():this._run()},
    async run(){return api.fail?api._boom():this._run()},
  });
  const api={fail:false,_boom(){throw new Error('D1_ERROR: down')},prepare:sql=>stmt(sql,null),raw:db,
    async batch(l){if(api.fail)api._boom();db.exec('BEGIN');try{const r=l.map(x=>x._run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
  return api;
}

function makeStripe(clock){
  const S={products:{},prices:[],coupons:{},hooks:[],sessions:{},subs:{},invoicePayments:{},calls:[],mails:[],mailCalls:0,payPage:'https://checkout.stripe.com/c/pay/x',down:false,mailDown:false,n:0,used:0};
  const id=p=>p+'_'+(++S.n)+'x'.repeat(12);
  const DAY=86400,YEAR=365*DAY;
  const parse=q=>{const o={};for(const[k,v]of new URLSearchParams(q)){const path=k.replace(/\]/g,'').split('[');let at=o;path.slice(0,-1).forEach(p=>{at=at[p]=at[p]||{}});at[path[path.length-1]]=v}return o};
  const res=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
  const err=(status,code,message)=>res(status,{error:{code,message:message||code,type:'invalid_request_error'}});
  const coupon=c=>({...c,valid:!c.max_redemptions||S.used<Number(c.max_redemptions)});
  S.fetch=async(url,init)=>{
    const u=new URL(url),m=init.method;
    if(u.hostname==='api.resend.com'){S.mailCalls++;if(S.mailDown)return res(500,{});const b=JSON.parse(init.body),k=init.headers['Idempotency-Key'];if(!S.mails.some(x=>x.k===k))S.mails.push({k,...b});return res(200,{id:'m'})}
    if(u.hostname!=='api.stripe.com')throw new Error('unexpected address '+url);
    const path=u.pathname.replace('/v1/',''),p=parse(m==='POST'?init.body:u.search);S.calls.push(m+' '+path);
    if(S.down)return err(500,'api_error');
    let x;
    if(m==='POST'&&path==='products'){if(S.products[p.id])return err(400,'resource_already_exists');S.products[p.id]=p;return res(200,p)}
    if(m==='GET'&&path==='prices')return res(200,{data:S.prices.filter(y=>y.lookup_key===p.lookup_keys[0])});
    if(m==='POST'&&path==='prices'){x={...p,id:id('price')};S.prices.push(x);return res(200,x)}
    if(m==='POST'&&path==='coupons'){if(S.coupons[p.id])return err(400,'resource_already_exists');S.coupons[p.id]=p;return res(200,p)}
    if(m==='GET'&&path.startsWith('coupons/')){x=S.coupons[path.slice(8)];return x?res(200,coupon(x)):err(404,'resource_missing')}
    if(path==='webhook_endpoints'){if(m==='GET')return res(200,{data:S.hooks.map(({secret,...h})=>h)});x={id:id('we'),url:p.url,status:'enabled',secret:'whsec_'+crypto.randomBytes(12).toString('hex'),events:Object.values(p.enabled_events)};S.hooks.push(x);return res(200,x)}
    if(m==='DELETE'&&path.startsWith('webhook_endpoints/')){S.hooks=S.hooks.filter(h=>h.id!==path.slice(18));return res(200,{deleted:true})}
    if(m==='POST'&&path==='checkout/sessions'){
      const c=p.discounts&&S.coupons[p.discounts[0].coupon];
      if(S.beforeSession){S.beforeSession();S.beforeSession=null}
      if(c&&!coupon(c).valid)return err(400,'coupon_expired');
      if(!S.prices.some(y=>y.id===p.line_items[0].price))return err(400,'resource_missing');
      x={id:id('cs_test'),object:'checkout.session',status:'open',created:clock(),metadata:p.metadata,_p:p,subscription:null,url:S.payPage};S.sessions[x.id]=x;return res(200,x);
    }
    if(m==='GET'&&path.startsWith('checkout/sessions/')){x=S.sessions[path.slice(18)];if(!x)return err(404,'resource_missing');const{_p,...pub}=x;return res(200,{...pub,subscription:x.subscription&&p.expand?S.subs[x.subscription]:x.subscription})}
    if(m==='GET'&&path.startsWith('subscriptions/')){x=S.subs[path.slice(14)];return x?res(200,x):err(404,'resource_missing')}
    if(m==='DELETE'&&path.startsWith('subscriptions/')){x=S.subs[path.slice(14)];if(!x||x.status==='canceled')return err(404,'resource_missing');x.status='canceled';x.ended_at=clock();return res(200,x)}
    if(m==='GET'&&path==='invoice_payments'){x=S.invoicePayments[p.payment.payment_intent];return res(200,{data:x?[{invoice:x}]:[]})}
    return err(404,'unknown_path',m+' '+path);
  };
  /* What people and time do */
  S.pay=(sessionId,email)=>{
    const s=S.sessions[sessionId],t=clock(),sub={id:id('sub'),status:'trialing',start_date:t,cancel_at:null,cancel_at_period_end:false,ended_at:null,metadata:s._p.subscription_data.metadata,items:{data:[{current_period_start:t,current_period_end:t+Number(s._p.subscription_data.trial_period_days)*DAY}]}};
    S.subs[sub.id]=sub;Object.assign(s,{status:'complete',subscription:sub.id,customer:id('cus'),customer_details:{email}});if(s._p.discounts)S.used++;return sub;
  };
  S.renew=(sub,ok=true)=>{const it=sub.items.data[0];it.current_period_start=it.current_period_end;it.current_period_end=it.current_period_start+YEAR;sub.status=ok?'active':'past_due';const inv={id:id('in'),parent:{subscription_details:{subscription:sub.id}},lines:{data:[{period:{start:it.current_period_start,end:it.current_period_end}}]}},pi=id('pi');S.invoicePayments[pi]=inv;return{inv,pi}};
  S.sign=(body,secret,t)=>'t='+t+',v1='+crypto.createHmac('sha256',secret).update(t+'.'+body).digest('hex');
  return S;
}
module.exports={makeDB,makeStripe};
