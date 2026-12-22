/// <reference types="jest" />
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { sendLocations } from './rider-api';
import { startBackgroundTracking, stopBackgroundTracking } from './location-task';

const mockStore = new Map<string, string>();
jest.mock('@/lib/storage', () => ({ mmkv: { getString: (name: string) => mockStore.get(name), set: (name: string, value: string) => mockStore.set(name, value), remove: (name: string) => mockStore.delete(name) } }));
jest.mock('@/lib/api/client', () => ({ ApiRequestError: class extends Error { code = 'conflict'; } }));
jest.mock('./rider-api', () => ({ sendLocations: jest.fn() }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  hasStartedLocationUpdatesAsync: jest.fn(async () => mockRunning),
  startLocationUpdatesAsync: jest.fn(async () => { mockRunning = true; }),
  stopLocationUpdatesAsync: jest.fn(async () => { mockRunning = false; }),
}));
let mockRunning = false;

const runTask = jest.mocked(TaskManager.defineTask).mock.calls[0]![1] as unknown as (body: object) => Promise<void>;
const fix = { data: { locations: [{ coords: { latitude: 19, longitude: -100, accuracy: 5 }, timestamp: 0 }] }, error: null };
const { ApiRequestError } = jest.requireMock<{ ApiRequestError: new () => Error }>('@/lib/api/client');

beforeEach(() => { mockRunning = false; mockStore.clear(); });

it('stops sharing when the server says the outing is over', async () => {
  await startBackgroundTracking();
  jest.mocked(sendLocations).mockRejectedValueOnce(new ApiRequestError());
  await runTask(fix);
  expect(mockRunning).toBe(false);
  expect(mockStore.size).toBe(0);
});

it('keeps sharing and keeps the fixes when there is no signal', async () => {
  await startBackgroundTracking();
  jest.mocked(sendLocations).mockRejectedValueOnce(new Error('network'));
  await runTask(fix);
  expect(mockRunning).toBe(true);
  expect(mockStore.size).toBe(1);
});

it('does not start after a stop that came while the permission was open', async () => {
  let answer: (value: never) => void = () => {};
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
  const starting = startBackgroundTracking();
  await Promise.resolve();
  await stopBackgroundTracking();
  answer({ granted: true } as never);
  expect(await starting).toBe(false);
  expect(mockRunning).toBe(false);
});
