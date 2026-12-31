import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { ApiError, Store } from '../src/store.js'
import { IdentitySessions, XcodexProvider, externalUserId, type IdentityGrant, type IdentityProvider, type UpstreamLogger } from '../src/xcodex-auth.js'
const issuer='https://xcodex.example', supabase='https://identity.example', subject=randomUUID()
const user={id:subject,email:'alice@example.com'}
const grant=():IdentityGrant=>({issuer,subject,email:user.email,provider:'local',token:'upstream-private-token',expiresAt:Date.now()+86400000})
const dirs:string[]=[],sessions:IdentitySessions[]=[]
afterEach(()=>{for(const s of sessions.splice(0))s.close();for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true});vi.restoreAllMocks();vi.useRealTimers()})
function fixture(){const dir=mkdtempSync(join(tmpdir(),'remote-identity-'));dirs.push(dir);const file=join(dir,'state.json');return {file,store:new Store(file,'admin@example.com','legacy-password-123')}}
const device=()=>({deviceId:randomUUID(),identityKey:Buffer.alloc(32,1).toString('base64url'),name:'device',role:'client' as const,platform:'linux',clientVersion:'0.6.4'})
function provider(routes:(url:string,init:RequestInit)=>[number,unknown],log?:UpstreamLogger){
 const calls:{url:string,init:RequestInit}[]=[]
 const request=vi.fn(async(input: string|URL|Request,init:RequestInit={})=>{const url=String(input);calls.push({url,init});const [status,data]=routes(url,init);return new Response(JSON.stringify(data),{status})}) as typeof fetch
 return {auth:new XcodexProvider(issuer,supabase,request,log),calls}
}
const config={local_auth:true,supabase:{enabled:true,url:supabase,publishable_key:'public-key'}}
describe('xcodex identity adapter',()=>{
 it('uses the portal-validated email as the local identity without the bundled /me lookup',async()=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:[200,{email:'alice@example.com',token:'local_'+'a'.repeat(64)}])
  const result=await auth.login('alice@example.com','test-password')
  expect(result.subject).toBe('alice@example.com');expect(result.email).toBe('alice@example.com');expect(result.provider).toBe('local');expect(result.subjectSource).toBe('email')
  expect(calls.map(c=>c.url)).toEqual([issuer+'/api/portal/config',issuer+'/api/portal/auth/login'])
  expect(calls.every(c=>c.init.redirect==='error')).toBe(true)
 })
 it('derives the Supabase identity from the GoTrue user object without calling the portal',async()=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:url.includes('/token?')?[200,{access_token:'a'.repeat(32),refresh_token:'r'.repeat(32),expires_in:3600,user:{id:subject,email:user.email}}]:[200,user])
  const result=await auth.passwordLogin(user.email,'test-password')
  expect(result.subject).toBe(subject);expect(result.email).toBe(user.email);expect(result.subjectSource).toBe('supabase')
  expect(calls.some(c=>c.url.endsWith('/me'))).toBe(false)
 })
 it('fails retryable when the GoTrue response carries no user object',async()=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:url.includes('/token?')?[200,{access_token:'a'.repeat(32),refresh_token:'r'.repeat(32),expires_in:3600}]:[200,user])
  await expect(auth.passwordLogin(user.email,'test-password')).rejects.toMatchObject({code:'AUTH_SERVICE_UNAVAILABLE'})
  expect(calls.some(c=>c.url.includes('/portal/me'))).toBe(false)
 })
 it('uses legacy password grant only after the precise non-local account response',async()=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:url.endsWith('/auth/login')?[404,{error:'该邮箱不是本地账户'}]:url.includes('/token?')?[200,{access_token:'legacy-token',refresh_token:'legacy-refresh',expires_in:3600,user:{id:subject,email:user.email}}]:[200,user])
  expect((await auth.login('alice@example.com','test-password')).provider).toBe('supabase')
  expect(calls.find(c=>c.url.includes('/token?'))?.url).toBe(supabase+'/auth/v1/token?grant_type=password')
 })
 it.each([
  [401,{error:'邮箱或密码不正确'},'AUTH_INVALID'],[404,{error:'接口不存在'},'AUTH_SERVICE_UNAVAILABLE'],
  [503,{error:'upstream detail'},'AUTH_SERVICE_UNAVAILABLE'],[429,{},'RATE_LIMITED'],
  [403,{error:'计费账户未启用'},'ACCOUNT_DISABLED'],[403,{error:'请先完成邮箱验证'},'EMAIL_NOT_VERIFIED'],
  [403,{error:'unknown restriction'},'AUTH_ACCESS_DENIED'],[409,{},'ACCOUNT_IDENTITY_CONFLICT'],
 ])('preserves failure category and never falls back: %s %j',async(status,body,code)=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:[status as number,body])
  await expect(auth.login('alice@example.com','test-password')).rejects.toMatchObject({code})
  expect(calls.some(c=>c.url.startsWith(supabase))).toBe(false)
 })
 // Wrong password and unknown email must be indistinguishable to a caller: same code and status,
 // and never the former AUTH_NOT_REGISTERED answer that confirmed an email has no account.
 it.each([
  ['portal wrong password',[401,{error:'邮箱或密码不正确'}],false],
  ['portal unknown email routed to Supabase, which rejects',[404,{error:'该邮箱不是本地账户'}],true],
 ])('answers a rejected password identically for any email: %s',async(_label,portal,routed)=>{
  for (const email of ['alice@example.com','nobody@example.com']) {
   const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:url.endsWith('/auth/login')?portal:url.includes('/token?')?[400,{error_code:'invalid_credentials',msg:'Invalid login credentials'}]:[200,user])
   await expect(auth.login(email,'test-password')).rejects.toMatchObject({code:'AUTH_INVALID',status:401})
   expect(calls.some(c=>c.url.startsWith(supabase))).toBe(routed)
   expect(calls.some(c=>c.url.endsWith('/me'))).toBe(false)
  }
 })
 // Email-code failures are about the code, not a password.
 it.each([[403,'otp_expired'],[400,'invalid_credentials'],[400,undefined]])('reports a rejected email code as a code error, not a wrong password: %s %s',async(status,error_code)=>{
  const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[status,{error_code,msg:'upstream detail'}])
  const rejected=auth.verifyOtp(user.email,'000000')
  await expect(rejected).rejects.toMatchObject({code:'AUTH_CODE_INVALID',status:401})
  await expect(rejected).rejects.not.toMatchObject({code:'AUTH_SERVICE_UNAVAILABLE'})
 })
 it('does not report an email code the upstream would not send as a service outage',async()=>{
  const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[422,{error_code:'otp_disabled'}])
  await expect(auth.sendOtp(user.email)).rejects.toMatchObject({code:'AUTH_CODE_UNAVAILABLE',status:401})
 })
 it('keeps real upstream outages and throttling retryable or rate-limited instead of reclassifying them',async()=>{
  for (const [status,body,code] of [[503,{error_code:'otp_disabled'},'AUTH_SERVICE_UNAVAILABLE'],[500,{},'AUTH_SERVICE_UNAVAILABLE'],[429,{},'RATE_LIMITED'],[404,{error:'接口不存在'},'AUTH_SERVICE_UNAVAILABLE']] as const) {
   const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[status,body])
   await expect(auth.sendOtp(user.email)).rejects.toMatchObject({code})
   await expect(auth.passwordLogin(user.email,'test-password')).rejects.toMatchObject({code})
  }
 })
 it('pins the Supabase destination before forwarding any password',async()=>{
  const {auth,calls}=provider(()=>[200,{...config,supabase:{...config.supabase,url:'https://attacker.example'}}])
  await expect(auth.login('alice@example.com','test-password')).rejects.toMatchObject({code:'AUTH_SERVICE_UNAVAILABLE'})
  expect(calls).toHaveLength(1)
 })
 it('confirms the refreshed Supabase account and rejects a changed subject without the portal',async()=>{
  const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:[200,{access_token:'new-access',refresh_token:'new-refresh',expires_in:3600,user:{id:subject,email:user.email}}])
  const result=await auth.verify({...grant(),provider:'supabase',subjectSource:'supabase',refreshToken:'old-refresh',expiresAt:Date.now()-1})
  expect(result.token).toBe('new-access');expect(result.refreshToken).toBe('new-refresh');expect(result.email).toBe(user.email)
  expect(JSON.parse(calls.find(c=>c.url.includes('/token?'))!.init.body as string)).toEqual({refresh_token:'old-refresh'})
  expect(calls.some(c=>c.url.includes('/portal/me'))).toBe(false)
  await expect(auth.verify({...grant(),provider:'supabase',subjectSource:'supabase',subject:randomUUID(),refreshToken:'old-refresh',expiresAt:Date.now()-1})).rejects.toMatchObject({code:'ACCOUNT_IDENTITY_CONFLICT'})
  await expect(auth.verify({...grant(),expiresAt:Date.now()-1})).rejects.toMatchObject({code:'REAUTH_REQUIRED'})
 })
})
describe('encrypted credential lifecycle and tenant storage',()=>{
 it('stores only encrypted upstream grants, survives restart and rejects wrong encryption key',async()=>{
  const {file,store}=fixture();const api:IdentityProvider={login:async()=>grant(),verify:async g=>g}
  const manager=new IdentitySessions(store,api,'a'.repeat(64));sessions.push(manager)
  const id=await manager.login(user.email,'password-not-persisted')
  const raw=readFileSync(file,'utf8');expect(raw).not.toContain('upstream-private-token');expect(raw).not.toContain('password-not-persisted')
  expect(()=>new IdentitySessions(store,api,'b'.repeat(64))).toThrow('AUTH_SERVICE_UNAVAILABLE')
  const next=new IdentitySessions(new Store(file,'admin@example.com','legacy-password-123'),api,'a'.repeat(64));sessions.push(next)
  await next.ensure(id);expect(()=>next.requireCached(id)).not.toThrow()
 })
 it('confirms a supabase-sourced identity on refresh without the portal and rejects a different account',async()=>{
  const {store}=fixture()
  const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[200,{access_token:'a'.repeat(32),refresh_token:'r'.repeat(32),expires_in:3600,user:{id:subject,email:user.email}}])
  const manager=new IdentitySessions(store,auth,'a'.repeat(64));sessions.push(manager)
  const id=await manager.accept({...grant(),provider:'supabase',subjectSource:'supabase',refreshToken:'old',expiresAt:Date.now()-1})
  const token=store.register(device(),id)
  await manager.ensure(id,true);expect(()=>manager.requireCached(id)).not.toThrow()
  const stranger=await manager.accept({...grant(),email:'stranger@example.com',provider:'supabase',subjectSource:'supabase',subject:randomUUID(),refreshToken:'old2',expiresAt:Date.now()-1})
  const strangerToken=store.register(device(),stranger)
  await expect(manager.ensure(stranger,true)).rejects.toMatchObject({code:'ACCOUNT_IDENTITY_CONFLICT'})
  expect(()=>store.authenticate(strangerToken.accessToken)).toThrow('AUTH_INVALID')
  expect(store.authenticate(token.accessToken).ownerId).toBe(id)
 })
 it('migrates devices to the re-derived identity of the same email and removes the stale one',()=>{
  const {store}=fixture(),a=externalUserId(grant()),b=externalUserId({...grant(),subject:'alice@example.com'})
  store.setUser(a,user.email,'encrypted-a');store.setUser(b,user.email,'encrypted-b')
  const token=store.register(device(),a)
  store.migrateUser(a,b)
  expect(store.list(b)).toHaveLength(1);expect(store.list(a)).toEqual([])
  expect(store.authenticate(token.accessToken).ownerId).toBe(b)
  expect(store.migrateUser(a,b)).toBeUndefined()
 })
 it('rejects cross-user registration and preserves both users over legacy password changes',()=>{
  const {file,store}=fixture(),a=externalUserId(grant()),b=externalUserId({...grant(),subject:randomUUID()})
  store.setUser(a,user.email,'encrypted-a');store.setUser(b,'b@example.com','encrypted-b')
  const d=device(),access=store.register(d,a);expect(()=>store.register(d,b)).toThrow('DEVICE_NOT_FOUND')
  expect(store.list(b)).toEqual([]);expect(()=>store.owned(d.deviceId,b)).toThrow('DEVICE_NOT_FOUND')
  const next=new Store(file,'admin@example.com','different-legacy-password');expect(next.authenticate(access.accessToken).ownerId).toBe(a)
 })
 it('migrates v1 without reassigning legacy devices and keeps an exact recovery copy',()=>{
  const {file,store}=fixture(),d=device(),tokens=store.register(d)
  const v1=JSON.parse(readFileSync(file,'utf8'));v1.version=1;delete v1.users;for(const d of Object.values(v1.devices) as any[])delete d.ownerId
  const raw=JSON.stringify(v1);writeFileSync(file,raw)
  const next=new Store(file,'admin@example.com','legacy-password-123')
  expect(next.authenticate(tokens.accessToken).ownerId).toBe(next.legacyUserId)
  expect(readFileSync(file+'.v1-backup','utf8')).toBe(raw)
  expect(next.refresh(d.deviceId,tokens.refreshToken).accessToken).toBeTruthy()
 })
 it('fails closed on outage without deleting credentials, but revokes them on confirmed disable',async()=>{
  const {store}=fixture();let error:ApiError|undefined
  const api:IdentityProvider={login:async()=>grant(),verify:async g=>{if(error)throw error;return g}}
  const manager=new IdentitySessions(store,api,'a'.repeat(64));sessions.push(manager)
  const id=await manager.login(user.email,'password'),d=device(),token=store.register(d,id)
  error=new ApiError('AUTH_SERVICE_UNAVAILABLE',503)
  await expect(manager.ensure(id,true)).rejects.toMatchObject({code:error.code})
  expect(()=>manager.requireCached(id)).toThrow(error.code);expect(store.authenticate(token.accessToken).ownerId).toBe(id)
  error=undefined;await manager.ensure(id,true)
  error=new ApiError('ACCOUNT_DISABLED',403)
  await expect(manager.ensure(id,true)).rejects.toMatchObject({code:error.code})
  expect(()=>store.authenticate(token.accessToken)).toThrow('AUTH_INVALID')
 })
 it('treats legacy grants without a subject source as retryable and preserves sessions and devices',async()=>{
  const {store}=fixture()
  const {auth}=provider(url=>{
   if(url.endsWith('/config'))return [200,config]
   if(url.endsWith('/auth/login'))return [200,{email:user.email,token:'local_'+'a'.repeat(64)}]
   return [200,{access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:subject,email:user.email}}]
  })
  const manager=new IdentitySessions(store,auth,'a'.repeat(64));sessions.push(manager)
  const id=await manager.accept(grant()),d=device(),token=store.register(d,id)
  await expect(manager.ensure(id,true)).rejects.toMatchObject({code:'AUTH_SERVICE_UNAVAILABLE',status:503})
  expect(()=>manager.requireCached(id)).toThrow('AUTH_SERVICE_UNAVAILABLE')
  expect(store.authenticate(token.accessToken).ownerId).toBe(id);expect(store.list(id)).toHaveLength(1)
  const relogin=await manager.login(user.email,'password');expect(relogin).not.toBe(id)
  expect(store.list(relogin)).toHaveLength(1)
  expect(()=>manager.requireCached(relogin)).not.toThrow()
  expect(store.authenticate(token.accessToken).ownerId).toBe(relogin)
 })
 it('logs upstream failure detail for diagnosis without exposing it to clients',async()=>{
  const log={warn:vi.fn()} satisfies UpstreamLogger
  const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[403,{error:'计费账户未启用'}],log)
  await expect(auth.oauthExchange('code','verifier')).rejects.toMatchObject({code:'ACCOUNT_DISABLED'})
  const event=log.warn.mock.calls.map(c=>c[0])
  expect(event).toContain('identity_upstream_rejected')
  const meta=log.warn.mock.calls.find(c=>c[0]==='identity_upstream_rejected')![1] as Record<string,unknown>
  expect(meta.httpStatus).toBe(403);expect(meta.upstreamError).toContain('计费账户未启用')
  expect(JSON.stringify(log.warn.mock.calls)).not.toContain('upstream-private-token')
 })
 it('deduplicates verification and ignores stale failure after a new successful login',async()=>{
  const {store}=fixture();let reject!:(e:Error)=>void
  const verify=vi.fn(()=>new Promise<IdentityGrant>((_,r)=>reject=r))
  const api:IdentityProvider={login:async()=>grant(),verify}
  const manager=new IdentitySessions(store,api,'a'.repeat(64));sessions.push(manager)
  const id=await manager.login(user.email,'password'),d=device(),token=store.register(d,id)
  const p=manager.ensure(id,true),p2=manager.ensure(id,true);expect(p).toBe(p2)
  await manager.login(user.email,'password');reject(new ApiError('ACCOUNT_DISABLED',403));await p
  expect(()=>manager.requireCached(id)).not.toThrow();expect(store.authenticate(token.accessToken).ownerId).toBe(id);expect(verify).toHaveBeenCalledTimes(1)
 })
})

