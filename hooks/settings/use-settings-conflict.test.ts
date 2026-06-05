import { renderHook } from '@testing-library/react';
import { useSettingsConflict } from './use-settings-conflict';

describe('useSettingsConflict', () => {
  const draftConfig = {
    'network.timeout': '60',
    'general.parallel_downloads': '8',
  };
  const baselineConfig = {
    'network.timeout': '45',
    'general.parallel_downloads': '4',
  };

  const setup = (conflictKeys: string[] = ['network.timeout', 'general.parallel_downloads']) => {
    const applyDraftValue = jest.fn();
    const dismissConflictKey = jest.fn();
    const { result } = renderHook(() =>
      useSettingsConflict({
        conflictKeys,
        draftConfig,
        baselineConfig,
        applyDraftValue,
        dismissConflictKey,
      }),
    );
    return { result, applyDraftValue, dismissConflictKey };
  };

  it('derives one entry per conflicting key with both values', () => {
    const { result } = setup();

    expect(result.current.hasConflicts).toBe(true);
    expect(result.current.conflicts).toEqual([
      expect.objectContaining({
        key: 'network.timeout',
        section: 'network',
        labelKey: 'settings.timeout',
        draftValue: '60',
        baselineValue: '45',
      }),
      expect.objectContaining({
        key: 'general.parallel_downloads',
        section: 'general',
        draftValue: '8',
        baselineValue: '4',
      }),
    ]);
  });

  it('treats missing values as empty strings', () => {
    const applyDraftValue = jest.fn();
    const dismissConflictKey = jest.fn();
    const { result } = renderHook(() =>
      useSettingsConflict({
        conflictKeys: ['network.proxy'],
        draftConfig: {},
        baselineConfig: {},
        applyDraftValue,
        dismissConflictKey,
      }),
    );

    expect(result.current.conflicts[0]).toEqual(
      expect.objectContaining({ draftValue: '', baselineValue: '' }),
    );
  });

  it('keep-mine dismisses the key without touching the draft', () => {
    const { result, applyDraftValue, dismissConflictKey } = setup();

    result.current.resolveOne('network.timeout', 'keep-mine');

    expect(applyDraftValue).not.toHaveBeenCalled();
    expect(dismissConflictKey).toHaveBeenCalledWith('network.timeout');
  });

  it('take-theirs writes the baseline value into the draft and dismisses', () => {
    const { result, applyDraftValue, dismissConflictKey } = setup();

    result.current.resolveOne('network.timeout', 'take-theirs');

    expect(applyDraftValue).toHaveBeenCalledWith('network.timeout', '45');
    expect(dismissConflictKey).toHaveBeenCalledWith('network.timeout');
  });

  it('resolveAll applies the chosen resolution to every conflict', () => {
    const { result, applyDraftValue, dismissConflictKey } = setup();

    result.current.resolveAll('take-theirs');

    expect(applyDraftValue).toHaveBeenCalledWith('network.timeout', '45');
    expect(applyDraftValue).toHaveBeenCalledWith('general.parallel_downloads', '4');
    expect(dismissConflictKey).toHaveBeenCalledTimes(2);
  });

  it('reports no conflicts for an empty key list', () => {
    const { result } = setup([]);
    expect(result.current.hasConflicts).toBe(false);
    expect(result.current.conflicts).toEqual([]);
  });
});
