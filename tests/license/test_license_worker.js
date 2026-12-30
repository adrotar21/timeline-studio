#!/usr/bin/env node
/* License service (worker-license/): the real Worker code against a real SQLite database and a stand-in Stripe.
   Run: node tests/license/test_license_worker.js */
const fs=require('fs'),path=require('path');
const{assert,assertT,assertF,assertIncludes,assertNotIncludes,section,summary}=require('../helpers/assert');
const emit=process.emitWarning;process.emitWarning=(w,...a)=>/SQLite/.test(String(w))?undefined:emit.call(process,w,...a);
try{require('node:sqlite')}catch(e){console.log('Skipped: needs Node 22.5 or later');process.exit(0)}
const{makeDB,makeStripe}=require('./fakes');
const root=path.join(__dirname,'../..'),DAY=86400,site=path.join(root,'../timeline-studio-landing/index.html'); // the website, if it is next to this folder

(async()=>{
const W=await import('file://'+path.join(root,'worker-license/license-worker.js'));
const schema=fs.readFileSync(path.join(root,'worker-license/schema.sql'),'utf8');
/* The Worker reads Date.now(): time can be moved */
const real=Date.now;let skew=0;Date.now=()=>real()+skew*1000;
const t=()=>Math.floor(Date.now()/1000);
const world=(over={})=>{
  skew=0;const DB=makeDB(schema),S=makeStripe(t),jobs=[];
  const env={DB,FETCH:S.fetch,MODE:'test',STRIPE_KEY:'sk_test_abc',BASE:'https://lic.test',SITE:'https://site.test',APP_ORIGIN:'https://app.test',RESEND_KEY:'re_x',MAIL_FROM:'Timeline Studio <licenses@site.test>',SUPPORT:'help@site.test',...over};
  const ctx={waitUntil:p=>jobs.push(p)},settle=async()=>{while(jobs.length)await jobs.shift()};
  const req=async(method,p,body,headers)=>{const r=await W.default.fetch(new Request(env.BASE+p,{method,body,headers}),env,ctx);await settle();return r};
  const check=async key=>{const r=await req('POST','/v1/check',JSON.stringify({key}));return{status:r.status,...await r.json()}};
  const event=async(type,object,o={})=>{const body=JSON.stringify({id:'evt',type,livemode:!!o.live,data:{object}});const at=o.at||t();return(await req('POST','/stripe',body,{'Stripe-Signature':o.sig||S.sign(body,o.secret||S.hooks[0].secret,at)})).status};
  const buy=async()=>{const r=await req('POST','/buy');return{r,s:Object.values(S.sessions).pop()}};
  const customer=async(email='Pat@Example.com')=>{const{s}=await buy(),sub=S.pay(s.id,email);await event('checkout.session.completed',{id:s.id});return{s,sub,l:row(sub.id)}};
  const row=id=>DB.raw.prepare('SELECT * FROM licenses WHERE subscription=?').get(id);
  const hourly=async()=>{await W.default.scheduled({},env,ctx);await settle()};
  const conf=n=>(DB.raw.prepare('SELECT value FROM config WHERE name=?').get(n)||{}).value;
  return{env,DB,S,req,check,event,buy,customer,row,hourly,conf};
};

section('Keys');
{
  const k=W.newKey('TLS');assertT('shape',/^TLS(-[0-9A-HJKMNP-TV-Z]{5}){4}$/.test(k));
  assert('10,000 keys, all different',new Set(Array.from({length:10000},()=>W.newKey('TLS'))).size,10000);
  assert('as typed',W.readKey('  '+k.toLowerCase().replace(/-/g,' ')+' ','TLS'),k);
  assert('without the first part',W.readKey(k.slice(4),'TLS'),k);
  assert('O, I and L are read as 0, 1, 1',W.readKey('TLS-OIL00-00000-00000-00000','TLS'),'TLS-01100-00000-00000-00000');
  for(const bad of['','x',null,5,{},'TLS-1234','TST'+k.slice(3),'38b1460a-5104-4067-a91d-77b872934d51','A'.repeat(1e4)])assert('not a key: '+String(bad).slice(0,20),W.readKey(bad,'TLS'),null);
  assert('masked address',W.maskEmail('pat@example.com'),'p•••@example.com');
}

section('Set-up in Stripe');
{
  const w=world();await w.buy();
  assert('one product',Object.keys(w.S.products).length,1);assert('price',w.S.prices[0].unit_amount,'14900');assert('yearly',w.S.prices[0].recurring.interval,'year');
  const c=Object.values(w.S.coupons)[0];assert('founder: $50 off',c.amount_off,'5000');assert('founder: first 100',c.max_redemptions,'100');assert('founder: first 12 months',c.duration+c.duration_in_months,'repeating12');
  assert('one webhook',w.S.hooks.length,1);assert('its address',w.S.hooks[0].url,'https://lic.test/stripe');
  const before=w.S.calls.length;await w.buy();assertT('second time: nothing made again',!w.S.calls.slice(before).some(x=>/products|prices|webhook/.test(x)));
  w.DB.raw.exec("DELETE FROM config");await w.buy();assert('after losing its notes: still one price',w.S.prices.length,1);assert('and one working webhook',w.S.hooks.length,1);
  assert('whose secret it knows',JSON.parse(w.conf('webhook')).secret,w.S.hooks[0].secret);
  const w2=world();await Promise.all([w2.buy(),w2.buy(),w2.buy()]);assert('three buyers at once: one webhook',w2.S.hooks.length,1);
  const w3=world();await w3.hourly();assert('the hourly run sets it up without a buyer',w3.S.hooks.length,1);
}

section('Checkout');
{
  const w=world(),{r,s}=await w.buy();
  assert('sends the buyer to Stripe',r.status+' '+r.headers.get('Location'),'303 https://checkout.stripe.com/c/pay/x');
  assert('30 days free',s._p.subscription_data.trial_period_days,'30');assert('Stripe is the seller',s._p.managed_payments.enabled,'true');assert('founder price',s._p.discounts[0].coupon,'tls_founder100');
  assert('counted as started',w.DB.raw.prepare('SELECT state FROM checkouts').get().state,'started');
  await w.event('checkout.session.expired',{id:s.id});assert('and as given up',w.DB.raw.prepare('SELECT state FROM checkouts').get().state,'expired');
  assertIncludes('offer',await(await w.req('GET','/v1/offer')).text(),'"founder":true,"first":9900,"then":14900');
  w.S.used=100;const b=await w.buy();assertT('after 100: full price',!b.s._p.discounts);assert('noted',b.s.metadata.founder,'0');
  assertIncludes('offer says so',await(await w.req('GET','/v1/offer')).text(),'"founder":false');
  w.S.used=99;w.S.beforeSession=()=>{w.S.used=100};const c=await w.buy();assert('someone else takes the last one meanwhile: still sold',c.r.status,303);assertT('at full price',!c.s._p.discounts);
  w.S.down=true;const d=await w.buy();assert('Stripe is down',d.r.status,503);assertIncludes('says no charge',await d.r.text(),'haven’t been charged');w.S.down=false;
  assertIncludes('the reason is kept',w.conf('last_error'),'buy: Stripe 500');
  const off=world({SALES:'off'});assert('switched off',(await off.buy()).r.status,503);
  const none=world({STRIPE_KEY:undefined});assert('no Stripe key yet',(await none.buy()).r.status,503);assertIncludes('status says so',await(await none.req('GET','/v1/status')).text(),'"stripe":"no key"');
  const mix=world({STRIPE_KEY:'sk_live_abc'});assert('a live key in the test copy is never used',(await mix.buy()).r.status+' '+mix.S.calls.length,'503 0');
  const mix2=world({MODE:'live'});assert('nor a test key in the real one',(await mix2.buy()).r.status+' '+mix2.S.calls.length,'503 0');
}

section('From payment to key');
{
  const w=world(),{s,sub,l}=await w.customer();
  assertT('a key is made',/^TST-/.test(l.key));assert('for the buyer',l.email,'pat@example.com');
  const c=await w.check(l.key);assertT('it works',c.valid);assert('tier',c.tier,'boardroom');assertT('trial',c.trial&&c.renews);assert('ends in 30 days',Math.round((new Date(c.expiresAt)-Date.now())/864e5),30);
  assertNotIncludes('the full address is not told to key holders',JSON.stringify(c),'pat@');
  assert('one email',w.S.mails.length,1);assert('to the buyer',w.S.mails[0].to[0],'pat@example.com');assertIncludes('with the key',w.S.mails[0].text,l.key);assertIncludes('and a link',w.S.mails[0].html,'https://app.test/#license='+l.key);
  const terms='$99 for the first year and $149 a year after that, plus tax where it applies. Cancel anytime.';
  assertIncludes('email: what a founder pays',w.S.mails[0].text,terms);assertIncludes('in the styled version too',w.S.mails[0].html,terms);assertIncludes('and how to cancel',w.S.mails[0].text,'app.link.com');assertIncludes('styled',w.S.mails[0].html,'app.link.com');
  assertIncludes('the pricing page says the same',fs.existsSync(site)?fs.readFileSync(site,'utf8'):terms,terms);
  {const v=world();await v.buy();v.S.used=100;const c=await v.customer();const m=v.S.mails[0];assertIncludes('email at full price',m.text,'it’s $149 a year, plus tax');assertNotIncludes('without the founder price',m.text+m.html,'$99');
   const h=await(await v.req('GET','/thanks?session_id='+c.s.id)).text();assertIncludes('thank-you page at full price',h,'$149 a year, plus tax');assertNotIncludes('without the founder price',h,'$99')}
  await w.event('checkout.session.completed',{id:s.id});await w.event('checkout.session.completed',{id:s.id});
  assert('told three times: one license',w.DB.raw.prepare('SELECT COUNT(*) n FROM licenses').get().n,1);assert('and one email, asked for once',w.S.mailCalls,1);
  assert('checkout completed',w.DB.raw.prepare('SELECT state FROM checkouts').get().state,'completed');
  const h=await(await w.req('GET','/thanks?session_id='+s.id)).text();assertIncludes('thank-you page shows the key',h,l.key);assertIncludes('and the trial',h,'free trial runs until');assertIncludes('and the price',h,terms);
  skew=3*DAY;assertNotIncludes('but not for ever',await(await w.req('GET','/thanks?session_id='+s.id)).text(),l.key);

  const w2=world(),b=await w2.buy(),sub2=w2.S.pay(b.s.id,'a@b.co');
  const[p1,p2]=await Promise.all([w2.req('GET','/thanks?session_id='+b.s.id),w2.req('GET','/thanks?session_id='+b.s.id),w2.event('checkout.session.completed',{id:b.s.id})]);
  const key=w2.row(sub2.id).key;assertT('page before the message, all at once: the same key',(await p1.text()).includes(key)&&(await p2.text()).includes(key));assert('one license',w2.DB.raw.prepare('SELECT COUNT(*) n FROM licenses').get().n,1);assert('one email',w2.S.mails.length,1);
  const open=await w2.buy();assert('unfinished checkout: no key',(await w2.req('GET','/thanks?session_id='+open.s.id)).status,409);
  assert('made-up checkout',(await w2.req('GET','/thanks?session_id=cs_test_aaaaaaaaaaaaaaaaa')).status,404);assert('nonsense',(await w2.req('GET','/thanks?session_id=<script>')).status,404);
  w2.S.sessions[open.s.id].metadata={};w2.S.pay(open.s.id,'z@z.co');await w2.event('checkout.session.completed',{id:open.s.id});assert('a sale of something else makes no license',w2.DB.raw.prepare('SELECT COUNT(*) n FROM licenses').get().n,1);
  w2.S.down=true;assertIncludes('Stripe down on the way back',await(await w2.req('GET','/thanks?session_id='+b.s.id)).text(),'on its way');
}

section('Through the years');
{
  const w=world(),{sub,l}=await w.customer();
  skew=30*DAY+60;assertT('trial just over, message not here yet: still works',(await w.check(l.key)).valid);
  let{inv,pi}=w.S.renew(sub);await w.event('invoice.paid',inv);
  let c=await w.check(l.key);assertT('first year paid',c.valid&&!c.trial);assert('until a year later',Math.round((new Date(c.expiresAt)-Date.now())/864e5),365);
  skew=395*DAY+60;w.S.renew(sub);skew=400*DAY;assertT('renewal message lost: asks Stripe before saying no',(await w.check(l.key)).valid);
  sub.cancel_at_period_end=true;await w.event('customer.subscription.updated',sub);c=await w.check(l.key);assertT('canceled: works until the end of the paid year',c.valid&&!c.renews);
  skew=761*DAY;sub.status='canceled';sub.ended_at=t();await w.event('customer.subscription.deleted',sub);c=await w.check(l.key);assertF('then ends',c.valid);assert('says why',c.code,'canceled');

  const f=world(),a=await f.customer();skew=30*DAY+3600;f.S.renew(a.sub,false);await f.event('invoice.payment_failed',Object.values(f.S.invoicePayments)[0]);
  assertT('card failed: keeps working while Stripe retries',(await f.check(a.l.key)).valid);skew=45*DAY;c=await f.check(a.l.key);assertF('two weeks later it ends',c.valid);
  a.sub.status='active';await f.event('customer.subscription.updated',a.sub);assertT('new card: back at once, same key',(await f.check(a.l.key)).valid);
  a.sub.status='unpaid';await f.event('customer.subscription.updated',a.sub);assert('given up',(await f.check(a.l.key)).code,'unpaid');

  const g=world(),b=await g.customer();b.sub.cancel_at_period_end=true;await g.event('customer.subscription.updated',b.sub);assertT('canceled in the trial: works to its end',(await g.check(b.l.key)).valid);skew=30*DAY+60;assertF('and not after',(await g.check(b.l.key)).valid);
}

section('Refunds and disputes');
{
  const paid=async()=>{const w=world(),{sub,l}=await w.customer();skew=31*DAY;const{pi}=w.S.renew(sub);await w.event('customer.subscription.updated',sub);return{w,sub,l,pi}};
  const cancels=w=>w.S.calls.filter(c=>c.startsWith('DELETE subscriptions/')).length;
  {const{w,sub,l,pi}=await paid();
  await w.event('charge.refunded',{refunded:false,amount:9900,amount_refunded:2000,currency:'usd',payment_intent:pi});assertT('part of the money back: keeps working',(await w.check(l.key)).valid);assert('and stays subscribed',sub.status,'active');
  await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});assert('all of it back: the key ends',(await w.check(l.key)).code,'refunded');
  assert('and the subscription, so no renewal is charged',sub.status,'canceled');
  await w.event('customer.subscription.deleted',sub);await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});
  const m=w.S.mails.filter(x=>/refund/i.test(x.subject));assert('one refund email',m.length,1);assert('to the customer',m[0].to[0],'pat@example.com');
  for(const x of['your full $99.00 payment','subscription is canceled','won’t be charged again','ending in '+l.key.slice(-5)]){assertIncludes('it says: '+x,m[0].text,x);assertIncludes('styled too',m[0].html,x)}
  assertIncludes('and the app says the same',(await w.check(l.key)).message,'You won’t be charged again');
  assert('still says refunded afterwards',(await w.check(l.key)).code,'refunded');assert('canceled once',cancels(w),1);
  assert('a refund for something else',await w.event('charge.refunded',{refunded:true,payment_intent:'pi_other'}),200)}
  {const{w,sub,l,pi}=await paid();skew=396*DAY;w.S.renew(sub);await w.event('customer.subscription.updated',sub);
  await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});assertT('last year’s money back leaves this paid year alone',(await w.check(l.key)).valid);assert('and the subscription',sub.status+cancels(w),'active0')}
  {const{w,sub,pi}=await paid(),real=w.env.FETCH;w.env.FETCH=(u,i)=>i.method==='DELETE'?Promise.resolve(new Response('{}',{status:500})):real(u,i);
  assert('canceling fails: Stripe is asked to tell us again',await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi}),500);assert('not canceled yet',sub.status,'active');
  w.env.FETCH=real;skew=33*DAY;await w.hourly();assert('the hourly run does it, even without another message',sub.status,'canceled')}
  {const{w,sub,l,pi}=await paid();await w.event('charge.refunded',{refunded:false,amount:9900,amount_refunded:9237,currency:'usd',payment_intent:pi});
  assert('all but the processing fees: ends the key',(await w.check(l.key)).code,'refunded');assert('and the subscription',sub.status,'canceled');assertIncludes('email names the real amount',w.S.mails[w.S.mails.length-1].text,'We’ve refunded $92.37 of your $99.00 payment');assertIncludes('and explains the difference',w.S.mails.pop().text,'The $6.63 difference is the payment processing fee')}
  {const{w,sub,pi}=await paid();w.S.mailDown=true;await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});assert('mail down: canceled all the same',sub.status,'canceled');const n=w.S.mails.length;
  w.S.mailDown=false;await w.hourly();await w.hourly();assert('the refund email follows, once',w.S.mails.length-n,1)}
  {const{w,sub,l,pi}=await paid();await w.event('charge.dispute.closed',{status:'won',payment_intent:pi});assertT('dispute won: nothing changes',(await w.check(l.key)).valid&&sub.status==='active');
  await w.event('charge.dispute.closed',{status:'lost',payment_intent:pi});assertF('dispute lost: the key ends',(await w.check(l.key)).valid);assert('without a refund email from us',w.S.mails.filter(x=>/refund/i.test(x.subject)).length,0);assert('and the subscription',sub.status,'canceled')}
  {const w=world(),{sub,l}=await w.customer();sub.cancel_at_period_end=true;await w.event('customer.subscription.updated',sub);assertT('a plain cancellation keeps working to its end',(await w.check(l.key)).valid);assert('nothing is canceled twice',cancels(w),0)}
}

