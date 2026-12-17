// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app';
import { memoryStorage } from '../../src/storage/storage';

afterEach(cleanup);

const clock = () => new Date('2026-12-17T19:00:00+05:30');

async function startWith(names: string[]) {
  const storage = memoryStorage();
  render(<App storage={storage} now={clock} seed={() => 7} />);
  fireEvent.click(await screen.findByRole('button', { name: "Start tonight's session" }));
  const input = screen.getByLabelText('New player name');
  for (const n of names) {
    fireEvent.input(input, { target: { value: n } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  }
  return storage;
}

describe('Players and Round screens', () => {
  it('adds players, ticks them in as on time, and saves', async () => {
    const storage = await startWith(['Asha', 'Ben']);
    expect((screen.getByLabelText('Asha is here') as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByText('On time')).toHaveLength(2);
    await waitFor(() => expect(storage.saved.players.map((p) => p.name)).toEqual(['Asha', 'Ben']));
  });

  it('explains when a name is already taken', async () => {
    await startWith(['Asha', 'asha']);
    expect(screen.getByRole('alert').textContent).toMatch(/already on the list/);
  });

  it('makes a round with 9 players: 2 courts and 1 sitting out', async () => {
    await startWith(['Asha', 'Ben', 'Chen', 'Divya', 'Eli', 'Farah', 'Gopal', 'Hana', 'Ivan']);
    fireEvent.click(screen.getByRole('button', { name: 'Make round 1' }));
    expect(await screen.findByRole('heading', { name: 'Round 1' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Court 1' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Court 2' })).toBeTruthy();
    expect(screen.getByText('Sitting out (1)')).toBeTruthy();
  });

  it('records a winner, locks reshuffle, and warns about missing results', async () => {
    const storage = await startWith(['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8']);
    fireEvent.click(screen.getByRole('button', { name: 'Make round 1' }));
    const court1 = await screen.findByRole('region', { name: 'Court 1' });
    const pairs = court1.querySelectorAll('button.pair');
    fireEvent.click(pairs[0]);
    expect(court1.textContent).toMatch(/Won \+50/);
    expect(court1.textContent).toMatch(/−50/);
    expect((screen.getByRole('button', { name: 'Reshuffle' }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(storage.saved.sessions[0].rounds[0].games[0].winner).toBe('A'));

    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    fireEvent.click(screen.getByRole('button', { name: 'Make round 2' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/Court 2: no result yet/));
    expect(screen.queryByRole('heading', { name: 'Round 2' })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('reloads saved data', async () => {
    const storage = await startWith(['Asha', 'Ben', 'Chen', 'Divya']);
    cleanup();
    render(<App storage={storage} now={clock} seed={() => 1} />);
    expect(await screen.findByText('Asha')).toBeTruthy();
    expect(screen.getByRole('heading', { name: "Tonight's session" })).toBeTruthy();
  });
});

describe('End session', () => {
  it('is shown at the top while a session runs, and asks before ending', async () => {
    const storage = await startWith(['Asha', 'Ben', 'Chen', 'Divya']);
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    const banner = screen.getByRole('banner');
    fireEvent.click(within(banner).getByRole('button', { name: 'End session' }));
    expect(confirm).toHaveBeenCalled();
    await waitFor(() => expect(storage.saved.sessions[0].ended).toBe(true));
    expect(screen.getByRole('button', { name: "Start tonight's session" })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'End session' })).toBeNull();
    vi.unstubAllGlobals();
  });
});
