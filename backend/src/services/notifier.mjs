/**
 * SNS Email Alert Publisher
 * Local mode: formats the exact Amazon SNS Subject & Message and logs it.
 * Phase 2 (AWS): publishes to SNS_TOPIC_ARN via @aws-sdk/client-sns.
 */
export async function publishSnsAlert({ trip, alert }) {
  const nextList =
    alert.nextService && alert.nextService.length > 0
      ? alert.nextService
          .map(
            (n) =>
              `• ${n.train} ${n.trainName} (${n.from} ${n.departure} -> ${n.to}${n.arrivalAtDest ? ` ${n.arrivalAtDest}` : ''}, ~${n.waitMin}m after ready)`
          )
          .join('\n')
      : 'No onward backup trains needed / available.';

  const subject = `[Fog Mode Alert] ${alert.state}: ${trip.legs.leg1.train} -> ${trip.legs.leg2.train} at ${trip.junction}`;
  const message = [
    `Fog Mode Connection Alert`,
    `-------------------------`,
    `Trip ID: ${trip.tripId}`,
    `Traveler Email: ${trip.email}`,
    `State Change: ${alert.previousState} -> ${alert.state}`,
    `Reason: ${alert.reason}`,
    `Data Confidence: ${alert.confidence}`,
    ``,
    `Next Available Connecting Trains:`,
    nextList,
    ``,
    `Timestamp: ${alert.ts}`,
  ].join('\n');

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
