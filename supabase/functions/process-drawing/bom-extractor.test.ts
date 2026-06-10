import { describe, it, expect } from 'vitest';
import type { TitleBlockData } from './types';
import { buildBomPrompt, coerceBomItem } from './bom-extractor';

const baseTitleBlock: TitleBlockData = {
  drawing_number: 'P-001',
  sheet_number: null,
  line_number: '6-CS-2003',
  material: 'CS',
  schedule: '40',
  spec: 'PU-02',
  nde_class: null,
  pwht: false,
  revision: '0',
  hydro: null,
  insulation: null,
  drawing_type: 'iso',
  has_spools: false,
};

const trimTitleBlock: TitleBlockData = {
  ...baseTitleBlock,
  drawing_number: 'D929.Trim',
  line_number: null,
  drawing_type: 'trim',
};

describe('buildBomPrompt', () => {
  it('uses iso BOM structure by default (null context)', () => {
    const prompt = buildBomPrompt(null);
    expect(prompt).toContain('SHOP MATERIALS');
    expect(prompt).toContain('OTHER THAN SHOP MATERIALS');
  });

  it('uses iso BOM structure for iso drawings', () => {
    const prompt = buildBomPrompt(baseTitleBlock);
    expect(prompt).toContain('SHOP MATERIALS');
    expect(prompt).not.toContain('per-nozzle');
  });

  it('uses per-nozzle trim structure for trim drawings', () => {
    const prompt = buildBomPrompt(trimTitleBlock);
    expect(prompt).toContain('Nozzle');
    expect(prompt).toContain('equipment');
    expect(prompt).toContain('nozzle');
    // Trim BOMs have no shop/field section headers
    expect(prompt).not.toContain('SHOP MATERIALS');
  });

  it('instructs trim items to be field section', () => {
    const prompt = buildBomPrompt(trimTitleBlock);
    expect(prompt).toContain('set section="field" for');
  });

  it('instructs carrying nozzle forward across continuation rows', () => {
    const prompt = buildBomPrompt(trimTitleBlock);
    expect(prompt).toContain('carry the previous');
  });
});

describe('coerceBomItem', () => {
  const rawValve = {
    item_type: 'material',
    classification: 'gate valve',
    description: 'Gate Vlv Cl300 Flg RF CS',
    size: '2',
    quantity: 1,
    uom: 'EA',
    commodity_code: 'VGATU-CSCCFLR01D-002',
    needs_review: false,
  };

  it('defaults unknown section to shop for iso drawings', () => {
    const item = coerceBomItem(rawValve, 'iso');
    expect(item.section).toBe('shop');
  });

  it('forces section to field for trim drawings even if Gemini says shop', () => {
    const item = coerceBomItem({ ...rawValve, section: 'shop' }, 'trim');
    expect(item.section).toBe('field');
  });

  it('defaults section to field for trim drawings when section missing', () => {
    const item = coerceBomItem(rawValve, 'trim');
    expect(item.section).toBe('field');
  });

  it('normalizes equipment and nozzle to trimmed uppercase on trim drawings', () => {
    const item = coerceBomItem(
      { ...rawValve, equipment: ' d-929 ', nozzle: ' l1a ' },
      'trim',
    );
    expect(item.nozzle).toBe('L1A');
    expect(item.equipment).toBe('D-929');
  });

  it('nulls equipment/nozzle when absent on trim drawings', () => {
    const item = coerceBomItem(rawValve, 'trim');
    expect(item.nozzle).toBeNull();
    expect(item.equipment).toBeNull();
  });

  it('nulls equipment/nozzle on iso drawings even if Gemini returns them', () => {
    const item = coerceBomItem(
      { ...rawValve, equipment: 'D-929', nozzle: 'L1A' },
      'iso',
    );
    expect(item.nozzle).toBeNull();
    expect(item.equipment).toBeNull();
  });

  it('defaults to iso behavior when drawing type omitted', () => {
    const item = coerceBomItem(rawValve);
    expect(item.section).toBe('shop');
    expect(item.nozzle).toBeNull();
  });
});