it('exchanges browser Google/OTP/password credentials through the pinned Supabase identity',async()=>{
 const {auth,calls}=provider(url=>url.endsWith('/config')?[200,config]:url.endsWith('/otp')?[200,{}]:[200,{access_token:'supabase-access',refresh_token:'supabase-refresh',expires_in:3600,user:{id:subject,email:user.email}}])
 const redirect='https://remote.example/api/v1/auth/supabase/callback?remote_state=nonce'
 const url=new URL(await auth.oauthUrl(redirect,'challenge'))
 expect(url.origin).toBe(supabase);expect(url.searchParams.get('provider')).toBe('google');expect(url.searchParams.get('redirect_to')).toBe(redirect);expect(url.searchParams.get('code_challenge_method')).toBe('s256')
 expect((await auth.oauthExchange('code','verifier')).subject).toBe(subject)
 expect(JSON.parse(calls.find(c=>c.url.includes('grant_type=pkce'))!.init.body as string)).toEqual({auth_code:'code',code_verifier:'verifier'})
 await auth.sendOtp(user.email)
 expect(JSON.parse(calls.find(c=>c.url.endsWith('/otp'))!.init.body as string)).toEqual({email:user.email,create_user:false})
 expect((await auth.verifyOtp(user.email,'123456')).subject).toBe(subject)
 expect((await auth.passwordLogin(user.email,'test-password')).subject).toBe(subject)
 expect(calls.some(c=>c.url.includes('/portal/me'))).toBe(false)
 expect(calls.some(c=>c.url.endsWith('/auth/login'))).toBe(false)
})

