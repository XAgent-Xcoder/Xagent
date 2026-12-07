import { describe, expect, it } from 'vitest'
import { generateKeyPairSync, verify } from 'node:crypto'
import { fcmToken, type FcmConfig } from '../src/fcm.js'

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 })
const config: FcmConfig = {
  projectId: 'test-project',
  clientEmail: 'sender@test-project.iam.gserviceaccount.com',
  privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
}

describe('FCM service-account JWT', () => {
  it('requests the Firebase Cloud Messaging scope, which Google rejects the token without', () => {
    const [header, payload, signature] = fcmToken(config, 1_700_000_000).split('.')
    expect(JSON.parse(Buffer.from(header!, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' })
    expect(JSON.parse(Buffer.from(payload!, 'base64url').toString())).toEqual({
      iss: 'sender@test-project.iam.gserviceaccount.com',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_700_000_000,
      exp: 1_700_003_600,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    })
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), pair.publicKey, Buffer.from(signature!, 'base64url'))).toBe(true)
  })

  it('uses the configured token URL as the audience', () => {
    const [, payload] = fcmToken({ ...config, tokenUrl: 'http://127.0.0.1:1/token' }, 1).split('.')
    expect(JSON.parse(Buffer.from(payload!, 'base64url').toString()).aud).toBe('http://127.0.0.1:1/token')
  })
})
