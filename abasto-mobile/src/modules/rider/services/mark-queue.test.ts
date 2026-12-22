/// <reference types="jest" />
import { deliveredMark, undoable, visitedMark } from '../lib/mark-queue';
import { flushMarkQueue, useMarkQueue } from './mark-queue';
import { sendPointVisit, sendStopMark } from './rider-api';

jest.mock('@/lib/storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }));
jest.mock('@/lib/api/client', () => ({
  ApiRequestError: class extends Error {
    code: string;
    status: number;
    constructor(code: string, status: number, message: string) {
      super(message);
      this.code = code;
      this.status = status;
    }
  },
}));
jest.mock('./rider-api', () => ({ sendStopMark: jest.fn(), sendPointVisit: jest.fn() }));

const { ApiRequestError } = jest.requireMock<{ ApiRequestError: new (code: string, status: number, message: string) => Error }>('@/lib/api/client');
const sendStop = jest.mocked(sendStopMark);
const sendPoint = jest.mocked(sendPointVisit);
const stop = { number: 3, name: 'La Esquinita' };
const state = () => useMarkQueue.getState();
const queued = () => state().queue.map(mark => mark.targetId);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') });
  jest.resetAllMocks();
  sendStop.mockResolvedValue({} as never);
  sendPoint.mockResolvedValue({} as never);
  state().reset();
});
afterEach(() => jest.useRealTimers());

describe('sending the queue', () => {
  it('waits for the undo window, also for marks behind it, then sends in order', async () => {
    state().add(undoable(deliveredMark('a', 100), stop));
    state().add(visitedMark('b'));
    expect(await flushMarkQueue()).toBe(0);
    expect(sendStop).not.toHaveBeenCalled();
    expect(sendPoint).not.toHaveBeenCalled();
    jest.setSystemTime(Date.now() + 6_001);
    expect(await flushMarkQueue()).toBe(2);
    expect(sendStop.mock.invocationCallOrder[0]).toBeLessThan(sendPoint.mock.invocationCallOrder[0]!);
    expect(queued()).toEqual([]);
  });
  it('never sends an undone mark', async () => {
    const mark = undoable(deliveredMark('a', 100), stop);
    state().add(mark);
    state().undo(mark.markId);
    jest.setSystemTime(Date.now() + 6_001);
    expect(await flushMarkQueue()).toBe(0);
    expect(sendStop).not.toHaveBeenCalled();
  });
  it('sends at once when the app leaves the foreground, and then there is no undo', async () => {
    const mark = undoable(deliveredMark('a', 100), stop);
    state().add(mark);
    state().release();
    state().undo(mark.markId);
    expect(queued()).toEqual(['a']);
    expect(await flushMarkQueue()).toBe(1);
  });
  it('tells about a confirmed mark before it leaves the queue', async () => {
    state().add(deliveredMark('a', 100));
    const seen: string[][] = [];
    await flushMarkQueue(async () => { seen.push(queued()); });
    expect(seen).toEqual([['a']]);
    expect(queued()).toEqual([]);
  });
  it('keeps the queue without signal and names the stop of a refused mark', async () => {
    state().add(undoable(deliveredMark('a', 100), stop));
    state().add(visitedMark('b'));
    state().release();
    sendStop.mockRejectedValueOnce(new ApiRequestError('network', 0, 'Sin conexión'));
    expect(await flushMarkQueue()).toBe(0);
    expect(queued()).toEqual(['a', 'b']);
    sendStop.mockRejectedValueOnce(new ApiRequestError('conflict', 409, 'Ya estaba marcada.'));
    expect(await flushMarkQueue()).toBe(2);
    expect(state().rejected.map(entry => entry.message)).toEqual(['Parada 3 (La Esquinita): Ya estaba marcada.']);
    expect(queued()).toEqual([]);
  });
});
