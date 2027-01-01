// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { version } from '../../package.json';
import { App } from '../../src/app';
import { openGroup } from '../../src/store/groups';
import { memoryStorage } from '../../src/storage/storage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const clock = () => new Date('2026-12-17T19:00:00+05:30');

/** Adds names to the roster, then ticks each one in, which starts tonight's session. */
async function startWith(names: string[]) {
  const storage = memoryStorage();
  render(<App storage={storage} now={clock} seed={() => 7} />);
  const input = await screen.findByLabelText('New player name');
  for (const n of names) {
    fireEvent.input(input, { target: { value: n } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
  }
  for (const n of names) fireEvent.click(screen.getByLabelText(`${n} is here`));
  return storage;
}

describe('Tonight and Round screens', () => {
  it('shows the PairPlay name at the top of every screen', async () => {
    const { container } = render(<App storage={memoryStorage()} now={clock} seed={() => 7} />);
    await screen.findByLabelText('New player name');
    for (const tab of ['Tonight', 'Round', 'Points', 'Settings']) {
      fireEvent.click(screen.getByRole('button', { name: tab }));
      expect(container.querySelector('.brand')?.textContent).toContain('PairPlay');
    }
  });

  it('starts the session on the first tick, numbers arrivals, and saves', async () => {
    const storage = memoryStorage();
    render(<App storage={storage} now={clock} seed={() => 7} />);
    const input = await screen.findByLabelText('New player name');
    for (const n of ['Asha', 'Ben']) {
      fireEvent.input(input, { target: { value: n } });
      fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    }
    expect(screen.queryByRole('button', { name: 'End session' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Ben is here'));
    fireEvent.click(screen.getByLabelText('Asha is here'));
    expect(screen.getByRole('heading', { name: 'Tonight' })).toBeTruthy();
    expect(screen.getByLabelText('arrived 1').closest('li')!.textContent).toContain('Ben');
    expect(screen.getByLabelText('arrived 2').closest('li')!.textContent).toContain('Asha');
    await waitFor(() => expect(openGroup(storage.saved).sessions[0].attendance.map((a) => a.playerId).length).toBe(2));
  });

  it('explains when a name is already taken', async () => {
    await startWith(['Asha']);
    const input = screen.getByLabelText('New player name');
    fireEvent.input(input, { target: { value: 'asha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert').textContent).toMatch(/already on the list/);
  });

  it('volunteering is one tap on the row', async () => {
    const storage = await startWith(['Asha', 'Ben', 'Chen', 'Divya', 'Eli']);
    fireEvent.click(screen.getByLabelText('Asha sits out next round'));
    await waitFor(() => expect(openGroup(storage.saved).sessions[0].attendance.find((a) => a.wantsToSit)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    expect((await screen.findByLabelText('Sitting out')).textContent).toMatch(/Asha \(asked\)/);
  });

  it('makes a round with 9 players: 2 courts and 1 sitting out', async () => {
    await startWith(['Asha', 'Ben', 'Chen', 'Divya', 'Eli', 'Farah', 'Gopal', 'Hana', 'Ivan']);
    expect(screen.getByRole('button', { name: /Make round 1/ }).textContent).toMatch(/8 play · 1 sits/);
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    expect(await screen.findByRole('heading', { name: 'Round 1' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Court 1' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Court 2' })).toBeTruthy();
    expect(screen.getByLabelText('Sitting out').textContent).toMatch(/Ivan/);
  });

  it('records a winner, hides reshuffle, and warns about missing results', async () => {
    const storage = await startWith(['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8']);
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    const court1 = await screen.findByRole('region', { name: 'Court 1' });
    expect(screen.getByRole('button', { name: 'Reshuffle' })).toBeTruthy();
    const pairs = court1.querySelectorAll('button.pair');
    fireEvent.click(pairs[0]);
    expect(court1.textContent).toMatch(/Won \+50/);
    expect(court1.textContent).toMatch(/−50/);
    expect(screen.queryByRole('button', { name: 'Reshuffle' })).toBeNull();
    await waitFor(() => expect(openGroup(storage.saved).sessions[0].rounds[0].games[0].winner).toBe('A'));

    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    fireEvent.click(screen.getByRole('button', { name: 'Make round 2' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/Court 2: no result yet/));
    expect(screen.queryByRole('heading', { name: 'Round 2' })).toBeNull();
  });

  it('reloads saved data', async () => {
    const storage = await startWith(['Asha', 'Ben', 'Chen', 'Divya']);
    cleanup();
    render(<App storage={storage} now={clock} seed={() => 1} />);
    expect(await screen.findByText('Asha')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Tonight' })).toBeTruthy();
  });
});

describe('Court names', () => {
  it('uses names from Settings on the Round screen', async () => {
    await startWith(['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8']);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const field = screen.getByLabelText(/Court names/);
    fireEvent.change(field, { target: { value: 'A, B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tonight' }));
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    expect(await screen.findByRole('region', { name: 'Court A' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Court B' })).toBeTruthy();
  });
});

describe('Points: partners and days', () => {
  it('shows days attended and a partner grid with W/L, switching to all time', async () => {
    await startWith(['Asha', 'Ben', 'Chen', 'Divya']);
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    const court1 = await screen.findByRole('region', { name: 'Court 1' });
    const winners = court1.querySelector('button.pair')!.textContent!.match(/(\w+) & (\w+)/)!;
    fireEvent.click(court1.querySelector('button.pair')!);
    fireEvent.click(screen.getByRole('button', { name: 'Points' }));

    expect(screen.getByRole('columnheader', { name: 'Days' })).toBeTruthy();

    const partners = screen.getByRole('region', { name: 'Partners' });
    const row = within(partners).getByRole('rowheader', { name: winners[1] }).closest('tr')!;
    expect(row.textContent).toContain('W');
    fireEvent.click(within(partners).getByRole('button', { name: 'All time' }));
    expect(within(partners).getByRole('rowheader', { name: winners[1] }).closest('tr')!.textContent).toContain('1W 0L');
  });
});

describe('Points: sorting', () => {
  it('sorts by the heading tapped, turns round on a second tap, and keeps the place by total', async () => {
    await startWith(['Divya', 'Ben', 'Asha', 'Chen']);
    fireEvent.click(screen.getByRole('button', { name: /Make round 1/ }));
    const court1 = await screen.findByRole('region', { name: 'Court 1' });
    fireEvent.click(court1.querySelector('button.pair')!);
    fireEvent.click(screen.getByRole('button', { name: 'Points' }));

    const column = (n: number) => [...document.querySelectorAll(`table.points tbody td:nth-child(${n})`)].map((td) => td.textContent);
    const table = within(document.querySelector<HTMLElement>('table.points')!);
    const heading = (name: string) => table.getByRole('columnheader', { name });
    const usual = column(2);
    expect(column(1)).toEqual(['1', '2', '3', '4']);
    expect(heading('Total').getAttribute('aria-sort')).toBe('descending');

    fireEvent.click(within(heading('Player')).getByRole('button'));
    expect(column(2)).toEqual(['Asha', 'Ben', 'Chen', 'Divya']);
    expect(heading('Player').getAttribute('aria-sort')).toBe('ascending');
    expect(heading('Total').getAttribute('aria-sort')).toBeNull();
    expect(column(1)).toEqual(['Asha', 'Ben', 'Chen', 'Divya'].map((n) => String(usual.indexOf(n) + 1)));

    fireEvent.click(within(heading('Player')).getByRole('button'));
    expect(column(2)).toEqual(['Divya', 'Chen', 'Ben', 'Asha']);

    fireEvent.click(within(heading('Tonight')).getByRole('button'));
    expect(column(4)).toEqual(['+50', '+50', '−50', '−50']);
    fireEvent.click(within(heading('Tonight')).getByRole('button'));
    expect(column(4)).toEqual(['−50', '−50', '+50', '+50']);
  });
});

describe('End session', () => {
  it('is shown at the top while a session runs, asks before ending, then shows points', async () => {
    const storage = await startWith(['Asha', 'Ben', 'Chen', 'Divya']);
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    const banner = screen.getByRole('banner');
    fireEvent.click(within(banner).getByRole('button', { name: 'End session' }));
    expect(confirm).toHaveBeenCalledTimes(1); // no backup question: no games were played
    await waitFor(() => expect(openGroup(storage.saved).sessions[0].ended).toBe(true));
    expect(screen.getByRole('heading', { name: 'Points' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'End session' })).toBeNull();
  });
});

describe('Groups', () => {
  const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('adds a group with copied names, and switches back and forth', async () => {
    await startWith([]);
    const input = screen.getByLabelText('New player name');
    for (const n of ['Asha', 'Ben']) {
      fireEvent.input(input, { target: { value: n } });
      tap('Add');
    }
    tap(/^Group: My group/);
    tap('+ New group');
    fireEvent.input(screen.getByLabelText('Group name'), { target: { value: 'Pickleball' } });
    fireEvent.change(screen.getByLabelText('Sport'), { target: { value: 'pickleball' } });
    fireEvent.click(screen.getByLabelText(/Copy names from My group/));
    tap('Create group');
    expect(screen.getByRole('button', { name: /^Group: Pickleball/ })).toBeTruthy();
    expect(screen.getByText('Asha')).toBeTruthy();
    fireEvent.input(screen.getByLabelText('New player name'), { target: { value: 'Chen' } });
    tap('Add');

    tap(/^Group: Pickleball/);
    tap(/^My group/);
    expect(screen.getByText('Asha')).toBeTruthy();
    expect(screen.queryByText('Chen')).toBeNull();
  });

  it('is locked while a session runs', async () => {
    await startWith(['Asha']);
    tap(/^Group: My group. Locked/);
    expect(screen.getByRole('alert').textContent).toMatch(/End this session first to change group/);
    expect(screen.queryByRole('heading', { name: 'Groups' })).toBeNull();
  });
});

describe('Settings', () => {
  it('renames and hides players in the roster', async () => {
    const storage = await startWith(['Asha', 'Ben']);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const name = screen.getByLabelText('Name of Asha');
    fireEvent.input(name, { target: { value: 'Asha K' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(openGroup(storage.saved).players[0].name).toBe('Asha K'));
    fireEvent.click(screen.getAllByRole('button', { name: 'Hide' })[1]);
    await waitFor(() => expect(openGroup(storage.saved).players[1].hidden).toBe(true));
  });

  it('shows the version and whether the browser protects the data', async () => {
    await startWith(['Asha']);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByText(new RegExp(`Version ${version.replace(/\./g, '\\.')}`))).toBeTruthy();
    expect(await screen.findByText(/agreed to keep your data/)).toBeTruthy();
  });

  it('keeps what is being typed when the browser answers late about protecting data', async () => {
    let answer = (_: boolean) => {};
    const storage = { ...memoryStorage(), isProtected: () => new Promise<boolean>((r) => (answer = r)) };
    render(<App storage={storage} now={clock} seed={() => 7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const field = screen.getByLabelText('Points for a win') as HTMLInputElement;
    fireEvent.input(field, { target: { value: '100' } });
    answer(true);
    await screen.findByText(/agreed to keep your data/);
    expect(field.value).toBe('100');
  });

  it('a damaged backup changes nothing', async () => {
    const storage = await startWith(['Asha', 'Ben']);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const file = new File(['{"app":"pairplay","format":1,"data":{}}'], 'bad.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText(/^Restore/), { target: { files: [file] } });
    expect(await screen.findByText(/damaged or incomplete/)).toBeTruthy();
    expect(openGroup(storage.saved).players.length).toBe(2);
  });
});
