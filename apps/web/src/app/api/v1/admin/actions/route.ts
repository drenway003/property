import {removePhotos} from '@/lib/durable';
import {keepImage,discardImage,promoteGallery} from '@/lib/durable';
import {localControls} from '@/lib/controls';
import {localSandbox,sandbox} from '@/lib/sandbox';
import { NextRequest, NextResponse } from 'next/server';
import { assertOriginSafeForCookieMutation, hasStaffPermission, requireStaff } from '@/lib/auth';
import { createServerAdminSupabaseClient } from '@/lib/supabase';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Unified staff decision endpoint for all moderation & verification queues.
// Enforces role, granular admin_permissions, DB-derived district scope,
// conflict-of-interest checks, and append-only audit_logs.
export async function POST(req: NextRequest) {
  if (!assertOriginSafeForCookieMutation(req)) {
    return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }
  const auth = await requireStaff(req, ['super_admin', 'central_admin', 'area_admin', 'support']);
  if ('response' in auth) return auth.response;
  const { user } = auth;

  const sb = createServerAdminSupabaseClient();
  if (!sb && !localSandbox(req)) return NextResponse.json({ error: 'SUPABASE_NOT_CONFIGURED' }, { status: 503, headers: NO_STORE });

  let body: { revision_id?: string; queue?: string; id?: string; decision?: string; reason?: string; checked?:boolean; external_method?: string };
  try {
    body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422 });
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 422, headers: NO_STORE });
  }

  const { queue, id, decision } = body;
  const reason = String(body.reason || '').trim().slice(0, 500) || null;
  if (!queue || !id || !decision) {
    return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 422, headers: NO_STORE });
  }

  if(decision==='verify' && (body.checked!==true || (queue==='user_verif'&&!['phone_call','whatsapp_call','external_video','in_person'].includes(body.external_method||'')))) return NextResponse.json({message:'Complete the verification checklist.'},{status:422});
  if(['reject','request_changes','info_required','revoke','suspend','uphold'].includes(decision)&&!reason)
    return NextResponse.json({message:'Enter a reason for this decision.'},{status:422});
  if(queue==='tickets'){
    if(!['super_admin','central_admin','support'].includes(user.staff_role||''))return NextResponse.json({error:'FORBIDDEN'},{status:403});
    if(!['in_progress','resolved'].includes(decision)||!reason)return NextResponse.json({message:'Include a reason.'},{status:422});
    const current=sb?(await sb.from('support_tickets').select('category,status,assigned_staff_id').eq('id',id).maybeSingle()).data:sandbox.tickets.get(id);
    if(!current||!['open','in_progress','waiting_user'].includes(current.status))return NextResponse.json({message:'Reload the support queue.'},{status:409});
    const recovery=current.category==='recovery';
    const closing=recovery&&decision==='resolved';
    if(recovery&&current.status==='in_progress'&&current.assigned_staff_id!==user.staff_id&&user.staff_role==='support')
      return NextResponse.json({message:'Assigned to another reviewer.'},{status:409});
    if(closing&&(current.status!=='in_progress'||body.checked!==true||!['in_person','external_video','unconfirmed'].includes(body.external_method||'')))
      return NextResponse.json({message:'Start the review and record the identity check outcome.'},{status:422});
    const event={actor_staff_id:user.staff_id,actor_profile_id:user.id,action:'ticket.'+decision,object_type:'support_ticket',object_id:id,reason:recovery?(closing?'Recovery review: '+body.external_method:'Recovery review started'):reason};
    if(!sb){
      const ticket=sandbox.tickets.get(id);
      if(!ticket)return NextResponse.json({error:'NOT_FOUND'},{status:404});
      ticket.status=decision;
      ticket.assigned_staff_id=user.staff_id||user.id;
      if(closing)ticket.body='Recovery review closed';
      sandbox.audit.unshift({...event,id:crypto.randomUUID(),created_at:new Date().toISOString()});
    }else{
      const {error}=await sb.from('support_tickets').update({status:decision,assigned_staff_id:user.staff_id,updated_at:new Date().toISOString(),...(closing?{body:'Recovery review closed'}:{})}).eq('id',id).eq('status',current.status).select('id').single();
      if(error)return NextResponse.json({error:'UPDATE_FAILED'},{status:409});
      if((await sb.from('audit_logs').insert(event)).error)return NextResponse.json({error:'AUDIT_FAILED'},{status:503});
    }
    return NextResponse.json({status:decision},{headers:NO_STORE});
  }
  if(!sb){
    if(queue==='prop_verif'){
      const property=Array.from(sandbox.listings.values()).find(r=>(r.verification as any)?.id===id);
      if(!property||!hasStaffPermission(user,'verification.property')||user.staff_role==='area_admin'&&!user.assigned_districts.includes(String(property.district_id)))return NextResponse.json({error:'FORBIDDEN'},{status:403});
      const current=property.verification as any;
      if(!reason||property.status!=='active'||!(decision==='revoke'?current.status==='verified':current.status==='pending'&&['verify','reject','info_required'].includes(decision)))return NextResponse.json({message:'Check status and decision reason.'},{status:409});
      property.property_verified=decision==='verify';
      property.verification={id,status:decision==='verify'?'verified':decision==='revoke'?'revoked':decision==='reject'?'rejected':'info_required',decision_reason:reason};
      return NextResponse.json({ok:true});
    }
    const needed=queue==='listings'?'listings.review':queue==='business'?'business.review':'verification.user';
    const district=queue==='listings'?sandbox.listings.get(id)?.district_id:sandbox.requests.get((queue==='business'?'business':'identity')+id)?.district;
    if(!hasStaffPermission(user,needed)||(!['central_admin','super_admin'].includes(user.staff_role||'')&&!(user.staff_role==='area_admin'&&user.assigned_districts.includes(String(district)))))return NextResponse.json({error:'FORBIDDEN'},{status:403});
    const row=sandbox.listings.get(id);
    const account=Array.from(sandbox.users.values()).find(u=>u.id===(queue==='listings'?row?.owner_profile_id:id));
    let status='';
    if(queue==='listings'&&body.revision_id){
      const edit=sandbox.edits.get(id);
      if(!row||row.status!=='active'||!edit||edit.id!==body.revision_id||edit.note||!['approve','reject','request_changes'].includes(decision))return NextResponse.json({message:'Refresh the queue.'},{status:409});
      if(user.staff_role==='area_admin'&&!user.assigned_districts.includes(String(edit.patch.district_id??row.district_id)))return NextResponse.json({error:'FORBIDDEN'},{status:403});
      if(decision==='approve'){
        const image=sandbox.replacements.get(id);
        if(image){
          const photos=Array.from(sandbox.images.get(id)?.entries()||[]);
          const slot=(row.attributes as any)?.photo_order?.[image.position]??image.position;
          photos[slot]=[image.hash,image.bytes];sandbox.images.set(id,new Map(photos));sandbox.replacements.delete(id);
        }
        Object.assign(row,edit.patch,{verification:null,property_verified:false,updated_at:new Date().toISOString()});
        sandbox.edits.delete(id);
      }else {sandbox.replacements.delete(id);edit.note=reason||'Review requested changes.';}
      status='active';
    }else if(queue==='listings' && row?.status==='pending_review' && ['approve','reject','request_changes'].includes(decision)){
      if(localControls.require_nic&&decision==='approve'&&!account?.verified)return NextResponse.json({message:'Complete identity review first.'},{status:409});
      status=decision==='approve'?'active':'rejected';
      if(status==='active'&&sandbox.images.get(id)?.size){
        row.attributes={...(row.attributes as Record<string,unknown>),processed_photos:true,photo_count:sandbox.images.get(id)!.size};
      }
      if(status==='active')for(const search of sandbox.searches.values()){
          const f=search.filters;
          const owner=Array.from(sandbox.users.values()).find(u=>u.id===search.profile_id);
          if(!owner?.notification_prefs.alerts||!search.alerts_enabled||search.profile_id===row.owner_profile_id||f.district&&f.district!==row.district_id||f.purpose&&f.purpose!==row.listing_type||!(row.title+' '+row.public_location_label).toLowerCase().includes(f.q.toLowerCase()))continue;
          const key=search.profile_id+':'+row.id;
          if(!sandbox.alerts.has(key))sandbox.alerts.set(key,{id:crypto.randomUUID(),profile_id:search.profile_id,title:String(row.title),body:String(row.public_location_label),link_path:'/listings/'+row.slug});
        }
        if(status==='active')Object.assign(row,{published_at:new Date().toISOString(),confirmed_at:new Date().toISOString(),expires_at:new Date(Date.now()+45*86400000).toISOString()});
      Object.assign(row,{status,rejection_reason:status==='active'?null:reason,updated_at:new Date().toISOString()});
    }else if(account && queue==='user_verif' && sandbox.requests.has('identity'+id)&&['verify','reject','info_required'].includes(decision)){
      account.verified=decision==='verify';
      status=account.user_verification_status=account.verified?'verified':decision==='reject'?'rejected':'info_required';
      sandbox.requests.delete('identity'+id);
    }else if(account && queue==='business' && sandbox.requests.has('business'+id)&&['approve','reject','info_required'].includes(decision)){
      account.business=decision==='approve';
      status=account.business_status=account.business?'approved':decision==='reject'?'rejected':'info_required';
      sandbox.requests.delete('business'+id);
    }else return NextResponse.json({message:'Request unavailable.'},{status:409});
    sandbox.audit.unshift({id:crypto.randomUUID(),actor_staff_id:user.id,action:queue+'.'+decision,object_type:queue,object_id:id,reason,created_at:new Date().toISOString()});
    return NextResponse.json({status},{headers:NO_STORE});
  }
  const isCentralOrSuper = user.staff_role === 'super_admin' || user.staff_role === 'central_admin';

  // 1. Listings queue
  if (queue === 'listings') {
    if (!hasStaffPermission(user, 'listings.review')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: listings.review' }, { status: 403, headers: NO_STORE });
    }
    if (!['approve', 'reject', 'request_changes'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('listings').select('id, district_id, owner_profile_id, updated_at, expires_at, status, attributes').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.owner_profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN', message: 'You cannot review your own listing.' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && !user.assigned_districts.includes(row.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    if(body.revision_id){
      const stale=()=>NextResponse.json({message:'This version has changed. Refresh the review queue.'},{status:409});
      const rev=await sb.from('listing_revisions').select('snapshot,submitted_by').eq('id',body.revision_id)
        .eq('listing_id',id).eq('review_status','pending').maybeSingle();
      const patch=rev.data?.snapshot?.patch;
      if(!patch||row.status!=='active'||rev.data?.submitted_by!==row.owner_profile_id||rev.data?.snapshot?.base!==row.updated_at||Date.parse(row.expires_at)<=Date.now())return stale();
      if(patch.district_id&&!isCentralOrSuper&&!user.assigned_districts.includes(patch.district_id))
        return NextResponse.json({error:'OUT_OF_DISTRICT_SCOPE'},{status:403});
      const approved=decision==='approve';
      const reviewed_at=new Date().toISOString();
      const photo=rev.data?.snapshot?.photo;
      if(photo&&!photo.object_key.startsWith('processed/'+row.owner_profile_id+'/'+id+'/'))return stale();
      if(photo&&approved){
        try{await keepImage(photo.object_key)}
        catch{return NextResponse.json({message:'The proposed image is unavailable. Ask for a new photo.'},{status:503})}
      }
      const claimed=await sb.from('listing_revisions').update({review_status:approved?'approved':'rejected',reviewed_by_staff:user.staff_id,review_note:reason,reviewed_at})
        .eq('id',body.revision_id).eq('review_status','pending').select('id').maybeSingle();
      if(!claimed.data)return stale();
      if(approved){
        const allowed=['title','description','price_minor','attributes','district_id','public_location_label','allow_call','allow_whatsapp','negotiable','deposit_text','bedrooms','bathrooms','parking_spots','floor_area_sqft','land_perches','furnishing','beds_total','beds_available'];
        const fields=Object.fromEntries(Object.entries(patch).filter(([k])=>allowed.includes(k)));
        const saved=await sb.from('listings').update({...fields,updated_at:reviewed_at,property_verified:false,property_verified_at:null,published_revision_id:body.revision_id})
          .eq('id',id).eq('status','active').eq('updated_at',row.updated_at).select('id').maybeSingle();
        if(!saved.data){
          await sb.from('listing_revisions').update({review_status:'pending',reviewed_at:null,reviewed_by_staff:null}).eq('id',body.revision_id).eq('reviewed_at',reviewed_at);
          return stale();
        }
      }
      if(photo)await discardImage(photo.object_key,'temp');
      const cleaned=!photo||!approved||await removePhotos(sb,id,row.owner_profile_id).catch(()=>false);
      const audit=await sb.from('audit_logs').insert({actor_profile_id:user.id,actor_staff_id:user.staff_id,action:'listing_revision.'+decision,object_type:'listing',object_id:id,district_id:row.district_id,reason,new_values:{revision_id:body.revision_id}});
      if(audit.error)return NextResponse.json({message:'Decision saved but the audit entry failed.'},{status:503});
      return NextResponse.json({ok:true,cleanup_pending:!cleaned,status:'active'},{headers:NO_STORE});
    }
    if(row.status!=='pending_review')return NextResponse.json({message:'Already reviewed.'},{status:409});
    const nextStatus = decision === 'approve' ? 'active' : 'rejected';
    const patch: Record<string, unknown> = {
      status: nextStatus,
      rejection_reason: nextStatus === 'rejected' ? reason || 'Changes requested by reviewer.' : null,
      updated_at: new Date().toISOString(),
    };
    if (nextStatus === 'active') {
      const photos=await sb.from('listing_media').select('id',{count:'exact',head:true}).eq('listing_id',id).eq('exif_stripped',true).in('moderation_status',['pending','approved']);
      if(photos.error||!photos.count||photos.count<3||photos.count>15)return NextResponse.json({message:'Require 3 to 15 processed photos.'},{status:422});
      try{await promoteGallery(sb,id,row.owner_profile_id)}
      catch{return NextResponse.json({message:'Could not preserve all photos. Approval stopped.'},{status:503})}
      patch.attributes={...row.attributes,photo_count:photos.count,processed_photos:true};
      patch.published_at = new Date().toISOString();
      patch.confirmed_at = new Date().toISOString();
      patch.expires_at = new Date(Date.now() + 45 * 86400_000).toISOString();
    }
    const { error } = await sb.from('listings').update(patch).eq('id', id).eq('status','pending_review').select('id').single();
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `listing.${decision}`,
      object_type: 'listing',
      object_id: id,
      district_id: row.district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 2. User verification (Blue badge — independent of payment)
  if (queue === 'user_verif') {
    if (!hasStaffPermission(user, 'verification.user')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: verification.user' }, { status: 403, headers: NO_STORE });
    }
    if (!['verify', 'info_required', 'reject', 'revoke'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('user_verifications').select('id, profile_id, assigned_district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && (!row.assigned_district_id || !user.assigned_districts.includes(row.assigned_district_id))) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      verify: 'verified',
      info_required: 'info_required',
      reject: 'rejected',
      revoke: 'revoked',
    };
    const nextStatus = statusMap[decision];
    const nowIso = new Date().toISOString();
    const expiresAt = nextStatus === 'verified' ? new Date(Date.now() + 365 * 86400_000).toISOString() : null;

    const { error } = await sb
      .from('user_verifications')
      .update({
        status: nextStatus,
        decision_reason: reason,
        external_method: body.external_method || undefined,
        checklist:{evidence_and_scope:body.checked===true},
        external_verified_at: nextStatus === 'verified' ? nowIso : null,
        expires_at: expiresAt,
        decided_by_staff: user.staff_id,
        decided_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

    await sb
      .from('profiles')
      .update({
        user_verification_status: nextStatus,
        user_verified_until: expiresAt,
        updated_at: nowIso,
      })
      .eq('id', row.profile_id);

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `user_verification.${decision}`,
      object_type: 'user_verification',
      object_id: id,
      district_id: row.assigned_district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 3. Property verification (Green badge — optional & independent)
  if (queue === 'prop_verif') {
    if (!hasStaffPermission(user, 'verification.property')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: verification.property' }, { status: 403, headers: NO_STORE });
    }
    if (!['verify', 'info_required', 'reject', 'revoke'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('property_verifications').select('id, listing_id, requester_profile_id, district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (row.requester_profile_id === user.id) {
      return NextResponse.json({ error: 'SELF_REVIEW_FORBIDDEN' }, { status: 403, headers: NO_STORE });
    }
    if (!isCentralOrSuper && !user.assigned_districts.includes(row.district_id)) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      verify: 'verified',
      info_required: 'info_required',
      reject: 'rejected',
      revoke: 'revoked',
    };
    const nextStatus = statusMap[decision];
    if(!reason)return NextResponse.json({message:'Add a reason for this decision.'},{status:422});
    const result=await sb.rpc('property_decision',{p_id:id,p_staff:user.staff_id,p_status:nextStatus,p_reason:reason});
    if(result.error)return NextResponse.json({message:'Verification unavailable.'},{status:503});
    if(!result.data)return NextResponse.json({message:'This property or request has changed.'},{status:409});
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 4. Business enrollment queue
  if (queue === 'business') {
    if (!hasStaffPermission(user, 'business.review')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: business.review' }, { status: 403, headers: NO_STORE });
    }
    if (!['approve', 'info_required', 'reject', 'suspend'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const { data: row } = await sb.from('business_profiles').select('id, owner_profile_id, district_id, status').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (!isCentralOrSuper && (!row.district_id || !user.assigned_districts.includes(row.district_id))) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const statusMap: Record<string, string> = {
      approve: 'approved',
      info_required: 'info_required',
      reject: 'rejected',
      suspend: 'suspended',
    };
    const nextStatus = statusMap[decision];
    const nowIso = new Date().toISOString();

    const { error } = await sb
      .from('business_profiles')
      .update({
        status: nextStatus,
        approved_at: nextStatus === 'approved' ? nowIso : null,
        updated_at: nowIso,
      })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

    await sb
      .from('profiles')
      .update({ business_status: nextStatus, updated_at: nowIso })
      .eq('id', row.owner_profile_id);

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `business.${decision}`,
      object_type: 'business_profile',
      object_id: id,
      district_id: row.district_id,
      reason,
      old_values: { status: row.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  // 5. Abuse reports queue
  if (queue === 'reports') {
    if (!hasStaffPermission(user, 'reports.manage')) {
      return NextResponse.json({ error: 'PERMISSION_DENIED', message: 'Missing permission: reports.manage' }, { status: 403, headers: NO_STORE });
    }
    if (!['dismiss', 'uphold'].includes(decision)) {
      return NextResponse.json({ error: 'INVALID_DECISION' }, { status: 422, headers: NO_STORE });
    }
    const nextStatus = decision === 'uphold' ? 'upheld' : 'dismissed';
    const { data: rep } = await sb.from('reports').select('id, district_id, status').eq('id', id).maybeSingle();
    if (!rep) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404, headers: NO_STORE });
    if (user.staff_role === 'area_admin' && (!rep.district_id || !user.assigned_districts.includes(rep.district_id))) {
      return NextResponse.json({ error: 'OUT_OF_DISTRICT_SCOPE' }, { status: 403, headers: NO_STORE });
    }

    const { error } = await sb
      .from('reports')
      .update({ status: nextStatus, resolution_note: reason, reviewed_by_staff: user.staff_id, resolved_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return NextResponse.json({ error: 'DB_ERROR', message: 'Unable to complete the request. Please try again.' }, { status: 500, headers: NO_STORE });

    await sb.from('audit_logs').insert({
      actor_profile_id: user.id,
      actor_staff_id: user.staff_id,
      action: `report.${decision}`,
      object_type: 'report',
      object_id: id,
      district_id: rep.district_id,
      reason,
      old_values: { status: rep.status },
      new_values: { status: nextStatus },
    });
    return NextResponse.json({ ok: true, status: nextStatus }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: 'UNSUPPORTED_QUEUE' }, { status: 422, headers: NO_STORE });
}
