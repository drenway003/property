import {listingSession,previewFull} from '@/lib/preview-listings';
import {NextRequest,NextResponse} from 'next/server';
import sharp from 'sharp';
import {assertOriginSafeForCookieMutation,checkRateLimit} from '@/lib/auth';
import {createServerAdminSupabaseClient} from '@/lib/supabase';
import {localSandbox,sandbox} from '@/lib/sandbox';
import {createR2PresignedUrl,isR2Configured} from '@/lib/r2';

export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  const fail=(message:string,status=422)=>NextResponse.json({message},{status});
  const auth=await listingSession(req);
  if('response' in auth)return auth.response;
  if(!assertOriginSafeForCookieMutation(req))return fail('Invalid origin',403);
  if(!(await checkRateLimit('media:user:'+auth.user.id,30,600000)).allowed)return fail('Try again later.',429);
  const {id}=await params;
  const replace=req.nextUrl.searchParams.get('replace');
  const replacing=replace!==null;
  if(replacing&&!/^([0-9]|1[0-4])$/.test(replace))return fail('Choose a photo.');
  const position=Number(replace);
  const size=Number(req.headers.get('content-length'));
  if(!size||size>10485760)return fail('Choose a photo under 10 MB.',413);
  const db=createServerAdminSupabaseClient();
  const local=('preview' in auth||localSandbox(req));
  if(!local && (!db||!isR2Configured()))return fail('Photo storage unavailable. Your draft is saved.',503);
  const row=local?sandbox.listings.get(id):(await db!.from('listings').select('owner_profile_id,status,updated_at,attributes').eq('id',id).maybeSingle()).data;
  if(!row||row.owner_profile_id!==auth.user.id||!(replacing?row.status==='active':['draft','rejected','expired'].includes(String(row.status))))return fail('Choose an editable draft.',403);
  const existing=local?Array.from(sandbox.images.get(id)?.keys()||[]):(await db!.from('listing_media').select('perceptual_hash').eq('listing_id',id).neq('moderation_status','purged')).data?.map(m=>m.perceptual_hash);
  if(!existing||(replacing?position>=existing.length:existing.length>=15))return fail('Photo limit reached or storage unavailable.');
  let bytes:Buffer,hash:string;
  try{
    const input=await req.arrayBuffer();
    if(input.byteLength!==size)return fail('Invalid file size.');
    const image=sharp(input,{limitInputPixels:32000000}).rotate();
    const meta=await image.metadata();
    if(!['jpeg','png','webp'].includes(meta.format||''))return fail('Choose JPEG, PNG or WebP.');
    bytes=await image.resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer();
    const gray=await sharp(bytes).resize(8,8,{fit:'fill'}).greyscale().raw().toBuffer();
    const mean=gray.reduce((a,b)=>a+b,0)/64;
    hash=Array.from(gray,v=>v>mean?'1':'0').join('');
  }catch{return fail('Cannot read this image.')}
  if(existing.includes(hash))return fail('This looks like a duplicate photo.');
  if(replacing&&local){
    if(sandbox.edits.has(id)&&!sandbox.edits.get(id)?.note)return fail('An edit is awaiting review.',409);
    sandbox.edits.set(id,{id:crypto.randomUUID(),patch:{}});
    sandbox.replacements.set(id,{position,hash,bytes});
    return NextResponse.json({pending:true});
  }
  if(local){
    const images=sandbox.images.get(id)||new Map<string,Buffer>();
    if(images.size>=15||images.has(hash))return fail('Duplicate or too many photos.');
    if('preview' in auth&&previewFull(bytes.length))return fail('Preview storage is full. Try again later.',503);
    images.set(hash,bytes);
    sandbox.images.set(id,images);
    return NextResponse.json({count:images.size,sandbox:!('preview' in auth)});
  }
  const objectKey='processed/'+auth.user.id+'/'+id+'/'+crypto.randomUUID()+'.webp';
  const signed=createR2PresignedUrl({method:'PUT',bucketRole:'temp',objectKey,expiresSeconds:90});
  const upload=await fetch(signed.url,{method:'PUT',body:new Uint8Array(bytes),headers:{'Content-Type':'image/webp'}}).catch(()=>null);
  if(!upload?.ok)return fail('Storage unavailable. Retry later.',503);
  if(replacing){
    const last=await db!.from('listing_revisions').select('revision_number,review_status,snapshot').eq('listing_id',id).order('revision_number',{ascending:false}).limit(1).maybeSingle();
    const busy=last.data?.review_status==='pending'&&last.data.snapshot?.base===row.updated_at;
    const index=(row.attributes as any)?.photo_order?.[position]??position;
    const target=await db!.from('listing_media').select('id').eq('listing_id',id).eq('exif_stripped',true).in('moderation_status',['pending','approved']).order('sort_order').order('created_at').range(index,index).maybeSingle();
    if(!last.error&&!busy&&target.data){
      const result=await db!.from('listing_revisions').insert({listing_id:id,submitted_by:auth.user.id,review_status:'pending',revision_number:(last.data?.revision_number||0)+1,submitted_at:new Date().toISOString(),snapshot:{base:row.updated_at,patch:{},photo:{position,media_id:target.data.id,object_key:objectKey,hash,size:bytes.length}}});
      if(!result.error)return NextResponse.json({pending:true});
    }
    await fetch(createR2PresignedUrl({method:'DELETE',bucketRole:'temp',objectKey}).url,{method:'DELETE'}).catch(()=>null);
    return fail('Check for a pending edit and refresh your listing.',409);
  }
  const {error}=await db!.from('listing_media').insert({listing_id:id,object_key:objectKey,perceptual_hash:hash,exif_stripped:true,
    size_bytes:bytes.length,mime_type:'image/webp',is_cover:existing.length===0,sort_order:existing.length});
  if(error){
    await fetch(createR2PresignedUrl({method:'DELETE',bucketRole:'temp',objectKey}).url,{method:'DELETE'}).catch(()=>null);
    return fail('Could not attach the photo.',409);
  }
  return NextResponse.json({count:existing.length+1});
}
