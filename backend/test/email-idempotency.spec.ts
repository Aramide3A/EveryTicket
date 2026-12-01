import { jest } from '@jest/globals';
import { createResendEmailSender } from '../src/worker/resend-email-sender.js';

test('passes the stable notification key as the provider idempotency key', async () => {
  const send = jest.fn(async (_message: unknown, _options?: { idempotencyKey?: string }) => { void _message; void _options; return { data: { id: 'email' }, error: null }; });
  const sender = createResendEmailSender({ config: { apiKey: 'test', from: 'tickets@example.test' }, client: { emails: { send } } });
  await sender.send({ to: 'guest@example.test', subject: 'Tickets', text: 'Ready', idempotencyKey: 'order:1:confirmation' });
  expect(send.mock.calls[0][1]).toEqual({ idempotencyKey: 'order:1:confirmation' });
  expect(send.mock.calls[0][0]).not.toHaveProperty('idempotencyKey');
});