section('Cancellation email');
{
  const got=w=>w.S.mails.filter(x=>/is canceled$/.test(x.subject)&&!/refund/i.test(x.subject));
  const up=(w,sub)=>w.event('customer.subscription.updated',sub);
  {const w=world(),{sub}=await w.customer();await up(w,sub);assert('still subscribed: nothing',got(w).length,0);
  sub.cancel_at_period_end=true;sub.canceled_at=t();await up(w,sub);await up(w,sub);await Promise.all([up(w,sub),up(w,sub)]);
  const m=got(w);assert('canceled in the trial, told five times: one email',m.length,1);assert('subject',m[0].subject,'Your Timeline Studio free trial is canceled');
  const end=new Date(sub.items.data[0].current_period_end*1000).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric'});
  assertIncludes('no charge',m[0].text,'You won’t be charged.');assertIncludes('until when',m[0].text,'You keep Boardroom until '+end);assertNotIncludes('no talk of refunds: nothing was paid',m[0].text,'refund');assertIncludes('styled too',m[0].html,end);assertIncludes('explains what Link shows',m[0].text,'it says “Cancellation scheduled”');
  sub.cancel_at_period_end=false;sub.canceled_at=null;await up(w,sub);skew=60;sub.cancel_at_period_end=true;sub.canceled_at=t();await up(w,sub);assert('went on, then canceled again: a second one',got(w).length,2);
  skew=31*DAY;sub.status='canceled';sub.ended_at=t();await w.event('customer.subscription.deleted',sub);assert('nothing more when it runs out',got(w).length,2)}
  {const w=world(),{sub,l}=await w.customer();skew=31*DAY;const{pi}=w.S.renew(sub);await up(w,sub);sub.cancel_at_period_end=true;sub.canceled_at=t();await up(w,sub);
  assertIncludes('paid year: won’t be charged again',got(w)[0].text,'You won’t be charged again.');assertIncludes('and where refunds are explained',got(w)[0].text,'https://site.test/refund');
  await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});await w.event('customer.subscription.deleted',sub);assert('then refunded: the refund email only',got(w).length+' '+w.S.mails.filter(x=>/refund is/.test(x.subject)).length,'1 1')}
  {const w=world(),{sub}=await w.customer();skew=31*DAY;const{pi}=w.S.renew(sub);await up(w,sub);await w.event('charge.refunded',{refunded:true,amount:9900,amount_refunded:9900,currency:'usd',payment_intent:pi});await w.event('customer.subscription.deleted',sub);assert('refund alone: no cancellation email on top',got(w).length,0)}
  {const w=world(),{sub}=await w.customer();sub.status='canceled';sub.ended_at=sub.canceled_at=t();sub.cancellation_details={reason:'cancellation_requested'};await w.event('customer.subscription.deleted',sub);assertIncludes('ended at once: says so',got(w)[0].text,'Your access has ended')}
  {const w=world(),{sub}=await w.customer();sub.status='canceled';sub.ended_at=t();sub.cancellation_details={reason:'payment_failed'};await w.event('customer.subscription.deleted',sub);assert('ended because the card kept failing: not called a cancellation',got(w).length,0)}
  {const w=world(),{sub}=await w.customer();w.S.mailDown=true;sub.cancel_at_period_end=true;sub.canceled_at=t();await up(w,sub);w.S.mailDown=false;await w.hourly();await w.hourly();assert('mail down: follows within the hour, once',got(w).length,1)}
}

