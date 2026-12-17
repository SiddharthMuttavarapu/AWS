import { db } from './db/localStore.mjs';
import { handler as checkerHandler } from './lambdas/checkerLambda.mjs';

const args = process.argv.slice(2);
if (args.includes('--reset')) {
  db.reset();
  console.log('Reset local DynamoDB-mock store (backend/data/db.json).');
}

const result = await checkerHandler({ bypassWeatherCache: true });
console.log(JSON.stringify(result, null, 2));
