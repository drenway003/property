// Checks use environment variable names and booleans only. Do not print provider values.
import {readFileSync} from 'node:fs';
const env=process.env;
let failures=0;
function check(label,ok){
 console.log(ok?'PASS':'BLOCKED',label);
 if(!ok)failures++;
}
for(const name of ['PB_DEMO_LOGIN','PB_TEST_ENVIRONMENT','PB_LOCAL_ONLY','EXPOSE_SANDBOX_OTP','ALLOW_DEV_ACCOUNT_SWITCHER']){
 check(name+' disabled',env[name]!=='true');
}
check('Supabase environment configured',Boolean(env.SUPABASE_URL&&env.SUPABASE_SECRET_KEY&&env.SUPABASE_PUBLISHABLE_KEY));
if(env.SUPABASE_URL?.includes('splilaiowqucsdmdvdld'))console.log('REVIEW Current project contains test data. Review accounts and sample content before release.');
check('Turnstile pair',Boolean(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY&&env.TURNSTILE_SECRET_KEY&&![env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,env.TURNSTILE_SECRET_KEY].some(v=>/^[123]x0{10}/.test(v))));
check('Retention policy and purge project',Boolean(env.PB_APPROVED_RETENTION_VERSION&&env.SUPABASE_URL&&env.PB_PURGE_PROJECT===new URL(env.SUPABASE_URL).hostname));
check('Legal review and operator contact',Boolean(env.PB_LEGAL_REVIEW_VERSION&&env.PB_OPERATOR_NAME&&env.PB_PRIVACY_CONTACT));
check('Session signing secret',Boolean(env.SESSION_SECRET?.length>=32));
check('Staff MFA required',env.REQUIRE_STAFF_MFA==='true');
check('FREE platform',(env.PLATFORM_MODE||'FREE')==='FREE'&&(env.NEXT_PUBLIC_PLATFORM_MODE||'FREE')==='FREE');
const otp=readFileSync('apps/web/src/app/api/v1/auth/otp/request/route.ts','utf8');
check('Live SMS delivery implemented and configured',Boolean(!otp.includes('SMS_UNAVAILABLE')&&env.SMS_PROVIDER&&!['sandbox','fake'].includes(env.SMS_PROVIDER)));
check('Public HTTPS origin',/^https:\/\//.test(env.NEXT_PUBLIC_SITE_URL||''));
if(failures)process.exitCode=1;
console.log('This preflight cannot certify provider delivery, legal review, backups, staff enrollment, or end-to-end production behavior.');