section('Never a wrong no');
{
  const w=world(),{sub,l}=await w.customer();
  w.S.down=true;assertT('Stripe down: good keys work',(await w.check(l.key)).valid);
  skew=60*DAY;let c=await w.check(l.key);assert('run out and Stripe down: "can’t say", not "no"',c.status+' '+c.valid,'503 undefined');
  w.S.down=false;w.DB.fail=true;c=await w.check(l.key);assert('database down: same',c.status+' '+c.valid,'503 undefined');w.DB.fail=false;
  c=await w.check('TST-00000-00000-00000-00000');assert('unknown key: a clear no',c.status+' '+c.valid+' '+c.code,'200 false unknown');
  assert('bad request',(await w.req('POST','/v1/check','{')).status,400);assert('huge request',(await w.req('POST','/v1/check','x'.repeat(5000))).status,400);
  w.DB.raw.exec("INSERT INTO licenses (key,tier,email,source,status,created_at) VALUES ('TST-11111-11111-11111-11111','boardroom','friend@x.co','gift','active',"+t()+")");
  c=await w.check('tst-11111-11111-11111-11111');assertT('a gift works, without end',c.valid&&c.expiresAt===null&&!c.renews);
}

section('Messages that aren’t from Stripe');
{
  const w=world(),{s,sub,l}=await w.customer();sub.status='canceled';
  assert('no signature',await w.event('customer.subscription.deleted',sub,{sig:'x'}),400);
  assert('wrong secret',await w.event('customer.subscription.deleted',sub,{secret:'whsec_guess'}),400);
  assert('an old one again',await w.event('customer.subscription.deleted',sub,{at:t()-900}),400);
  assert('from the other mode',await w.event('customer.subscription.deleted',sub,{live:true}),400);
  assertT('nothing happened',(await w.check(l.key)).valid);
  w.S.down=true;assert('Stripe down while handling: asks for it again',await w.event('customer.subscription.deleted',sub),500);w.S.down=false;
  assert('unknown subscription is fine',await w.event('customer.subscription.updated',{id:'sub_other'}),200);
}

