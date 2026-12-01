import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createDatabaseClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl })
  });
}

const sharedClients = new Map<string, PrismaClient>();

export function getSharedDatabaseClient(databaseUrl: string): PrismaClient {
  let client = sharedClients.get(databaseUrl);
  if (!client) {
    client = createDatabaseClient(databaseUrl);
    sharedClients.set(databaseUrl, client);
  }
  return client;
}

export async function disconnectSharedDatabaseClients(): Promise<void> {
  const clients = [...sharedClients.values()];
  sharedClients.clear();
  await Promise.all(clients.map((client) => client.$disconnect()));
}
