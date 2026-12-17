import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

const snsTopicArn = process.env.SNS_TOPIC_ARN || '';
const snsClient = snsTopicArn
  ? new SNSClient({ region: process.env.AWS_REGION || 'ap-south-1' })
  : null;

/**
 * SNS Email Alert Publisher
 * AWS mode: publishes directly to SNS_TOPIC_ARN via @aws-sdk/client-sns.
 * Local mode: formats the exact Amazon SNS Subject & Message and logs it.
 */
export async function publishSnsAlert({ trip, alert }) {
  const nextList =
    alert.nextService && alert.nextService.length > 0
      ? alert.nextService
          .map(
            (n) =>
              `- ${n.train} ${n.trainName} (${n.from} ${n.departure} -> ${n.to}${n.arrivalAtDest ? ` ${n.arrivalAtDest}` : ''}, ~${n.waitMin}m after ready)`
          )
          .join('\n')
      : 'No onward backup trains needed / available.';

  const subject = `[Fog Mode Alert] ${alert.state}: ${trip.legs.leg1.train} -> ${trip.legs.leg2.train} at ${trip.junction}`.slice(
    0,
    100
  );

  const message = [
    'Fog Mode Connection Alert',
    '-------------------------',
    `Trip ID: ${trip.tripId}`,
    `Traveler Email: ${trip.email}`,
    `State Change: ${alert.previousState} -> ${alert.state}`,
    `Reason: ${alert.reason}`,
    `Data Confidence: ${alert.confidence}`,
    '',
    'Next Available Connecting Trains:',
    nextList,
    '',
    `Timestamp: ${alert.ts}`,
  ].join('\n');

  if (snsClient && snsTopicArn) {
    try {
      const out = await snsClient.send(
        new PublishCommand({
          TopicArn: snsTopicArn,
          Subject: subject,
          Message: message,
        })
      );
      return {
        provider: 'AWS_SNS',
        topicArn: snsTopicArn,
        messageId: out.MessageId || null,
        subject,
        message,
        deliveredTo: trip.email,
        publishedAt: new Date().toISOString(),
      };
    } catch (err) {
      console.error('[notifier] AWS SNS publish failed:', err);
      return {
        provider: 'AWS_SNS_ERROR',
        topicArn: snsTopicArn,
        error: err?.message || 'SNS publish failed',
        subject,
        message,
        deliveredTo: trip.email,
        publishedAt: new Date().toISOString(),
      };
    }
  }

  console.log('\n================ [MOCK SNS EMAIL PUBLISH] ================');
  console.log(`To (SNS Topic / Subscriber): ${trip.email}`);
  console.log(`Subject: ${subject}`);
  console.log(message);
  console.log('==========================================================\n');

  return {
    provider: 'LOCAL_SNS_MOCK',
    subject,
    message,
    deliveredTo: trip.email,
    publishedAt: new Date().toISOString(),
  };
}
