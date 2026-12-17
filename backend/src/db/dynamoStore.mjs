import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';

const region = process.env.AWS_REGION || 'ap-south-1';
const rawClient = new DynamoDBClient({ region });
export const docClient = DynamoDBDocumentClient.from(rawClient, {
  marshallOptions: { removeUndefinedValues: true },
});

const TABLES = {
  Trips: process.env.TRIPS_TABLE || 'fog-mode-Trips',
  Timetable: process.env.TIMETABLE_TABLE || 'fog-mode-Timetable',
  Delays: process.env.DELAYS_TABLE || 'fog-mode-Delays',
  Alerts: process.env.ALERTS_TABLE || 'fog-mode-Alerts',
};

async function scanAll(tableName) {
  const items = [];
  let exclusiveStartKey;
  do {
    const res = await docClient.send(
      new ScanCommand({
        TableName: tableName,
        ExclusiveStartKey: exclusiveStartKey,
      })
    );
    if (res.Items) items.push(...res.Items);
    exclusiveStartKey = res.LastEvaluatedKey;
  } while (exclusiveStartKey);
  return items;
}

export const dynamoStore = {
  async listTrips() {
    const items = await scanAll(TABLES.Trips);
    return items.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  },

  async getTrip(tripId) {
    const { Item } = await docClient.send(
      new GetCommand({
        TableName: TABLES.Trips,
        Key: { tripId },
      })
    );
    return Item || null;
  },

  async putTrip(trip) {
    await docClient.send(
      new PutCommand({
        TableName: TABLES.Trips,
        Item: trip,
      })
    );
    return trip;
  },

  async listTimetable() {
    return scanAll(TABLES.Timetable);
  },

  async findTimetableStop(train, station) {
    const { Item } = await docClient.send(
      new GetCommand({
        TableName: TABLES.Timetable,
        Key: {
          train: String(train),
          station: String(station).toUpperCase(),
        },
      })
    );
    return Item || null;
  },

  async findTrainStops(train) {
    const { Items } = await docClient.send(
      new QueryCommand({
        TableName: TABLES.Timetable,
        KeyConditionExpression: '#tr = :train',
        ExpressionAttributeNames: { '#tr': 'train' },
        ExpressionAttributeValues: { ':train': String(train) },
      })
    );
    return (Items || []).sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));
  },

  async getDelay(train, station, source = null) {
    const { Item } = await docClient.send(
      new GetCommand({
        TableName: TABLES.Delays,
        Key: {
          train: String(train),
          station: String(station).toUpperCase(),
        },
      })
    );
    if (!Item) return null;

    if (source === 'SIMULATED') {
      if (Item.simulatedDelay !== undefined) {
        return {
          train: Item.train,
          station: Item.station,
          delay: Number(Item.simulatedDelay),
          source: 'SIMULATED',
          ts: Item.simulatedTs || Item.ts,
          note: Item.simulatedNote || Item.note || 'Simulated delay override',
        };
      }
      return Item.source === 'SIMULATED' ? Item : null;
    }

    if (source && Item.source !== source) {
      return null;
    }
    return Item;
  },

  async putDelay({ train, station, delay, source, ts, note }) {
    const tr = String(train);
    const st = String(station).toUpperCase();
    const existing = await this.getDelay(tr, st, null);
    const nowTs = ts || new Date().toISOString();
    const numDelay = Number(delay);

    const item = {
      ...(existing || {}),
      train: tr,
      station: st,
      delay: numDelay,
      source,
      ts: nowTs,
      note: note || '',
    };

    if (source === 'SIMULATED') {
      item.simulatedDelay = numDelay;
      item.simulatedTs = nowTs;
      item.simulatedNote = note || 'Simulated delay override';
    }

    await docClient.send(
      new PutCommand({
        TableName: TABLES.Delays,
        Item: item,
      })
    );
    return item;
  },

  async listAlerts(tripId = null) {
    if (tripId) {
      const { Items } = await docClient.send(
        new QueryCommand({
          TableName: TABLES.Alerts,
          KeyConditionExpression: 'tripId = :tid',
          ExpressionAttributeValues: { ':tid': String(tripId) },
          ScanIndexForward: false,
        })
      );
      return Items || [];
    }

    const items = await scanAll(TABLES.Alerts);
    return items.sort(
      (a, b) => new Date(b.ts || 0).getTime() - new Date(a.ts || 0).getTime()
    );
  },

  async putAlert(alert) {
    await docClient.send(
      new PutCommand({
        TableName: TABLES.Alerts,
        Item: alert,
      })
    );
    return alert;
  },
};
