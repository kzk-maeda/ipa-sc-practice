import { activityTag, reconcile } from './activity.mjs'
import { ECSClient, DescribeServicesCommand, UpdateServiceCommand, TagResourceCommand } from '@aws-sdk/client-ecs'
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const ecs = new ECSClient({})
const sqs = new SQSClient({})
const { CLUSTER, SERVICE, QUEUE, ISSUER, AUDIENCE } = process.env
const keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', ISSUER))
export async function handler(event) {
  if (event.requestContext?.http) {
    if (event.requestContext.http.method !== 'POST' || event.rawPath !== '/') return { statusCode: 404 }
    try {
      await jwtVerify(event.headers?.['cf-access-jwt-assertion'] || '', keys, {
        issuer: ISSUER, audience: AUDIENCE, algorithms: ['RS256'], requiredClaims: ['sub', 'exp'],
      })
    } catch { return { statusCode: 403 } }
    await sqs.send(new SendMessageCommand({
      QueueUrl: QUEUE, MessageGroupId: 'service', MessageBody: 'visit',
      MessageDeduplicationId: 'visit-' + Math.floor(Date.now() / 10000),
    }))
    return { statusCode: 204 }
  }
  for (const record of event.Records) {
    const kind = record.body === 'visit' ? 'visit' : 'tick'
    if (kind === 'tick' && JSON.parse(record.body).source !== 'aws.events') throw new Error('Unexpected scaling event')
    const result = await ecs.send(new DescribeServicesCommand({ cluster: CLUSTER, services: [SERVICE], include: ['TAGS'] }))
    const service = result.services?.[0]
    if (!service || service.status !== 'ACTIVE') throw new Error('Service unavailable')
    await reconcile(kind, Number(record.attributes.SentTimestamp), Date.now(), service,
      desiredCount => ecs.send(new UpdateServiceCommand({ cluster: CLUSTER, service: SERVICE, desiredCount })),
      time => ecs.send(new TagResourceCommand({ resourceArn: service.serviceArn, tags: [{ key: activityTag, value: String(time) }] })))
  }
}