section('Email');
{
  const w=world();w.S.mailDown=true;const{l,sub}=await w.customer();assert('mail is down: sale still goes through',w.row(sub.id).emailed_at,null);assertT('and works',(await w.check(l.key)).valid);
  w.S.mailDown=false;await w.hourly();assert('sent an hour later',w.S.mails.length,1);await w.hourly();assert('once',w.S.mails.length,1);
  skew=1000;
  const ask=e=>w.req('POST','/recover','email='+encodeURIComponent(e),{'Content-Type':'application/x-www-form-urlencoded'});
  const yes=await(await ask(' PAT@example.com ')).text();assert('lost key: sent',w.S.mails.length,2);assertIncludes('with the key',w.S.mails[1].text,l.key);
  await ask('pat@example.com');assert('not again within ten minutes',w.S.mails.length,2);
  const nope=await(await ask('nobody@example.com')).text();assert('a stranger gets nothing',w.S.mails.length,2);
  const strip=x=>x.replace(/nonce="?[^"]+"|nonce-\w+/g,'').replace(/\S+@example\.com/g,'E');assert('and can’t tell a customer from others',strip(yes),strip(nope));
  assert('nonsense',(await ask('<script>')).status,400);
  const off=world({RESEND_KEY:undefined});const o=await off.customer();assert('no mail set up: still sold',!!o.l,true);assertIncludes('recover page says whom to write to',await(await off.req('GET','/recover')).text(),'help@site.test');
}

