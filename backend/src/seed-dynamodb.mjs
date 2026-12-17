import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { parseTimetableCsv } from './db/timetableCsv.mjs';

const region = process.env.AWS_REGION || 'ap-south-1';
const tableName = process.argv[2] || process.env.TIMETABLE_TABLE || 'fog-mode-Timetable';

const client = new DynamoDBClient({ region });
const docClient = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

const rows = parseTimetableCsv();
if (rows.length === 0) {
  throw new Error('No rows found in backend/data/timetable.csv');
}

console.log(`Seeding ${rows.length} timetable stops into DynamoDB table "${tableName}" (${region})...`);

// DynamoDB BatchWriteItem limit is 25 items per request
const CHUNK_SIZE = 25;
let written = 0;

for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
  const chunk = rows.slice(i, i + CHUNK_SIZE);
  let requestItems = {
    [tableName]: chunk.map((item) => ({
      PutRequest: { Item: item },
    })),
  };

  let attempt = 0;
  while (requestItems[tableName] && requestItems[tableName].length > 0) {
    const res = await docClient.send(
      new BatchWriteCommand({ RequestItems: requestItems })
    );
    const unprocessed = res.UnprocessedItems?.[tableName] || [];
    written += requestItems[tableName].length - unprocessed.length;
    if (unprocessed.length === 0) break;

    attempt += 1;
    if (attempt > 5) {
      throw new Error(`Exceeded retry limit with ${unprocessed.length} unprocessed items`);
    }
    await new Promise((r) => setTimeout(r, 150 * attempt));
    requestItems = { [tableName]: unprocessed };
  }
}

console.log(`Successfully seeded ${written} timetable items into "${tableName}".`);