it('checks Apple against the pinned Supabase settings and creates the PKCE URL', async () => {
 const { auth, calls } = provider(url => url.endsWith('/config') ? [200, config] : [200, { external: { apple: true } }])
 const redirect = 'https://remote.example/api/v1/auth/supabase/callback?remote_state=nonce'
 const url = new URL(await auth.oauthUrl(redirect, 'challenge', 'apple'))
 expect(calls.map(c => c.url)).toEqual([issuer + '/api/portal/config', supabase + '/auth/v1/settings'])
 expect(calls[1]!.init).toMatchObject({ method: 'GET', redirect: 'error', headers: { apikey: 'public-key' } })
 expect(url.origin + url.pathname).toBe(supabase + '/auth/v1/authorize')
 expect(Object.fromEntries(url.searchParams)).toMatchObject({
  provider: 'apple', redirect_to: redirect, code_challenge: 'challenge', code_challenge_method: 's256',
 })
})

it.each([
 [200, { external: { apple: false } }, 'AUTH_APPLE_NOT_ENABLED'],
 [200, { external: {} }, 'AUTH_SERVICE_UNAVAILABLE'],
 [503, { external: { apple: true } }, 'AUTH_SERVICE_UNAVAILABLE'],
] as const)('rejects an unavailable Apple provider (%s, %j) without disabling Google', async (status, data, code) => {
 const { auth, calls } = provider(url => url.endsWith('/config') ? [200, config] : [status, data])
 const callback = 'https://remote.example/api/v1/auth/supabase/callback'
 await expect(auth.oauthUrl(callback, 'challenge', 'apple')).rejects.toMatchObject({ status: 503, code })
 expect(new URL(await auth.oauthUrl(callback, 'challenge')).searchParams.get('provider')).toBe('google')
 expect(calls.filter(c => c.url.endsWith('/settings'))).toHaveLength(1)
})

it('reports expired email codes as a code error, not account disablement or a wrong password',async()=>{
 const {auth}=provider(url=>url.endsWith('/config')?[200,config]:[403,{error_code:'otp_expired'}])
 await expect(auth.verifyOtp(user.email,'123456')).rejects.toMatchObject({code:'AUTH_CODE_INVALID',status:401})
})