section('Hourly run');
{
  const w=world(),{sub,l}=await w.customer();sub.status='canceled';sub.ended_at=t();skew=2*DAY;assertT('a cancellation whose message got lost',(await w.check(l.key)).valid);
  await w.hourly();assertF('is found within a day',(await w.check(l.key)).valid);const n=w.S.calls.length;await w.hourly();assert('nothing left to ask',w.S.calls.length,n);
}

section('Pages and limits');
{
  const w=world({CHECK_LIMITER:{limit:async()=>({success:false})},BUY_LIMITER:{limit:async()=>({success:false})}});
  assert('checks',(await w.check('x')).status,429);assert('checkouts',(await w.buy()).r.status+' '+w.S.calls.length,'429 0');
  const v=world(),h=(await v.req('GET','/recover')).headers;assertIncludes('page policy',h.get('Content-Security-Policy'),"default-src 'none'");assert('not kept',h.get('Cache-Control'),'no-store');assert('not passed on',h.get('Referrer-Policy'),'no-referrer');
  assert('GET /buy opens no checkout',(await v.req('GET','/buy')).status+' '+v.S.calls.length,'302 0');assert('any origin may check',(await v.req('OPTIONS','/v1/check')).headers.get('Access-Control-Allow-Origin'),'*');assert('unknown page',(await v.req('GET','/admin')).status,404);
}
if(summary().failed)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1)});
