import { localStore } from './localStore.mjs';
import { dynamoStore } from './dynamoStore.mjs';

export function isAwsMode() {
  return (
    process.env.STORAGE_MODE === 'aws' ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

export const db = isAwsMode() ? dynamoStore : localStore;
