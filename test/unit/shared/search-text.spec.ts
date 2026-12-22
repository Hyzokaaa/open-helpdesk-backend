import { CONFUSABLES, searchText, searchTextOf } from '../../../src/shared/domain/search-text';

const finds = (stored: string, term: string) => searchText(stored).includes(searchText(term));

describe('searchText', () => {
  it('folds case, accents and blanks', () => {
    expect(searchText('  Atención   al  Cliente ')).toBe(searchText('atencion al cliente'));
    expect(searchText('ÀÉÎÕÜ ñ ç')).toBe('aelou n c');
  });

  it('folds full-width and styled letters (NFKD)', () => {
    expect(searchText('ＶＩＮＴＥＤ')).toBe(searchText('VINTED'));
    expect(searchText('𝐕𝐈𝐍𝐓𝐄𝐃')).toBe(searchText('VINTED'));
  });

  it('treats I, i, l, 1, | and ı as one letter', () => {
    for (const c of ['I', 'i', 'l', '1', '|', 'ı']) expect(searchText(`a${c}b`)).toBe('alb');
  });

  it('treats O and 0 as one letter', () => {
    expect(searchText('G00GLE')).toBe(searchText('google'));
  });

  it('folds rn to m and vv to w', () => {
    expect(searchText('rnicrosoft')).toBe(searchText('microsoft'));
    expect(searchText('vvallet')).toBe(searchText('wallet'));
  });

  it('folds Cyrillic and Greek look-alikes to their Latin letter', () => {
    expect(searchText('раураl')).toBe(searchText('paypal')); // Cyrillic р а у р а
    expect(searchText('ВНКМТ')).toBe('bhkmt');
    expect(searchText('ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ')).toBe('abezhlkmnoptyx');
    expect(searchText('АРРLЕ')).toBe(searchText('apple'));
  });

  it('folds Cyrillic И to n and keeps its small и', () => {
    expect(searchText('VИTED')).toBe(searchText('VNTED'));
    expect(searchText('и')).toBe('и');
  });

  it('tells Greek capital and small nu apart', () => {
    expect(searchText('Ν')).toBe('n');
    expect(searchText('ν')).toBe('v');
  });

  it('maps every listed character to one lower-case Latin letter', () => {
    for (const value of Object.values(CONFUSABLES)) expect(value).toMatch(/^[a-z]$/);
  });

  it('finds the impostor names of the abuse incident', () => {
    expect(finds('VlNTED', 'VINTED')).toBe(true);
    expect(finds('VlNTED', 'vinted')).toBe(true);
    expect(finds('vlnted', 'Vinted')).toBe(true);
    expect(finds('WaIIetVault', 'wallet')).toBe(true);
    expect(finds('WaIIetVault', 'WalletVault')).toBe(true);
  });

  it('still tells different names apart', () => {
    expect(finds('Acme Support', 'vinted')).toBe(false);
    expect(finds('VlNTED', 'vintage')).toBe(false);
  });
});

describe('searchTextOf', () => {
  it('keeps each text on its own line and skips empty ones', () => {
    expect(searchTextOf('VlNTED', null, 'vlnted', '')).toBe('vlnted\nvlnted');
  });

  it('never lets a search match across two texts', () => {
    const stored = searchTextOf('Ana', 'Lopez');
    expect(stored.includes(searchText('ana lopez'))).toBe(false);
    expect(stored.includes(searchText('a\nl'))).toBe(false);
  });
});
