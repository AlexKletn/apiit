import { expect, jest, test } from '@jest/globals';
import { createEvents } from '../../src/core/events/events.js';

test('skips removed subscriptions and defers new ones to the next publication', () => {
  const events = createEvents<{ data: string }>(jest.fn());
  const calls: string[] = [];
  const late = (value: string) => calls.push(`late:${value}`);
  const repeated = (value: string) => calls.push(`regular:${value}`);
  let unsubscribe = () => {};
  events.subscriber.once('data', () => {
    unsubscribe();
    events.subscriber.on('data', late);
  });
  unsubscribe = events.subscriber.on('data', (value) => calls.push(`removed:${value}`));
  events.subscriber.on('data', repeated);
  events.subscriber.on('data', repeated);

  events.emit('data', 'first');
  unsubscribe();
  events.emit('data', 'second');

  expect(calls).toEqual(['regular:first', 'regular:second', 'late:second']);
});

test('removes a once handler before a nested publication and isolates observer errors', async () => {
  const report = jest.fn();
  const events = createEvents<{ data: number }>(report);
  const failure = new Error('observer rejected');
  const once = jest.fn(() => events.emit('data', 2));
  const regular = jest.fn<(value: number) => void>();
  events.subscriber.once('data', once);
  events.subscriber.on('data', async () => { throw failure; });
  events.subscriber.on('data', regular);

  events.emit('data', 1);
  await Promise.resolve();

  expect(once).toHaveBeenCalledTimes(1);
  expect(regular.mock.calls).toEqual([[2], [1]]);
  expect(report.mock.calls).toEqual([[failure], [failure]]);
});

test('releases subscriptions when their owner closes during publication', () => {
  const events = createEvents<{ data: number }>(jest.fn());
  const remaining = jest.fn();
  events.subscriber.on('data', events.close);
  events.subscriber.on('data', remaining);
  events.emit('data', 1);
  events.emit('data', 2);
  expect(remaining).not.toHaveBeenCalled();
});
