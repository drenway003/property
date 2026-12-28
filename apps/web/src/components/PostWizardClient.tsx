'use client';
import {LocalLabel} from '@/components/LocalLabel';
import {usePostText} from './PostLanguage';
import {formRule} from '@/lib/terms';
import {usePostingOptions} from '@/components/usePostingOptions';
import {Terms,Summary,LandPrice} from './Terms';
import {details,denied,type Answers} from '@/lib/terms';
import Link from 'next/link';
import {useState} from 'react';
import {useAppState} from './AppState';
import {categories,fields,mustHave,fieldsFor,purposes, type Purpose,parsePost} from '@/lib/posting';
import {PhotoManager} from './PhotoManager';

export function PostWizardClient(){
  const options=usePostingOptions();
  const {user,authLoading,locale,setLocale}=useAppState();
  const tr=usePostText();
  const [type,choose]=useState<Purpose>('rent');
  const [category,select]=useState('house');
  const [draft,save]=useState('');
  const [error,report]=useState('');
  const [busy,wait]=useState(false);
  const [review,preview]=useState<ReturnType<typeof parsePost>>(null);
  const [answers,setAnswers]=useState<Answers>({});
  const [price,setPrice]=useState(''),[area,setArea]=useState('');
  const [town,setTown]=useState(''),[title,setTitle]=useState('');
  const clear=()=>{setAnswers({});setArea('');setPrice('');report('')};

  if(authLoading)return <main className="page-pad"><LocalLabel text={"Loading account…"}/></main>;
  if(!user)return <main className="pb-narrow page-pad col gap-4"><h1 className="section-title">{tr('Post a property')}</h1>
    <p><LocalLabel text={"Sign in to save drafts and track reviews. You can finish a draft later in My listings."}/></p>
    <Link className="btn btn-primary" href="/auth?next=/post"><LocalLabel text={"Sign in to post"}/></Link>
    <Link className="btn" href="/auth?mode=signup&next=/post"><LocalLabel text={"Create account"}/></Link><Link href="/"><LocalLabel text={"Back to feed"}/></Link></main>;
  const offered=(purpose:Purpose)=>[...categories[purpose].filter(key=>options?.categories.some(c=>c.id===key&&c.listing_types.includes(purpose))),...(options?.categories||[]).filter(c=>!categories[purpose].includes(c.id)&&c.listing_types.includes(purpose)).map(c=>c.id)];
  if(!options)return <main className="page-pad">{options===null?'Posting options are unavailable. Reload to retry.':'Loading options…'}</main>;
  const selected=offered(type).includes(category)?category:offered(type)[0]||'';
  const rule=formRule(options.rules,type,selected,answers);
  const blocked=denied(rule,user);
  return <main className="pb-narrow page-pad col gap-4">
    {user.phone_e164==="0000000000"&&<p className="notice notice-info"><LocalLabel text="Test workspace. Save up to three drafts and try submission here. Only you can see them. They disappear on logout, restart or after 30 minutes."/></p>}
    <Link href="/my-listings"><LocalLabel text={"My listings"}/></Link>
    <h1 className="section-title">{tr('Post a property')}</h1>
    <div className="row gap-2 wrap">{(['en','si','ta'] as const).map(l=><button type="button" key={l} aria-pressed={locale===l} className={'chip '+(locale===l?'on':'')} onClick={()=>setLocale(l)}>{{en:'English',si:'සිංහල',ta:'தமிழ்'}[l]}</button>)}</div>
    <p className="sm muted">* {tr('Required details')} · Rs. (LKR)</p>
    <div className="pb-steps">{['Details','Review','Photos & submit'].map((title,i)=>
      <span key={title} className={'chip '+(i===(draft?2:review?1:0)?'on':'')}>{i+1} · {title}</span>)}</div>
    {!draft&&<form hidden={!!review} onSubmit={e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      if(form.has('normalized_area'))form.set('land_perches',String(form.get('normalized_area')));
      const parsed=parsePost({...Object.fromEntries(form),listing_type:type,category_id:selected,
        allow_call:form.has('allow_call'),allow_whatsapp:form.has('allow_whatsapp'),negotiable:form.has('negotiable')},false,options.categories);
      if(answers.parking==='None'&&Number(form.get('parking_spots'))>0)return report('Check parking capacity.');
      if(!parsed)return report('Check the price, location and measurements. Available beds cannot exceed total beds.');
      try{Object.assign(parsed.attributes,details(type,selected,answers,rule,+price,+area))}catch(e){return report((e as Error).message)}
      report('');preview(parsed);window.scrollTo(0,0);
    }}>
      <div className="col gap-4">
        <section className="card pad col gap-3">
          <h2 className="lg bold">{tr('What are you offering?')}</h2>
          <div className="pb-choice-grid">{(Object.keys(purposes) as Purpose[]).map(key=>
            <button type="button" key={key} disabled={!offered(key).length} aria-pressed={type===key} className={'opt '+(type===key?'on':'')} onClick={()=>{if(key===type)return;clear();choose(key);select(offered(key)[0]);report('')}}>
              <span className="radio"/>{tr(purposes[key])}</button>)}</div>
          <label>{tr('Property category')} *<select className="field" value={selected} onChange={e=>{clear();select(e.target.value)}}>
            {offered(type).map(key=><option key={key} value={key}>{tr(key[0].toUpperCase()+key.slice(1).replaceAll('_',' '))}</option>)}
          </select></label>
          <label>{tr({rent:'Monthly rent',buy:'Sale price',sharing:answers.basis==='Per room'?'Monthly rent per room':'Monthly rent per person',lease:'Total lease amount'}[type])} (LKR) *
            <input className="field" name="price_rupees" value={price} onChange={e=>setPrice(e.target.value)} required type="number" min={1} inputMode="numeric" placeholder={type==='buy'?'12500000':type==='lease'?'1200000':'75000'}/></label>
          {+price>0&&Number.isFinite(+price)&&<output className="bold" aria-live="polite">Rs. {Number(price).toLocaleString('en-US')}{+price>=100000&&<> · {Number((+price/(+price>=10000000?10000000:100000)).toFixed(3))} {tr(+price>=10000000?'crore':'lakh')}</>}</output>}
          <div className="pb-choice-grid">
            <label>{tr('District')} *<select className="field" name="district_id" required defaultValue=""><option value="" disabled>{tr('Choose district')}</option>{options.districts.map(d=><option key={d.id} value={d.id}>{tr(d.name_en)}</option>)}</select></label>
            <label>{tr('Town or area')} *<input name="public_location_label" value={town} onChange={e=>setTown(e.target.value)} placeholder={tr("e.g. Peradeniya")} required maxLength={100} className="field"/></label>
          </div>
          <label>{tr('Listing title')} *<input name="title" value={title} onChange={e=>setTitle(e.target.value)} placeholder={locale==='si'?'උදා. මහනුවර නිවසක් කුලියට':locale==='ta'?'உதா. கண்டியில் வீடு வாடகைக்கு':'e.g. House for rent in Kandy'} className="field" required minLength={5} maxLength={120}/></label>
          {town.trim()&&<button type="button" className="chip" onClick={()=>setTitle([tr(selected.charAt(0).toUpperCase()+selected.slice(1).replaceAll('_',' ')),tr(purposes[type]),town.trim()].join(' · ').slice(0,120))}>{tr('Suggest title')}</button>}
        </section>
        <section className="card pad col gap-3" key={type+selected}>
          <h2 className="lg bold">{tr((selected[0]||'').toUpperCase()+selected.slice(1).replaceAll('_',' '))} {locale==='si'?'විස්තර':locale==='ta'?'விவரங்கள்':'details'}</h2>
          <div className="pb-choice-grid">{fieldsFor(selected).filter(k=>selected!=='land').sort((a,b)=>Number(mustHave(selected,b))-Number(mustHave(selected,a))).map(k=><label key={k}>{tr(fields[k])}{mustHave(selected,k)?' *':''}
            <input className="field" name={k} type="number" step={k==='land_perches'?'0.01':1} min={mustHave(selected,k)?1:0} required={mustHave(selected,k)}/></label>)}</div>
          {selected==='land'&&<LandPrice sale={type==='buy'} price={price} area={area} setArea={setArea} setPrice={setPrice}/>}


        </section>
        <Terms key={'terms-'+type+selected} type={type} category={selected} rule={rule} values={answers} set={setAnswers} price={+price} area={+area}/>
        <section key={'price-'+type+selected} className="card pad col gap-3">
          <h2 className="lg bold">{tr('Optional details')} · Contact</h2>
          <label>{tr('Description')}<textarea className="field" rows={5} name="description" placeholder={tr("Road access, nearby bus stops, schools and shops")} maxLength={4000}/></label>


          {type!=='buy'&&!(type==='rent'&&selected==='commercial')&&<label>Advance / deposit (Rs. or months)<input className="field" name="deposit_text" maxLength={80}/></label>}
          <label><input type="checkbox" name="negotiable"/> {tr('Negotiable')}</label>
          <label><input type="checkbox" name="allow_call" defaultChecked={user.contact_visibility.call} disabled={!user.contact_visibility.call}/> {tr('Phone calls')}</label>
          <label><input type="checkbox" name="allow_whatsapp" defaultChecked={user.contact_visibility.whatsapp} disabled={!user.contact_visibility.whatsapp}/> WhatsApp</label>
          <Link href="/settings">Manage contact preferences</Link>
        </section>

        {blocked&&<p role="alert">{blocked}</p>}
        <button disabled={!selected||!!blocked} className="btn btn-primary">{tr('Review details')}</button>
      </div>
    </form>}
    {review&&!draft&&<section className="card pad col gap-3">
      <h2 className="lg bold">{review.title}</h2>
      <p>{purposes[type]} · {(selected[0]||'').toUpperCase()+selected.slice(1).replaceAll('_',' ')} · {review.public_location_label}, {review.district_id}</p>
      <strong>LKR {(review.price_minor/100).toLocaleString()} · {answers.basis==='Per room'?'per room per month':review.price_period.replaceAll('_',' ')}</strong>
      {fieldsFor(selected).map(k=><div key={k}>{fields[k]} · {Reflect.get(review,k)??'—'}</div>)}
      <Summary data={Reflect.get(review.attributes,'summary')}/>
      <p>{review.description}</p><p>{review.deposit_text} {review.negotiable?' · Negotiable':''}</p>
      <p>Calls {review.allow_call?'on':'off'} · WhatsApp {review.allow_whatsapp?'on':'off'}</p>
      <button className="btn" disabled={busy} onClick={()=>preview(null)}>Edit details</button>
      <button className="btn btn-primary" disabled={busy} onClick={async()=>{
        wait(true);report('');
        try{
          const res=await fetch('/api/v1/listings',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'PropertyBook'},body:JSON.stringify({...review,...review.attributes,price_rupees:review.price_minor/100})});
          const data=await res.json();
          if(!res.ok||!data.item?.id)throw Error(data.message||'Could not save draft.');
          save(data.item.id);
        }catch(e){report(e instanceof Error?e.message:'Could not save draft.')}finally{wait(false)}
      }}>{busy?'Saving…':'Save draft and add photos'}</button>
    </section>}
    {draft&&<section className="card pad col gap-3"><h2 className="lg bold">Draft saved</h2>
      <PhotoManager id={draft}/>
      {options.require_nic&&!user.verified&&<Link className="btn" href="/identity">Check identity status</Link>}
      <Link className="btn btn-primary" href="/my-listings">Continue to My listings to submit</Link>
    </section>}
    {error&&<div role="alert" className="notice notice-danger">{error}</div>}
  </main>
}
